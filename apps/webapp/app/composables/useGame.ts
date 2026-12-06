import type { ComputedRef, Ref } from 'vue';
import type { RoomPhase } from '@tubeguessr/core/games/enums';
import type { GameSettings } from '@tubeguessr/core/games/types';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { GameServerRefusal } from '~/fetchers/GameServerRefusal';
import { createGame, joinGame } from '~/fetchers/game.fetchers';
import { useGameStore } from '~/stores/game';
import type {
  CurrentRound,
  GameRoom,
  GuessPick,
  GuessRejectionReason,
  Leaderboard,
  PickSummaryPayload,
  RankedStanding,
  RoomEndReason,
  RoomPlayer,
  RoomSettings,
  RoundRevealPayload,
  ViewerRevealPayload,
} from '~/types';
import { GameRefusalReason } from '~/types';

/** Creating, joining and playing a game, as a page reaches it. */
export interface UseGame {
  /** Whether a request to the game server is in flight. */
  readonly pending: Ref<boolean>;
  /** Why the last attempt was refused, or `null` when it was not or none was made. */
  readonly refusal: Ref<GameRefusalReason | null>;
  /**
   * Creates a room from an import and joins it as the host.
   *
   * @param importId - the playlist import the game is played on
   * @param settings - what the host chose
   * @param nickname - the host's nickname as typed
   * @returns the new room's id, or `null` when it was refused (see {@link refusal})
   */
  readonly create: (
    importId: PlaylistImportId,
    settings: GameSettings,
    nickname: string,
  ) => Promise<string | null>;
  /**
   * Joins an existing room.
   *
   * @param roomId - the room's id
   * @param nickname - the player's nickname as typed
   * @returns the room's id, or `null` when it was refused (see {@link refusal})
   */
  readonly join: (roomId: string, nickname: string) => Promise<string | null>;
  /**
   * Comes back into a room this tab was in before a reload, as the same player. Pending
   * while it tries; a failure is not a refusal, the page simply asks for a nickname.
   *
   * @param roomId - the room's id
   * @returns whether the tab is back in the room
   */
  readonly resume: (roomId: string) => Promise<boolean>;
  /**
   * Whether this tab already holds a connection to a room.
   *
   * @param roomId - the room's id
   * @returns `true` when the held room is that one
   */
  readonly isInRoom: (roomId: string) => boolean;
  /** This client's session in the room, or `null`. */
  readonly sessionId: ComputedRef<string | null>;
  /** Where the room is in its life, as its messages last said. */
  readonly phase: ComputedRef<RoomPhase>;
  /** The host's session. */
  readonly hostSessionId: ComputedRef<string>;
  /** Whether this client hosts the room. */
  readonly isHost: ComputedRef<boolean>;
  /** The settings the room mirrors, or `null` before the state arrives. */
  readonly settings: ComputedRef<RoomSettings | null>;
  /** The playlist import the room plays, or `null` before the state says. */
  readonly importId: ComputedRef<PlaylistImportId | null>;
  /** The players, oldest first, with this round's lock-ins. */
  readonly players: ComputedRef<RoomPlayer[]>;
  /** The round being played or revealed, or `null`. */
  readonly round: ComputedRef<CurrentRound | null>;
  /** The round's deadline in epoch milliseconds, server time; 0 while no timer runs. */
  readonly roundEndsAt: ComputedRef<number>;
  /** Who has locked in this round, with the pick when this client may see it. */
  readonly lockedPicks: ComputedRef<Record<string, GuessPick | null>>;
  /** Whether this player has locked in this round. */
  readonly hasLockedIn: ComputedRef<boolean>;
  /** Whether a guess is out with no answer yet. */
  readonly awaitingLockIn: ComputedRef<boolean>;
  /** Why the last guess was refused, or `null`. */
  readonly guessRejection: ComputedRef<GuessRejectionReason | null>;
  /** The round's answer and scores while it is revealed, or `null`. */
  readonly reveal: ComputedRef<RoundRevealPayload | null>;
  /** The final standings once the game is over, or `null`. */
  readonly standings: ComputedRef<RankedStanding[] | null>;
  /** Whether the connection closed without this tab leaving, and could not be recovered. */
  readonly connectionLost: ComputedRef<boolean>;
  /** Whether the connection dropped and the tab is trying to get back into the room. */
  readonly reconnecting: ComputedRef<boolean>;
  /** Whether the room is a streamer room. */
  readonly isStreamerRoom: ComputedRef<boolean>;
  /** Streamer rooms: how many viewers are connected (one inside their reconnection window is not). */
  readonly viewerCount: ComputedRef<number>;
  /** Streamer rooms: how many viewers have locked in this round. */
  readonly lockedInCount: ComputedRef<number>;
  /** Streamer rooms: the locked-in viewers' picks so far, once this viewer has locked in (live). */
  readonly pickSummary: ComputedRef<PickSummaryPayload | null>;
  /** Streamer rooms: the round's reveal as this client sees it, or `null`. */
  readonly viewerReveal: ComputedRef<ViewerRevealPayload | null>;
  /** Streamer rooms: the final top list as this client sees it, or `null`. */
  readonly viewerStandings: ComputedRef<Leaderboard | null>;
  /** Why the room ended this tab's place in it on purpose (kicked, closed), or `null`. */
  readonly endedReason: ComputedRef<RoomEndReason | null>;
  /** The host begins the game. */
  readonly startGame: () => void;
  /**
   * Tells the room this client has drawn a round's thumbnail; once per round.
   *
   * @param roundIndex - the round whose thumbnail was drawn
   */
  readonly acknowledgeThumbnail: (roundIndex: number) => void;
  /**
   * Locks in a guess; ignored while one is out or after locking in.
   *
   * @param pick - the video and its channel, or the channel alone
   */
  readonly lockIn: (pick: GuessPick) => void;
  /** The host moves on from a reveal. */
  readonly nextRound: () => void;
  /** The host plays again in the same room once the game is over: same settings, scores reset. */
  readonly playAgain: () => void;
  /** The streamer-room host ends the running round without scoring it. */
  readonly skipRound: () => void;
  /**
   * The streamer-room host removes a viewer, who is barred from the room.
   *
   * @param sessionId - the viewer to remove
   */
  readonly kickPlayer: (sessionId: string) => void;
  /** Leaves the room and forgets it. */
  readonly leaveRoom: () => Promise<void>;
}

/**
 * Getting into a room on the game server, and playing in it.
 *
 * There is no service between this and the fetchers, unlike the HTTP features: core defines
 * no `I*Service` for a room, which is a live connection and not a request/response
 * contract, so there is no contract to implement and nothing for a conformance suite to hold.
 *
 * **A refusal is a value here, not a throw.** `GameServerRefusal` is every way the server says
 * no, and a form wants to show the reason beside the fields, not unwind to an error page.
 * What is *not* a refusal still ends up as one (`Unexpected`), so a page handles one shape.
 *
 * The room that comes back is handed to the game store before this resolves, so the page the
 * caller navigates to finds the connection already open.
 *
 * **Once in, the room's state is the store's.** Everything the room said is read from the
 * game store and every verb goes through it; this composable only exposes them, so a page
 * never touches the store or the connection.
 *
 * @returns the state and the verbs
 */
export function useGame(): UseGame {
  const store = useGameStore();
  const pending = ref(false);
  const refusal = ref<GameRefusalReason | null>(null);

  /** Runs one attempt: pending around it, a refusal captured, the room stored. */
  async function attempt(open: () => Promise<GameRoom>, nickname: string): Promise<string | null> {
    // A second attempt while one is open would open a second room, and adopting it would
    // abandon the first without anyone having left it. The page also disables its form
    // while pending; this is the guard for a caller that does not.
    if (pending.value) return null;
    pending.value = true;
    refusal.value = null;
    try {
      const room = await open();
      store.adoptRoom(room, nickname, serverUrl());
      return room.roomId;
    } catch (error) {
      refusal.value = error instanceof GameServerRefusal
        ? error.reason
        : GameRefusalReason.Unexpected;
      return null;
    } finally {
      pending.value = false;
    }
  }

  const serverUrl = (): string => useRuntimeConfig().public.gameServerUrl;

  return {
    pending,
    refusal,
    create: (importId, settings, nickname) => (
      attempt(() => createGame(serverUrl(), importId, settings, nickname), nickname)
    ),
    join: (roomId, nickname) => attempt(() => joinGame(serverUrl(), roomId, nickname), nickname),
    resume: async (roomId) => {
      if (pending.value) return false;
      pending.value = true;
      try {
        return await store.resume(roomId, serverUrl());
      } finally {
        pending.value = false;
      }
    },
    isInRoom: (roomId) => store.roomId === roomId,
    sessionId: computed(() => store.sessionId),
    phase: computed(() => store.phase),
    hostSessionId: computed(() => store.hostSessionId),
    isHost: computed(() => store.isHost),
    settings: computed(() => store.settings),
    importId: computed(() => store.importId),
    players: computed(() => store.players),
    round: computed(() => store.round),
    roundEndsAt: computed(() => store.roundEndsAt),
    lockedPicks: computed(() => store.lockedPicks),
    hasLockedIn: computed(() => store.hasLockedIn),
    awaitingLockIn: computed(() => store.awaitingLockIn),
    guessRejection: computed(() => store.guessRejection),
    reveal: computed(() => store.reveal),
    standings: computed(() => store.standings),
    connectionLost: computed(() => store.connectionLost),
    reconnecting: computed(() => store.reconnecting),
    isStreamerRoom: computed(() => store.isStreamerRoom),
    viewerCount: computed(() => store.viewerCount),
    lockedInCount: computed(() => store.lockedInCount),
    pickSummary: computed(() => store.pickSummary),
    viewerReveal: computed(() => store.viewerReveal),
    viewerStandings: computed(() => store.viewerStandings),
    endedReason: computed(() => store.endedReason),
    startGame: () => store.start(),
    acknowledgeThumbnail: (roundIndex) => store.acknowledgeThumbnail(roundIndex),
    lockIn: (pick) => store.guess(pick),
    nextRound: () => store.next(),
    playAgain: () => store.playAgain(),
    skipRound: () => store.skipRound(),
    kickPlayer: (sessionId) => store.kickPlayer(sessionId),
    leaveRoom: () => store.leave(),
  };
}
