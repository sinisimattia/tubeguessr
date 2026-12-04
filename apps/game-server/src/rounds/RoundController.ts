import { GameServerMessage, GuessRejectionReason } from '@tubeguessr/core/games/enums';
import type { GameFinishedPayload, GuessLockedPayload, GuessRejectedPayload, RoundRevealPayload, RoundStartPayload, RoundTimerPayload } from '@tubeguessr/core/games/types';
import { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import {
  applyFirstLockInCountdown,
  buildLeaderboard,
  pickRoundVideoIds,
  rankStandings,
  scoreRound,
  summarizePicks,
} from '@tubeguessr/core/games/policies';
import type {
  GameSettings,
  PickSummaryPayload,
  RankedStanding,
  RoundGuess,
  RoundScore,
  ViewerFinishedPayload,
  ViewerRevealPayload,
} from '@tubeguessr/core/games/types';
import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { PlaylistVideoJSON } from '@tubeguessr/core/playlists/types';
import type { GameRoomState } from '../rooms/state/GameRoomState';
import type { IRoundClock } from './IRoundClock';
import type { IRoundMessenger } from './IRoundMessenger';
import type { IRoundTimer } from './IRoundTimer';
import type { RoundControllerOptions } from './types/RoundControllerOptions';

/** The longest the round timer waits for every thumbnail to load (RFC-0001 §5.6), unless told otherwise. */
const THUMBNAIL_LOAD_CAP_MS = 15_000;

/** Streamer rooms: the shortest gap between two pick summaries to every locked-in viewer. */
const PICK_SUMMARY_INTERVAL_MS = 1_000;

/** Streamer rooms: how many of the most-picked answers a pick summary carries. */
const PICK_SUMMARY_SIZE = 5;

/** Streamer rooms: how many rows a top list keeps. */
const LEADERBOARD_SIZE = 10;

/** One viewer's own result for a round, as their `viewer:reveal` carries it. */
type ViewerRoundResult = NonNullable<ViewerRevealPayload['own']>;

/** What a streamer room's reveal is built from, kept to send it again to whoever comes back. */
interface StreamerReveal {
  answer: PlaylistVideoJSON;
  skipped: boolean;
  ranked: RankedStanding[];
  picks: PickSummaryPayload;
  results: Map<string, ViewerRoundResult>;
}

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
 * for `next` and `skip`) is the room's check.
 *
 * In a streamer room (RFC-0001 §5.7) the spectating host is never waited on, scored or
 * ranked and cannot guess; lock-ins are counted in the state instead of announced; Live
 * visibility sends a capped pick summary, at most once a second, to viewers who have locked
 * in; and the reveal and the end are sent to each client as that client sees them. A normal
 * room's messages are exactly what they always were.
 */
export class RoundController {
  private readonly state: GameRoomState;
  private readonly settings: GameSettings;
  private readonly clock: IRoundClock;
  private readonly messenger: IRoundMessenger;
  private readonly videosById = new Map<string, PlaylistVideo>();
  private readonly channelIds = new Set<string>();
  private readonly roundVideoIds: readonly string[];
  private readonly thumbnailLoadCapMs: number;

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
  /** Streamer rooms: when the pick summary last went to every locked-in viewer. */
  private pickSummarySentAt: number | null = null;
  /** Streamer rooms: the pick summary waiting for its interval to pass. */
  private pickSummaryTimer: IRoundTimer | null = null;
  /** Streamer rooms: the last reveal, shown again to whoever comes back during it. */
  private lastStreamerReveal: StreamerReveal | null = null;
  /** Streamer rooms: the final ranking, shown again to whoever comes back after the game. */
  private finalRanking: RankedStanding[] | null = null;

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
    this.thumbnailLoadCapMs = options.thumbnailLoadCapMs ?? THUMBNAIL_LOAD_CAP_MS;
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
    this.clearPickSummaryTimer();
  }

  /**
   * Streamer rooms: ends the running round at once, thumbnail wait included, and goes to
   * its reveal. Nobody scores it, and it still counts as one of the game's rounds.
   * Ignored outside a round and in a normal room.
   */
  public skip(): void {
    if (this.stopped || !this.settings.streamerMode || this.state.phase !== RoomPhase.Round) {
      return;
    }
    this.endRound(true);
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
    if (!this.state.players.has(sessionId) || this.isSpectator(sessionId)) {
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
    if (this.isSpectator(sessionId)) {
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
    this.state.lockedInCount = this.guessesBySessionId.size;
    if (this.settings.guessVisibility === GuessVisibility.Live) {
      if (this.settings.streamerMode) {
        this.announceStreamerLockIn(sessionId);
      } else {
        this.announceLiveLockIn(sessionId, guess);
      }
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
    if (this.state.phase === RoomPhase.Round) {
      this.state.lockedInCount = this.guessesBySessionId.size;
    }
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
   * In a streamer room, the same moments as that client sees them: their own reveal or
   * final standing, or the round and, if they had locked in with Live visibility, the
   * current pick summary. Never a `guess:locked`.
   *
   * @param sessionId - the player who came back; connected again in the state
   */
  public handlePlayerReconnected(sessionId: string): void {
    if (this.stopped) {
      return;
    }
    if (this.settings.streamerMode) {
      this.catchUpInStreamerRoom(sessionId);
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

  /** The players the round waits on: everyone who plays and whose connection is open. */
  private connectedSessionIds(): string[] {
    return [...this.state.players.entries()]
      .filter(([, player]) => player.connected && !player.spectator)
      .map(([sessionId]) => sessionId);
  }

  private isSpectator(sessionId: string): boolean {
    return this.state.players.get(sessionId)?.spectator === true;
  }

  private catchUpInStreamerRoom(sessionId: string): void {
    if (this.state.phase === RoomPhase.Reveal && this.lastStreamerReveal !== null) {
      // The round first, so the client knows which round this reveals (and whether the last).
      this.messenger.send(sessionId, GameServerMessage.RoundStart, this.roundStartPayload());
      this.messenger.send(
        sessionId,
        GameServerMessage.ViewerReveal,
        this.viewerRevealFor(this.lastStreamerReveal, sessionId),
      );
      return;
    }
    if (this.state.phase === RoomPhase.Finished && this.finalRanking !== null) {
      this.messenger.send(
        sessionId,
        GameServerMessage.ViewerFinished,
        this.viewerFinishedFor(this.finalRanking, sessionId),
      );
      return;
    }
    this.handlePlayerJoined(sessionId);
    if (
      this.state.phase === RoomPhase.Round
      && this.settings.guessVisibility === GuessVisibility.Live
      && this.guessesBySessionId.has(sessionId)
    ) {
      this.messenger.send(sessionId, GameServerMessage.PickSummary, this.currentPickSummary());
    }
  }

  private startRound(roundIndex: number): void {
    this.currentVideo = this.videosById.get(this.roundVideoIds[roundIndex - 1]) ?? null;
    this.loadedSessionIds.clear();
    this.guessesBySessionId.clear();
    this.timerStartedAt = null;
    this.roundEndsAt = 0;
    this.pickSummarySentAt = null;
    this.clearPickSummaryTimer();
    this.state.phase = RoomPhase.Round;
    this.state.roundIndex = roundIndex;
    this.state.roundEndsAt = 0;
    this.state.lockedInCount = 0;
    for (const player of this.state.players.values()) {
      player.hasLockedIn = false;
    }
    this.messenger.broadcast(GameServerMessage.RoundStart, this.roundStartPayload());
    this.thumbnailWait = this.clock.setTimeout(() => this.startTimer(), this.thumbnailLoadCapMs);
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

  /**
   * Streamer rooms, Live visibility: the viewer who just locked in gets the summary now;
   * every locked-in viewer gets it at most once per interval, the last change included.
   * The host never does: they cannot lock in, and the audience watches their screen.
   */
  private announceStreamerLockIn(sessionId: string): void {
    const now = this.clock.now();
    if (this.pickSummaryTimer !== null) {
      this.messenger.send(sessionId, GameServerMessage.PickSummary, this.currentPickSummary());
      return;
    }
    const intervalPassed = this.pickSummarySentAt === null
      || now - this.pickSummarySentAt >= PICK_SUMMARY_INTERVAL_MS;
    if (intervalPassed) {
      this.sendPickSummaryToLockedIn();
      return;
    }
    this.messenger.send(sessionId, GameServerMessage.PickSummary, this.currentPickSummary());
    this.pickSummaryTimer = this.clock.setTimeout(() => {
      this.pickSummaryTimer = null;
      if (!this.stopped && this.state.phase === RoomPhase.Round) {
        this.sendPickSummaryToLockedIn();
      }
    }, (this.pickSummarySentAt as number) + PICK_SUMMARY_INTERVAL_MS - now);
  }

  private sendPickSummaryToLockedIn(): void {
    this.pickSummarySentAt = this.clock.now();
    const payload = this.currentPickSummary();
    for (const sessionId of this.guessesBySessionId.keys()) {
      this.messenger.send(sessionId, GameServerMessage.PickSummary, payload);
    }
  }

  private clearPickSummaryTimer(): void {
    this.pickSummaryTimer?.clear();
    this.pickSummaryTimer = null;
  }

  /** The round's picks so far, capped; the guesses map keeps lock-in order. */
  private currentPickSummary(): PickSummaryPayload {
    const viewerCount = [...this.state.players.values()]
      .filter((player) => !player.spectator)
      .length;
    return summarizePicks([...this.guessesBySessionId.values()], viewerCount, PICK_SUMMARY_SIZE);
  }

  /** Every non-spectator, ranked by score and then by when they joined. */
  private rankViewers(): RankedStanding[] {
    return rankStandings(
      [...this.state.players.entries()]
        .filter(([, player]) => !player.spectator)
        .map(([sessionId, player]) => ({
          sessionId,
          nickname: player.nickname,
          score: player.score,
          joinedAt: new Date(player.connectedAt),
        })),
    );
  }

  private viewerRevealFor(reveal: StreamerReveal, sessionId: string): ViewerRevealPayload {
    return {
      answer: reveal.answer,
      skipped: reveal.skipped,
      leaderboard: buildLeaderboard(reveal.ranked, sessionId, LEADERBOARD_SIZE),
      own: reveal.results.get(sessionId) ?? null,
      picks: reveal.picks,
    };
  }

  private viewerFinishedFor(ranked: RankedStanding[], sessionId: string): ViewerFinishedPayload {
    return { leaderboard: buildLeaderboard(ranked, sessionId, LEADERBOARD_SIZE) };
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

  /** @param skipped - whether the host skipped the round (streamer rooms), so nobody scores */
  private endRound(skipped = false): void {
    if (this.state.phase !== RoomPhase.Round || this.currentVideo === null) {
      return;
    }
    this.thumbnailWait?.clear();
    this.thumbnailWait = null;
    this.roundTimer?.clear();
    this.roundTimer = null;
    this.clearPickSummaryTimer();
    if (this.settings.streamerMode) {
      this.revealToEachClient(this.currentVideo, skipped);
      return;
    }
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

  /**
   * Streamer rooms: scores the viewers (unless skipped) and sends every client their own
   * reveal. Each carries the top list, never one entry per viewer.
   */
  private revealToEachClient(video: PlaylistVideo, skipped: boolean): void {
    const answer = { videoId: video.videoId, channelId: video.channelId };
    const results = new Map<string, ViewerRoundResult>();
    for (const [sessionId, player] of this.state.players) {
      if (player.spectator) {
        continue;
      }
      const guess = this.guessesBySessionId.get(sessionId) ?? null;
      const scored = skipped ? null : guess;
      const score = scoreRound(scored, answer, this.settings, this.roundDurationMs());
      player.score += score.total;
      results.set(sessionId, {
        score,
        videoId: guess === null ? null : guess.videoId,
        channelId: guess === null ? null : guess.channelId,
      });
    }
    this.state.phase = RoomPhase.Reveal;
    this.state.roundEndsAt = 0;
    const reveal: StreamerReveal = {
      answer: video.toJSON(),
      skipped,
      ranked: this.rankViewers(),
      picks: this.currentPickSummary(),
      results,
    };
    this.lastStreamerReveal = reveal;
    for (const sessionId of this.state.players.keys()) {
      const payload = this.viewerRevealFor(reveal, sessionId);
      this.messenger.send(sessionId, GameServerMessage.ViewerReveal, payload);
    }
  }

  private finish(): void {
    this.state.phase = RoomPhase.Finished;
    if (this.settings.streamerMode) {
      const ranked = this.rankViewers();
      this.finalRanking = ranked;
      for (const sessionId of this.state.players.keys()) {
        const payload = this.viewerFinishedFor(ranked, sessionId);
        this.messenger.send(sessionId, GameServerMessage.ViewerFinished, payload);
      }
      return;
    }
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
