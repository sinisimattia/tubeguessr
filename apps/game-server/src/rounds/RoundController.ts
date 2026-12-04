import { GameServerMessage, GuessRejectionReason } from '@tubeguessr/core/games/enums';
import type { GameFinishedPayload, GuessLockedPayload, GuessRejectedPayload, RoundRevealPayload, RoundStartPayload, RoundTimerPayload } from '@tubeguessr/core/games/types';
import { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import {
  applyFirstLockInCountdown,
  pickRoundVideoIds,
  scoreRound,
} from '@tubeguessr/core/games/policies';
import type { GameSettings, RoundGuess, RoundScore } from '@tubeguessr/core/games/types';
import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { GameRoomState } from '../rooms/state/GameRoomState';
import type { IRoundClock } from './IRoundClock';
import type { IRoundMessenger } from './IRoundMessenger';
import type { IRoundTimer } from './IRoundTimer';
import type { RoundControllerOptions } from './types/RoundControllerOptions';

/** The longest the round timer waits for every thumbnail to load (RFC-0001 §5.6). */
const THUMBNAIL_LOAD_CAP_MS = 15_000;

const MILLISECONDS_PER_SECOND = 1000;

/**
 * Runs a game's rounds, from the first `round:start` to `game:finished`.
 *
 * It is authoritative: it picks the videos, owns every timer, decides what a guess means
 * and scores it with core's rules, which it never restates. It never lets the answer out
 * before the reveal: a round sends its thumbnail and nothing else about the video.
 *
 * It knows nothing of sockets. The room hands it the synced state, a clock and a way to
 * send messages, and forwards what clients send; whether a client may send it (the host,
 * for `next`) is the room's check.
 */
export class RoundController {
  private readonly state: GameRoomState;
  private readonly settings: GameSettings;
  private readonly clock: IRoundClock;
  private readonly messenger: IRoundMessenger;
  private readonly videosById = new Map<string, PlaylistVideo>();
  private readonly channelIds = new Set<string>();
  private readonly roundVideoIds: readonly string[];

  private currentVideo: PlaylistVideo | null = null;
  private readonly loadedSessionIds = new Set<string>();
  private readonly guessesBySessionId = new Map<string, RoundGuess>();
  private timerStartedAt: number | null = null;
  private roundEndsAt = 0;
  private thumbnailWait: IRoundTimer | null = null;
  private roundTimer: IRoundTimer | null = null;
  private stopped = false;
  /** The last reveal sent, shown again to a player who comes back during it. */
  private lastReveal: RoundRevealPayload | null = null;
  /** The final standings, shown again to a player who comes back after the game. */
  private finishedPayload: GameFinishedPayload | null = null;

  /**
   * Picks the game's videos up front, one per round, without repeats.
   *
   * @param options - the state, settings, playlist, randomness, clock and messenger
   * @throws {NotEnoughVideosError} when the playlist has fewer videos than rounds; the room
   * has already checked this, so it does not happen in practice
   */
  public constructor(options: RoundControllerOptions) {
    this.state = options.state;
    this.settings = options.settings;
    this.clock = options.clock;
    this.messenger = options.messenger;
    for (const video of options.videos) {
      this.videosById.set(video.videoId, video);
      this.channelIds.add(video.channelId);
    }
    this.roundVideoIds = pickRoundVideoIds(
      [...this.videosById.keys()],
      this.settings.roundCount,
      options.random,
    );
  }

  /** Begins the first round. The room calls it once, when the host starts the game. */
  public start(): void {
    if (this.stopped) {
      return;
    }
    this.startRound(1);
  }

  /**
   * Stops the game for good: clears its timers, and from then on ignores every call, so
   * players dropped while the room is torn down neither end a round nor start a timer.
   */
  public stop(): void {
    this.stopped = true;
    this.thumbnailWait?.clear();
    this.thumbnailWait = null;
    this.roundTimer?.clear();
    this.roundTimer = null;
  }

  /**
   * Counts a player's thumbnail as loaded; the timer starts once everyone's has.
   *
   * The ack names its round. One for an earlier round (an image that finished loading
   * after the game moved on) or one without a round is ignored: counting it would start
   * this round's timer before the player has this round's thumbnail.
   *
   * @param sessionId - the player who acknowledged
   * @param raw - what the client sent, untrusted: `{ roundIndex }` is expected
   */
  public handleThumbnailLoaded(sessionId: string, raw: unknown): void {
    if (this.stopped || this.state.phase !== RoomPhase.Round || this.timerStartedAt !== null) {
      return;
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return;
    }
    if ((raw as Record<string, unknown>).roundIndex !== this.state.roundIndex) {
      return;
    }
    if (!this.state.players.has(sessionId)) {
      return;
    }
    this.loadedSessionIds.add(sessionId);
    this.startTimerIfEveryoneLoaded();
  }

  /**
   * Takes a player's guess.
   *
   * Ignored, silently, outside a running round timer, from someone who is not a player,
   * or from a player who has already locked in: the first lock-in counts. Refused with
   * `guess:rejected` when malformed or naming a video or channel the playlist lacks. The
   * guess is rebuilt from the playlist's own record, never from the client's object.
   *
   * @param sessionId - the player guessing
   * @param raw - what the client sent, untrusted
   */
  public handleGuess(sessionId: string, raw: unknown): void {
    if (this.stopped || !this.isAcceptingGuesses() || !this.state.players.has(sessionId)) {
      return;
    }
    if (this.guessesBySessionId.has(sessionId)) {
      return;
    }
    const resolved = this.resolveGuess(raw);
    if (typeof resolved === 'string') {
      const payload: GuessRejectedPayload = { reason: resolved };
      this.messenger.send(sessionId, GameServerMessage.GuessRejected, payload);
      return;
    }
    const now = this.clock.now();
    const guess: RoundGuess = {
      videoId: resolved.videoId,
      channelId: resolved.channelId,
      lockedInAfterMs: now - (this.timerStartedAt as number),
    };
    const isFirstLockIn = this.guessesBySessionId.size === 0;
    this.guessesBySessionId.set(sessionId, guess);
    const player = this.state.players.get(sessionId);
    if (player !== undefined) {
      player.hasLockedIn = true;
    }
    if (this.settings.guessVisibility === GuessVisibility.Live) {
      this.announceLiveLockIn(sessionId, guess);
    }
    if (this.endRoundIfEveryoneLockedIn()) {
      return;
    }
    if (isFirstLockIn && this.settings.firstLockInCountdownEnabled) {
      this.applyCountdown(now);
    }
  }

  /** Moves on from a reveal: the next round, or the final standings after the last. */
  public handleNext(): void {
    if (this.stopped || this.state.phase !== RoomPhase.Reveal) {
      return;
    }
    if (this.state.roundIndex < this.roundVideoIds.length) {
      this.startRound(this.state.roundIndex + 1);
      return;
    }
    this.finish();
  }

  /**
   * Brings a player who joins mid-round into it: they get the round's thumbnail and, if
   * the timer is running, its deadline. They then count like everyone else.
   *
   * @param sessionId - the player who joined; already in the state
   */
  public handlePlayerJoined(sessionId: string): void {
    if (this.stopped || this.state.phase !== RoomPhase.Round || this.currentVideo === null) {
      return;
    }
    this.messenger.send(sessionId, GameServerMessage.RoundStart, this.roundStartPayload());
    if (this.timerStartedAt !== null) {
      const payload: RoundTimerPayload = { roundEndsAt: this.roundEndsAt };
      this.messenger.send(sessionId, GameServerMessage.RoundTimer, payload);
    }
  }

  /**
   * Forgets a player who left, so they no longer hold up the thumbnail wait or the
   * "everyone locked in" end; their guess, if any, is dropped.
   *
   * @param sessionId - the player who left; already removed from the state
   */
  public handlePlayerLeft(sessionId: string): void {
    this.loadedSessionIds.delete(sessionId);
    this.guessesBySessionId.delete(sessionId);
    this.reconsiderWaits();
  }

  /**
   * Stops waiting on a player whose connection dropped. They stay in the game, keeping a
   * guess they already locked in, but neither the thumbnail wait nor the "everyone locked in"
   * end waits for them while they are away. The state already marks who is away, which is
   * where the waits read it from.
   */
  public handlePlayerDisconnected(): void {
    this.reconsiderWaits();
  }

  /**
   * Brings a player who reconnected up to date with where the game is: the round's
   * thumbnail and deadline (and, if they had locked in, their own pick, plus in Live
   * visibility the picks they had seen), the reveal they missed (after its round), or the
   * final standings.
   * Never anything about the answer before the reveal.
   *
   * @param sessionId - the player who came back; connected again in the state
   */
  public handlePlayerReconnected(sessionId: string): void {
    if (this.stopped) {
      return;
    }
    if (this.state.phase === RoomPhase.Reveal && this.lastReveal !== null) {
      // The round first, so the client knows which round this reveals (and whether the last).
      this.messenger.send(sessionId, GameServerMessage.RoundStart, this.roundStartPayload());
      this.messenger.send(sessionId, GameServerMessage.RoundReveal, this.lastReveal);
      return;
    }
    if (this.state.phase === RoomPhase.Finished && this.finishedPayload !== null) {
      this.messenger.send(sessionId, GameServerMessage.GameFinished, this.finishedPayload);
      return;
    }
    this.handlePlayerJoined(sessionId);
    if (this.state.phase !== RoomPhase.Round || !this.guessesBySessionId.has(sessionId)) {
      return;
    }
    for (const [guesserId, guess] of this.guessesBySessionId) {
      const isLive = this.settings.guessVisibility === GuessVisibility.Live;
      if (guesserId !== sessionId && !isLive) {
        continue;
      }
      const payload: GuessLockedPayload = {
        sessionId: guesserId,
        videoId: guess.videoId,
        channelId: guess.channelId,
      };
      this.messenger.send(sessionId, GameServerMessage.GuessLocked, payload);
    }
  }

  /** After someone left or dropped: start the timer, or end the round, if no one else holds it up. */
  private reconsiderWaits(): void {
    if (this.stopped || this.state.phase !== RoomPhase.Round) {
      return;
    }
    if (this.timerStartedAt === null) {
      this.startTimerIfEveryoneLoaded();
      return;
    }
    this.endRoundIfEveryoneLockedIn();
  }

  /** The players the round waits on: everyone whose connection is open. */
  private connectedSessionIds(): string[] {
    return [...this.state.players.entries()]
      .filter(([, player]) => player.connected)
      .map(([sessionId]) => sessionId);
  }

  private startRound(roundIndex: number): void {
    this.currentVideo = this.videosById.get(this.roundVideoIds[roundIndex - 1]) ?? null;
    this.loadedSessionIds.clear();
    this.guessesBySessionId.clear();
    this.timerStartedAt = null;
    this.roundEndsAt = 0;
    this.state.phase = RoomPhase.Round;
    this.state.roundIndex = roundIndex;
    this.state.roundEndsAt = 0;
    for (const player of this.state.players.values()) {
      player.hasLockedIn = false;
    }
    this.messenger.broadcast(GameServerMessage.RoundStart, this.roundStartPayload());
    this.thumbnailWait = this.clock.setTimeout(() => this.startTimer(), THUMBNAIL_LOAD_CAP_MS);
  }

  private roundStartPayload(): RoundStartPayload {
    return {
      roundIndex: this.state.roundIndex,
      thumbnailUrl: (this.currentVideo as PlaylistVideo).thumbnailUrl,
    };
  }

  private startTimerIfEveryoneLoaded(): void {
    // With no one connected, "everyone" being no one starts nothing: the room is either
    // about to be disposed or waiting for its players to come back; the load cap still runs.
    const waitingOn = this.connectedSessionIds();
    if (waitingOn.length === 0) {
      return;
    }
    for (const sessionId of waitingOn) {
      if (!this.loadedSessionIds.has(sessionId)) {
        return;
      }
    }
    this.startTimer();
  }

  private startTimer(): void {
    if (this.state.phase !== RoomPhase.Round || this.timerStartedAt !== null) {
      return;
    }
    this.thumbnailWait?.clear();
    this.thumbnailWait = null;
    const now = this.clock.now();
    this.timerStartedAt = now;
    this.setDeadline(now, this.roundDurationMs());
  }

  private setDeadline(now: number, remainingMs: number): void {
    this.roundEndsAt = now + remainingMs;
    this.state.roundEndsAt = this.roundEndsAt;
    this.roundTimer?.clear();
    this.roundTimer = this.clock.setTimeout(() => this.endRound(), remainingMs);
    const payload: RoundTimerPayload = { roundEndsAt: this.roundEndsAt };
    this.messenger.broadcast(GameServerMessage.RoundTimer, payload);
  }

  private applyCountdown(now: number): void {
    const remainingMs = this.roundEndsAt - now;
    const shortenedMs = applyFirstLockInCountdown(
      remainingMs,
      this.settings.firstLockInCountdownSeconds * MILLISECONDS_PER_SECOND,
    );
    if (shortenedMs < remainingMs) {
      this.setDeadline(now, shortenedMs);
    }
  }

  private isAcceptingGuesses(): boolean {
    return (
      this.state.phase === RoomPhase.Round
      && this.timerStartedAt !== null
      && this.clock.now() < this.roundEndsAt
    );
  }

  /**
   * Reads a guess in the game's mode, keeping only the playlist's own values.
   *
   * @returns the video and channel the guess stands for, or why it is refused
   */
  private resolveGuess(
    raw: unknown,
  ): { videoId: string | null; channelId: string } | GuessRejectionReason {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return GuessRejectionReason.InvalidGuess;
    }
    const candidate = raw as Record<string, unknown>;
    if (this.settings.mode === GameMode.GuessTheChannel) {
      const channelId = candidate.channelId;
      if (typeof channelId !== 'string') {
        return GuessRejectionReason.InvalidGuess;
      }
      if (!this.channelIds.has(channelId)) {
        return GuessRejectionReason.UnknownChannel;
      }
      return { videoId: null, channelId };
    }
    const videoId = candidate.videoId;
    if (typeof videoId !== 'string') {
      return GuessRejectionReason.InvalidGuess;
    }
    const video = this.videosById.get(videoId);
    if (video === undefined) {
      return GuessRejectionReason.UnknownVideo;
    }
    return { videoId: video.videoId, channelId: video.channelId };
  }

  /**
   * Live visibility: everyone learns who locked in; only players who have locked in
   * learn the pick. The player who just locked in also catches up on the picks before theirs.
   */
  private announceLiveLockIn(sessionId: string, guess: RoundGuess): void {
    const withPick: GuessLockedPayload = {
      sessionId,
      videoId: guess.videoId,
      channelId: guess.channelId,
    };
    const withoutPick: GuessLockedPayload = { sessionId };
    for (const recipient of this.state.players.keys()) {
      const payload = this.guessesBySessionId.has(recipient) ? withPick : withoutPick;
      this.messenger.send(recipient, GameServerMessage.GuessLocked, payload);
    }
    for (const [earlierSessionId, earlierGuess] of this.guessesBySessionId) {
      if (earlierSessionId === sessionId) {
        continue;
      }
      const earlier: GuessLockedPayload = {
        sessionId: earlierSessionId,
        videoId: earlierGuess.videoId,
        channelId: earlierGuess.channelId,
      };
      this.messenger.send(sessionId, GameServerMessage.GuessLocked, earlier);
    }
  }

  /** @returns whether the round ended */
  private endRoundIfEveryoneLockedIn(): boolean {
    const waitingOn = this.connectedSessionIds();
    if (waitingOn.length === 0) {
      return false;
    }
    for (const sessionId of waitingOn) {
      if (!this.guessesBySessionId.has(sessionId)) {
        return false;
      }
    }
    this.endRound();
    return true;
  }

  private endRound(): void {
    if (this.state.phase !== RoomPhase.Round || this.currentVideo === null) {
      return;
    }
    this.thumbnailWait?.clear();
    this.thumbnailWait = null;
    this.roundTimer?.clear();
    this.roundTimer = null;
    const video = this.currentVideo;
    const answer = { videoId: video.videoId, channelId: video.channelId };
    const scores: Record<string, RoundScore> = {};
    const picks: Record<string, string | null> = {};
    const channelPicks: Record<string, string | null> = {};
    for (const [sessionId, player] of this.state.players) {
      const guess = this.guessesBySessionId.get(sessionId) ?? null;
      const score = scoreRound(guess, answer, this.settings, this.roundDurationMs());
      player.score += score.total;
      scores[sessionId] = score;
      picks[sessionId] = guess === null ? null : guess.videoId;
      channelPicks[sessionId] = guess === null ? null : guess.channelId;
    }
    this.state.phase = RoomPhase.Reveal;
    this.state.roundEndsAt = 0;
    const payload: RoundRevealPayload = { answer: video.toJSON(), scores, picks, channelPicks };
    this.lastReveal = payload;
    this.messenger.broadcast(GameServerMessage.RoundReveal, payload);
  }

  private finish(): void {
    this.state.phase = RoomPhase.Finished;
    const standings = [...this.state.players.entries()]
      .sort(([, first], [, second]) => (
        second.score - first.score || first.connectedAt - second.connectedAt
      ))
      .map(([sessionId, player]) => ({
        sessionId,
        nickname: player.nickname,
        score: player.score,
      }));
    const payload: GameFinishedPayload = { standings };
    this.finishedPayload = payload;
    this.messenger.broadcast(GameServerMessage.GameFinished, payload);
  }

  /** The full round timer: the speed bonus's scale, never shortened by the countdown. */
  private roundDurationMs(): number {
    return this.settings.roundTimerSeconds * MILLISECONDS_PER_SECOND;
  }
}
