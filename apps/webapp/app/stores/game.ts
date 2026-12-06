import { computed, ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import { GameCloseCode, RoomPhase } from '@tubeguessr/core/games/enums';
import { rankStandings } from '@tubeguessr/core/games/policies';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import {
  acknowledgeThumbnail as sendThumbnailAcknowledgement,
  kickPlayer as sendKick,
  listenToRoom,
  reconnectGame,
  requestNextRound,
  requestPlayAgain,
  sendGuess,
  skipRound as sendSkip,
  startGame,
} from '~/fetchers/game.fetchers';
import type {
  CurrentRound,
  GameRoom,
  GameRoomSnapshot,
  GuessPick,
  GuessRejectionReason,
  Leaderboard,
  PickSummaryPayload,
  RoomPlayer,
  RoomSettings,
  RoundRevealPayload,
  RankedStanding,
  ViewerRevealPayload,
} from '~/types';
import { RoomEndReason } from '~/types';
import {
  forgetRoomReconnection,
  readRoomReconnection,
  saveRoomReconnection,
} from '~/utils/roomReconnection';

/**
 * How long a guess may go unanswered before the store stops waiting for it.
 *
 * A lock-in is confirmed within a patch (≤ 50 ms) and a refusal at once; the one guess the
 * server answers with silence is one that arrived at or after the deadline. Without a limit
 * the player would be left "locking in" until the reveal.
 */
export const GUESS_ANSWER_TIMEOUT_MILLISECONDS = 5_000;

/**
 * When to try reconnecting after the connection drops, in milliseconds (each delay waits
 * from the end of the previous attempt). With every attempt capped at
 * {@link RECONNECT_ATTEMPT_TIMEOUT_MILLISECONDS}, the last one starts by 16 s and ends by
 * 19 s: inside the game server's 20 s reconnection window, so it still finds the seat held.
 */
const RECONNECT_DELAYS_MILLISECONDS: readonly number[] = [0, 1_000, 2_000, 4_000];

/**
 * How long one reconnection attempt may take before the store stops waiting for it. Short
 * enough that a hanging request cannot push the later tries past the server's window.
 */
const RECONNECT_ATTEMPT_TIMEOUT_MILLISECONDS = 3_000;

/** When to try resuming a room after a reload: twice, a second apart. */
const RESUME_DELAYS_MILLISECONDS: readonly number[] = [0, 1_000];

/**
 * The close code of a leave the server meant (the room was closed on purpose): there is no
 * seat to come back to, so the store does not try.
 */
const CONSENTED_CLOSE_CODE = 4000;

/**
 * The close codes a streamer room ends a connection with on purpose, and what each tells the
 * person. Like a consented leave, neither leaves a seat to come back to: a kicked viewer is
 * removed at once and barred, and a room the host closed is gone.
 */
const END_REASON_BY_CLOSE_CODE: Readonly<Record<number, RoomEndReason>> = {
  [GameCloseCode.Kicked]: RoomEndReason.Kicked,
  [GameCloseCode.ClosedByHost]: RoomEndReason.ClosedByHost,
};

/** Resolves after a delay; at once for 0. */
function wait(milliseconds: number): Promise<void> {
  if (milliseconds === 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * One reconnection attempt, abandoned after {@link RECONNECT_ATTEMPT_TIMEOUT_MILLISECONDS}.
 * A connection that arrives after it was abandoned is left at once, so it never becomes a
 * second player.
 */
async function attemptReconnect(serverUrl: string, token: string): Promise<GameRoom> {
  let abandoned = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const attempt = reconnectGame(serverUrl, token).then((back) => {
    if (abandoned) void back.leave();
    return back;
  });
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abandoned = true;
      reject(new Error('reconnection attempt timed out'));
    }, RECONNECT_ATTEMPT_TIMEOUT_MILLISECONDS);
  });
  try {
    return await Promise.race([attempt, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The room this browser tab is connected to, and everything the room has said.
 *
 * A connection outlives the page that opened it: the host creates a room on `/play/new` and
 * is sent to `/play/<id>`, and the second page must find the socket the first one opened
 * rather than join again and become a second player. That is state two pages have to agree
 * about, which is what a store is for.
 *
 * **The room is listened to from the moment it is adopted.** A player joining mid-round is
 * sent `round:start` at once, before any page has mounted, and a message nobody listens for
 * is lost. So the listening starts here, in the same tick the join resolves.
 *
 * **The phase follows the messages, not the state.** The server sends `round:start` and
 * `round:reveal` the moment they happen and the matching state patch up to 50 ms later, so
 * the state is only read for the phase until the first message arrives (a player arriving
 * during a reveal, say). For the same reason a lock-in the state reports is trusted only
 * once the state has caught up with the round the messages announced.
 *
 * **A dropped connection is recovered, not just reported.** The game server holds a dropped
 * player's seat, score and host role for a short window; the store tries to reconnect within
 * it, and only if every try fails reports the connection lost. A reload is recovered the same
 * way: the room's reconnection token is kept in this tab's session storage, and `resume` uses
 * it before the page asks for a nickname again. Leaving on purpose forgets it.
 *
 * **The room is held in a `shallowRef`, and everything read from it is plain data.** A `Room`
 * is a live socket with its own state tree; making it deeply reactive would wrap every field
 * of it in a proxy and would try to put it in the SSR payload, where it cannot go. Nothing
 * here runs on the server: only a browser can open the connection.
 */
export const useGameStore = defineStore('game', () => {
  /** The room joined, or `null`. */
  const room = shallowRef<GameRoom | null>(null);

  /** The nickname the room was joined under, as typed (the room may have adjusted it). */
  const nickname = shallowRef<string | null>(null);

  /** The game server the room is on, or `null` when it was not given (no reconnecting then). */
  let serverUrl: string | null = null;

  /** Whether the connection dropped and the store is trying to get back in. */
  const reconnecting = ref(false);

  /** The room's synced state as last read, or `null` before it first arrives. */
  const snapshot = shallowRef<GameRoomSnapshot | null>(null);

  /** The phase the last message put the room in, or `null` before any message. */
  const messagePhase = ref<RoomPhase | null>(null);

  /** The round being played or revealed, as `round:start` announced it. */
  const round = shallowRef<CurrentRound | null>(null);

  /** The round's deadline in epoch milliseconds, server time; 0 while no timer runs. */
  const roundEndsAt = ref(0);

  /**
   * Who `guess:locked` said has locked in this round, with their pick when this client was
   * allowed to see it (live visibility, after locking in itself) and `null` otherwise.
   */
  const lockedPicks = shallowRef<Record<string, GuessPick | null>>({});

  /** The last round's answer and scores, while it is being revealed. */
  const reveal = shallowRef<RoundRevealPayload | null>(null);

  /** The final standings `game:finished` sent, or `null`. */
  const finalStandings = shallowRef<RankedStanding[] | null>(null);

  /**
   * Streamer rooms: what the locked-in viewers have picked so far this round, or `null`.
   * The room sends it only to a viewer who has locked in, and only in live visibility.
   */
  const pickSummary = shallowRef<PickSummaryPayload | null>(null);

  /** Streamer rooms: the last round's reveal as this client sees it, while it is shown. */
  const viewerReveal = shallowRef<ViewerRevealPayload | null>(null);

  /** Streamer rooms: the final top list as this client sees it, or `null`. */
  const viewerStandings = shallowRef<Leaderboard | null>(null);

  /** Why the room ended this tab's place in it on purpose, or `null`. */
  const endedReason = ref<RoomEndReason | null>(null);

  /** Why this player's last guess was refused, or `null`. */
  const guessRejection = ref<GuessRejectionReason | null>(null);

  /** Whether a guess has gone out this round with no answer yet. */
  const guessSent = ref(false);

  /** The timer that gives up on an unanswered guess, or `null`. */
  let guessTimeout: ReturnType<typeof setTimeout> | null = null;

  /** Stops waiting for the guess that is out, if any. */
  function settleGuess(): void {
    guessSent.value = false;
    if (guessTimeout !== null) clearTimeout(guessTimeout);
    guessTimeout = null;
  }

  /** The round whose thumbnail this client has acknowledged, or 0. */
  const acknowledgedRoundIndex = ref(0);

  /** Whether the connection closed without this tab leaving. */
  const connectionLost = ref(false);

  /** The joined room's id, or `null`. */
  const roomId = computed<string | null>(() => room.value?.roomId ?? null);

  /** This client's session in the room, or `null`. */
  const sessionId = computed<string | null>(() => room.value?.sessionId ?? null);

  /** Where the room is in its life. */
  const phase = computed<RoomPhase>(() => (
    messagePhase.value ?? snapshot.value?.phase ?? RoomPhase.Lobby
  ));

  /** The host's session, or an empty string before the state arrives. */
  const hostSessionId = computed<string>(() => snapshot.value?.hostSessionId ?? '');

  /** Whether this client hosts the room. */
  const isHost = computed<boolean>(() => (
    sessionId.value !== null && sessionId.value === hostSessionId.value
  ));

  /** The settings the room mirrors, or `null` before the state arrives. */
  const settings = computed<RoomSettings | null>(() => snapshot.value?.settings ?? null);

  /** Streamer rooms: how many viewers are connected (one inside their reconnection window is not); 0 in a normal room. */
  const viewerCount = computed<number>(() => snapshot.value?.viewerCount ?? 0);

  /** Streamer rooms: how many viewers have locked in this round; 0 in a normal room. */
  const lockedInCount = computed<number>(() => snapshot.value?.lockedInCount ?? 0);

  /**
   * Whether the room is a streamer room.
   *
   * The setting says so once the state arrives; a spectating seat in the state (the host's,
   * as the host sees it) or a message only streamer rooms send says so as well, so the
   * answer does not wait on any one of them.
   */
  const isStreamerRoom = computed<boolean>(() => (
    snapshot.value?.settings.streamerMode === true
    || snapshot.value?.players.some((player) => player.spectator) === true
    || viewerReveal.value !== null
    || viewerStandings.value !== null
  ));

  /** The playlist import the room plays, or `null` before the state says. */
  const importId = computed<PlaylistImportId | null>(() => snapshot.value?.importId ?? null);

  /**
   * The players, oldest first, with `hasLockedIn` meaning "this round".
   *
   * The state's flag counts only once the state is on the round the messages announced;
   * until then it may still be the previous round's.
   */
  const players = computed<RoomPlayer[]>(() => {
    const current = snapshot.value;
    if (current === null) return [];
    const stateIsOnThisRound = current.phase === RoomPhase.Round
      && round.value !== null
      && current.roundIndex === round.value.roundIndex;
    return current.players.map((player) => ({
      ...player,
      hasLockedIn: (stateIsOnThisRound && player.hasLockedIn)
        || player.sessionId in lockedPicks.value,
    }));
  });

  /** Whether this player has locked in this round. */
  const hasLockedIn = computed<boolean>(() => (
    players.value.some((player) => player.sessionId === sessionId.value && player.hasLockedIn)
  ));

  /** Whether a guess has gone out and neither a lock-in nor a refusal has come back. */
  const awaitingLockIn = computed<boolean>(() => guessSent.value && !hasLockedIn.value);

  /**
   * The final standings: as `game:finished` sent them, or, for a player who arrived after
   * the game finished, ranked from the state by the same rule the server uses (tied scores
   * share a rank, listed by who joined first).
   */
  const standings = computed<RankedStanding[] | null>(() => {
    if (finalStandings.value !== null) return finalStandings.value;
    if (phase.value !== RoomPhase.Finished) return null;
    return rankStandings(
      players.value
        .filter((player) => !player.spectator)
        .map(({ sessionId: playerSessionId, nickname: playerNickname, score, connectedAt }) => ({
          sessionId: playerSessionId,
          nickname: playerNickname,
          score,
          joinedAt: new Date(connectedAt),
        })),
    );
  });

  /** Forgets the game that ended, when the host plays again: the room is in its lobby. */
  function forgetFinishedGame(): void {
    messagePhase.value = RoomPhase.Lobby;
    round.value = null;
    roundEndsAt.value = 0;
    lockedPicks.value = {};
    reveal.value = null;
    finalStandings.value = null;
    pickSummary.value = null;
    viewerReveal.value = null;
    viewerStandings.value = null;
    guessRejection.value = null;
    settleGuess();
    acknowledgedRoundIndex.value = 0;
  }

  /** Forgets everything the previous room said. */
  function resetRoomState(): void {
    snapshot.value = null;
    messagePhase.value = null;
    round.value = null;
    roundEndsAt.value = 0;
    lockedPicks.value = {};
    reveal.value = null;
    finalStandings.value = null;
    pickSummary.value = null;
    viewerReveal.value = null;
    viewerStandings.value = null;
    endedReason.value = null;
    guessRejection.value = null;
    settleGuess();
    acknowledgedRoundIndex.value = 0;
    connectionLost.value = false;
    reconnecting.value = false;
  }

  /** Starts listening to a room; every handler ignores a room that is no longer held. */
  function listen(joined: GameRoom): void {
    const isHeld = (): boolean => room.value === joined;
    listenToRoom(joined, {
      snapshot: (next) => {
        if (isHeld()) snapshot.value = next;
      },
      roundStart: (message) => {
        if (!isHeld()) return;
        messagePhase.value = RoomPhase.Round;
        round.value = { roundIndex: message.roundIndex, thumbnailUrl: message.thumbnailUrl };
        roundEndsAt.value = 0;
        lockedPicks.value = {};
        reveal.value = null;
        pickSummary.value = null;
        viewerReveal.value = null;
        guessRejection.value = null;
        settleGuess();
      },
      roundTimer: (message) => {
        if (isHeld()) roundEndsAt.value = message.roundEndsAt;
      },
      guessLocked: (message) => {
        if (!isHeld()) return;
        const pick = typeof message.channelId === 'string'
          ? { videoId: message.videoId ?? null, channelId: message.channelId }
          : null;
        lockedPicks.value = { ...lockedPicks.value, [message.sessionId]: pick };
      },
      guessRejected: (message) => {
        if (!isHeld()) return;
        guessRejection.value = message.reason;
        settleGuess();
      },
      roundReveal: (message) => {
        if (!isHeld()) return;
        messagePhase.value = RoomPhase.Reveal;
        reveal.value = message;
        roundEndsAt.value = 0;
        settleGuess();
      },
      gameFinished: (message) => {
        if (!isHeld()) return;
        messagePhase.value = RoomPhase.Finished;
        finalStandings.value = message.standings;
        reveal.value = null;
      },
      pickSummary: (message) => {
        if (isHeld()) pickSummary.value = message;
      },
      viewerReveal: (message) => {
        if (!isHeld()) return;
        messagePhase.value = RoomPhase.Reveal;
        viewerReveal.value = message;
        pickSummary.value = null;
        roundEndsAt.value = 0;
        settleGuess();
      },
      viewerFinished: (message) => {
        if (!isHeld()) return;
        messagePhase.value = RoomPhase.Finished;
        viewerStandings.value = message.leaderboard;
        viewerReveal.value = null;
      },
      gameRestarted: () => {
        if (isHeld()) forgetFinishedGame();
      },
      left: (code) => {
        if (isHeld()) void recover(joined, code);
      },
    });
  }

  /**
   * Takes over a room that was just joined, and starts listening to it.
   *
   * A room already held is left first, unless it is the one being handed in: a tab is in
   * one room at a time, and a second connection would count as a second player.
   *
   * @param joined - the room the game server admitted this tab to
   * @param joinedAs - the nickname it was joined under
   * @param gameServerUrl - the server it is on; without it a dropped connection is only
   * reported, never recovered
   */
  function adoptRoom(joined: GameRoom, joinedAs: string, gameServerUrl?: string): void {
    const previous = room.value;
    if (gameServerUrl !== undefined) serverUrl = gameServerUrl;
    saveRoomReconnection(joined.roomId, { token: joined.reconnectionToken, nickname: joinedAs });
    if (previous === joined) {
      nickname.value = joinedAs;
      return;
    }
    room.value = joined;
    nickname.value = joinedAs;
    resetRoomState();
    if (previous !== null) {
      if (previous.roomId !== joined.roomId) forgetRoomReconnection(previous.roomId);
      // Not awaited: the old connection's goodbye has no bearing on the new one, and
      // a failure to say it is the server's to notice by the socket closing.
      void previous.leave();
    }
    listen(joined);
  }

  /**
   * Tries to get back into a room whose connection dropped, a few times over the server's
   * reconnection window. Gives up quietly if the tab lets go of the room meanwhile, and
   * does not try at all when the server closed the room on purpose. A streamer room's
   * kick or closing is said as such, rather than as a lost connection.
   */
  async function recover(dropped: GameRoom, closeCode: number): Promise<void> {
    const ended = END_REASON_BY_CLOSE_CODE[closeCode];
    if (ended !== undefined) {
      endedReason.value = ended;
      forgetRoomReconnection(dropped.roomId);
      return;
    }
    const url = serverUrl;
    if (url === null || closeCode === CONSENTED_CLOSE_CODE) {
      connectionLost.value = true;
      forgetRoomReconnection(dropped.roomId);
      return;
    }
    const joinedAs = nickname.value ?? '';
    reconnecting.value = true;
    for (const delay of RECONNECT_DELAYS_MILLISECONDS) {
      await wait(delay);
      if (room.value !== dropped) return;
      try {
        const back = await attemptReconnect(url, dropped.reconnectionToken);
        if (room.value !== dropped) {
          void back.leave();
          return;
        }
        adoptRoom(back, joinedAs, url);
        return;
      } catch {
        // Not back yet: the next delay, or giving up.
      }
    }
    if (room.value !== dropped) return;
    reconnecting.value = false;
    connectionLost.value = true;
    forgetRoomReconnection(dropped.roomId);
  }

  /**
   * Comes back into a room this tab was in before a reload, as the same player.
   *
   * @param targetRoomId - the room the page is for
   * @param gameServerUrl - the server it is on
   * @returns whether the tab is back in the room; `false` when it kept nothing for it or
   * the server no longer holds the seat (then the tab forgets it)
   */
  async function resume(targetRoomId: string, gameServerUrl: string): Promise<boolean> {
    const kept = readRoomReconnection(targetRoomId);
    if (kept === null) return false;
    // More than one try: the server may not yet have noticed the reloaded page's old socket.
    for (const delay of RESUME_DELAYS_MILLISECONDS) {
      await wait(delay);
      try {
        const back = await attemptReconnect(gameServerUrl, kept.token);
        adoptRoom(back, kept.nickname, gameServerUrl);
        return true;
      } catch {
        // Not back yet: the next delay, or giving up.
      }
    }
    forgetRoomReconnection(targetRoomId);
    return false;
  }

  /** Leaves the room and forgets it, here and in this tab's storage. Does nothing when there is none. */
  async function leave(): Promise<void> {
    const held = room.value;
    room.value = null;
    nickname.value = null;
    resetRoomState();
    if (held !== null) {
      forgetRoomReconnection(held.roomId);
      await held.leave();
    }
  }

  /** The host asks to begin the game. */
  function start(): void {
    if (room.value !== null) startGame(room.value);
  }

  /**
   * Tells the room this client has drawn a round's thumbnail.
   *
   * Sent once per round, and only for the round being played: a thumbnail that finished
   * loading after its round was over says nothing about the current one.
   *
   * @param roundIndex - the round whose thumbnail was drawn
   */
  function acknowledgeThumbnail(roundIndex: number): void {
    if (room.value === null || round.value?.roundIndex !== roundIndex) return;
    if (acknowledgedRoundIndex.value === roundIndex) return;
    acknowledgedRoundIndex.value = roundIndex;
    sendThumbnailAcknowledgement(room.value, roundIndex);
  }

  /**
   * Locks in a guess, once: nothing goes out while one is awaiting an answer or after the
   * player has locked in.
   *
   * @param pick - the video and its channel, or the channel alone
   */
  function guess(pick: GuessPick): void {
    if (room.value === null || guessSent.value || hasLockedIn.value) return;
    guessRejection.value = null;
    guessSent.value = true;
    guessTimeout = setTimeout(settleGuess, GUESS_ANSWER_TIMEOUT_MILLISECONDS);
    sendGuess(room.value, pick);
  }

  /** The host asks to move on from a reveal. */
  function next(): void {
    if (room.value !== null) requestNextRound(room.value);
  }

  /** The host asks to play again in the same room once the game is over. */
  function playAgain(): void {
    if (room.value !== null) requestPlayAgain(room.value);
  }

  /** The streamer-room host ends the running round without scoring it. */
  function skipRound(): void {
    if (room.value !== null) sendSkip(room.value);
  }

  /**
   * The streamer-room host removes a viewer, who is barred from the room.
   *
   * @param targetSessionId - the viewer to remove
   */
  function kickPlayer(targetSessionId: string): void {
    if (room.value !== null) sendKick(room.value, targetSessionId);
  }

  return {
    room,
    nickname,
    roomId,
    sessionId,
    phase,
    hostSessionId,
    isHost,
    settings,
    importId,
    players,
    round,
    roundEndsAt,
    lockedPicks,
    hasLockedIn,
    awaitingLockIn,
    guessRejection,
    reveal,
    standings,
    connectionLost,
    reconnecting,
    isStreamerRoom,
    viewerCount,
    lockedInCount,
    pickSummary,
    viewerReveal,
    viewerStandings,
    endedReason,
    adoptRoom,
    resume,
    leave,
    start,
    acknowledgeThumbnail,
    guess,
    next,
    playAgain,
    skipRound,
    kickPlayer,
  };
});
