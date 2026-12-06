import type { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import type {
  GameFinishedPayload,
  GuessLockedPayload,
  GuessRejectedPayload,
  PickSummaryPayload,
  RoundRevealPayload,
  RoundScore,
  RoundStartPayload,
  RoundTimerPayload,
  ViewerFinishedPayload,
  ViewerRevealPayload,
} from '@tubeguessr/core/games/types';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';

/**
 * Types for playing in a room: the game server's message vocabulary, what its synced state
 * looks like once read, and the view-models the room page's organisms are handed.
 *
 * The message names and payloads are core's (`@tubeguessr/core/games/enums` and `/types`),
 * the one definition the game server sends and this app reads. Only what is this app's own
 * (state once read, view-models) is defined here.
 */

/** What a guess names: a video and its channel, or a channel alone. */
export interface GuessPick {
  /** The video picked; `null` in guess-the-channel mode. */
  videoId: string | null;
  /** The channel picked, or the picked video's channel. */
  channelId: string;
}

/** One player as the room's state describes them, read into plain data. */
export interface RoomPlayer {
  /** The player's session. */
  sessionId: string;
  /** The name shown to everyone. */
  nickname: string;
  /** Points earned so far. */
  score: number;
  /** Whether the state says the player has locked in this round. */
  hasLockedIn: boolean;
  /** When the player joined, in milliseconds since the Unix epoch (UTC). */
  connectedAt: number;
  /** Streamer rooms: whether this seat is the host, who watches and does not play. */
  spectator: boolean;
}

/** The settings a room shows, as its state mirrors them. */
export interface RoomSettings {
  /** What is guessed. */
  mode: GameMode;
  /** Rounds in the game. */
  roundCount: number;
  /** Length of each round's timer, in seconds. */
  roundTimerSeconds: number;
  /** When guesses become visible to other players. */
  guessVisibility: GuessVisibility;
  /** Whether the room is a streamer room: the host watches and runs it for an audience. */
  streamerMode: boolean;
}

/** The room's synced state at one moment, read out of the live schema into plain data. */
export interface GameRoomSnapshot {
  /** Where the room is in its life. */
  phase: RoomPhase;
  /** The host's session. */
  hostSessionId: string;
  /** The current round, counting from 1; 0 in the lobby. */
  roundIndex: number;
  /** The round's deadline in epoch milliseconds, server time; 0 while no timer runs. */
  roundEndsAt: number;
  /** The playlist import the room plays, or `null` before the state says. */
  importId: PlaylistImportId | null;
  /** The settings mirrored by the room. */
  settings: RoomSettings;
  /**
   * The players, oldest first. In a streamer room a viewer's state holds only their own
   * entry, and the host's holds every one.
   */
  players: RoomPlayer[];
  /** Streamer rooms: how many viewers are connected (one inside their reconnection window is not); 0 in a normal room. */
  viewerCount: number;
  /** Streamer rooms: how many viewers have locked in this round; 0 in a normal room. */
  lockedInCount: number;
}

/** Everything a room says, as the game store wants to hear it. */
export interface GameRoomListener {
  /** The synced state changed. */
  readonly snapshot: (snapshot: GameRoomSnapshot) => void;
  /** A round began. */
  readonly roundStart: (message: RoundStartPayload) => void;
  /** The round's deadline was set or shortened. */
  readonly roundTimer: (message: RoundTimerPayload) => void;
  /** A player locked in. */
  readonly guessLocked: (message: GuessLockedPayload) => void;
  /** This player's guess was refused. */
  readonly guessRejected: (message: GuessRejectedPayload) => void;
  /** The round is over. */
  readonly roundReveal: (message: RoundRevealPayload) => void;
  /** The game is over. */
  readonly gameFinished: (message: GameFinishedPayload) => void;
  /** Streamer rooms: what the locked-in viewers picked so far, for a viewer who has locked in. */
  readonly pickSummary: (message: PickSummaryPayload) => void;
  /** Streamer rooms: the round is over, as this client sees it. */
  readonly viewerReveal: (message: ViewerRevealPayload) => void;
  /** Streamer rooms: the game is over, with the top list as this client sees it. */
  readonly viewerFinished: (message: ViewerFinishedPayload) => void;
  /** The host played again: the room is back in its lobby, the last game forgotten. */
  readonly gameRestarted: () => void;
  /**
   * The connection closed, for any reason.
   *
   * @param code - the WebSocket close code
   */
  readonly left: (code: number) => void;
}

/** What a tab keeps so it can come back into a room as the same player after a reload. */
export interface RoomReconnection {
  /** The room's `reconnectionToken`, which the game server honours for its reconnection window. */
  token: string;
  /** The nickname the room was joined under, as typed. */
  nickname: string;
}

/** The round being played, as `round:start` announced it. */
export type CurrentRound = RoundStartPayload;

/** One channel of the playlist, as the guess-the-channel list offers it. */
export interface ChannelOption {
  /** YouTube channel ID. */
  channelId: string;
  /** Channel name. */
  channelTitle: string;
}

/** A player in a list on the room page. */
export interface RoomPlayerRow {
  /** The player's session. */
  sessionId: string;
  /** The name shown. */
  nickname: string;
  /** Whether they host the room. */
  isHost: boolean;
  /** Whether this row is the person looking at it. */
  isSelf: boolean;
  /** Whether they have locked in this round. */
  hasLockedIn: boolean;
  /** Their pick, readable, when this client may see it; `null` otherwise. */
  pickLabel: string | null;
}

/** A player's line in a round's reveal. */
export interface RevealRow {
  /** The player's session. */
  sessionId: string;
  /** The name shown. */
  nickname: string;
  /** Whether this row is the person looking at it. */
  isSelf: boolean;
  /** Their pick, readable, or `null` when they did not guess. */
  pickLabel: string | null;
  /** Their points for the round. */
  score: RoundScore;
}

/** One pick of a streamer room's summary, ready to show. */
export interface PickShareRow {
  /** What tells the rows apart: the video, or the channel for a channel-only pick. */
  key: string;
  /** The picked video's title, or the channel's name; `null` when it names nothing known. */
  label: string | null;
  /** How many viewers made this pick. */
  count: number;
  /** Its share of the viewers who locked in, as a whole percentage (0 to 100). */
  percentage: number;
}
