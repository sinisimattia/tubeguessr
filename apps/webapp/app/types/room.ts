import type { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import type { RoundScore } from '@tubeguessr/core/games/types';
import type { PlaylistImportId, PlaylistVideoJSON } from '@tubeguessr/core/playlists/types';

/**
 * Types for playing in a room: the game server's message vocabulary, what its synced state
 * looks like once read, and the view-models the room page's organisms are handed.
 *
 * The message names and payloads are a hand-maintained copy of the game server's own
 * (`apps/game-server/src/rounds/RoundServerMessage.ts`, `rooms/GameRoomMessage.ts` and
 * `rounds/types/`), for the same reason `GameServerErrorCode` is: the two apps share no
 * package for transport vocabulary. What a room *is* (phases, modes, scores, videos) is
 * core's and is imported.
 */

/** The messages the game server sends during a game. */
export enum GameServerMessage {
  /** A round begins: its number and thumbnail, and nothing else about the video. */
  RoundStart = 'round:start',
  /** The round's deadline; sent again if the first-lock-in countdown shortens it. */
  RoundTimer = 'round:timer',
  /** A player locked in; in live visibility, with their pick for those who have locked in too. */
  GuessLocked = 'guess:locked',
  /** A guess was refused, to the player who sent it only. */
  GuessRejected = 'guess:rejected',
  /** The round is over: the answer, everyone's points and everyone's picks. */
  RoundReveal = 'round:reveal',
  /** The last round is over: the final standings. */
  GameFinished = 'game:finished',
}

/** The messages a client sends to a room. */
export enum GameClientMessage {
  /** The host leaves the lobby and begins the first round. */
  Start = 'start',
  /** This client has drawn a round's thumbnail. */
  ThumbnailLoaded = 'thumbnail:loaded',
  /** This player locks in a guess. */
  Guess = 'guess',
  /** The host moves on from a reveal. */
  Next = 'next',
}

/**
 * Why the game server refused a guess.
 *
 * Each member has one translated message, `game.guessErrors.<member>`. The player is not
 * locked in and may guess again.
 */
export enum GuessRejectionReason {
  /** The guess was not an object with the fields the game's mode needs. */
  InvalidGuess = 'invalid_guess',
  /** Regular mode: the video is not in the room's playlist. */
  UnknownVideo = 'unknown_video',
  /** Guess-the-channel mode: no video in the room's playlist comes from that channel. */
  UnknownChannel = 'unknown_channel',
}

/** `round:start`. */
export interface RoundStartMessage {
  /** The round, counting from 1. */
  roundIndex: number;
  /** The official thumbnail on YouTube's servers. Drawn on a canvas, never shown as a link. */
  thumbnailUrl: string;
}

/** `round:timer`. */
export interface RoundTimerMessage {
  /** The deadline, in milliseconds since the Unix epoch (UTC), by the server's clock. */
  roundEndsAt: number;
}

/** `guess:locked`. The pick is present only once the recipient has locked in too. */
export interface GuessLockedMessage {
  /** The player who locked in. */
  sessionId: string;
  /** The video they picked; `null` in guess-the-channel mode. */
  videoId?: string | null;
  /** The channel of their guess. */
  channelId?: string;
}

/** `guess:rejected`. */
export interface GuessRejectedMessage {
  /** Why. */
  reason: GuessRejectionReason;
}

/** `round:reveal`. Every map is keyed by session, one entry per player present. */
export interface RoundRevealMessage {
  /** The round's video, in full. */
  answer: PlaylistVideoJSON;
  /** Each player's points for the round. */
  scores: Record<string, RoundScore>;
  /** Each player's picked video; `null` for no guess, and always in guess-the-channel mode. */
  picks: Record<string, string | null>;
  /** Each player's guessed channel; `null` for no guess. */
  channelPicks: Record<string, string | null>;
}

/** One line of the final standings. */
export interface Standing {
  /** The player's session. */
  sessionId: string;
  /** The player's nickname. */
  nickname: string;
  /** Their total points. */
  score: number;
}

/** `game:finished`. */
export interface GameFinishedMessage {
  /** Every player present, highest score first; ties go to whoever joined first. */
  standings: Standing[];
}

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
  /** The players, oldest first. */
  players: RoomPlayer[];
}

/** Everything a room says, as the game store wants to hear it. */
export interface GameRoomListener {
  /** The synced state changed. */
  readonly snapshot: (snapshot: GameRoomSnapshot) => void;
  /** A round began. */
  readonly roundStart: (message: RoundStartMessage) => void;
  /** The round's deadline was set or shortened. */
  readonly roundTimer: (message: RoundTimerMessage) => void;
  /** A player locked in. */
  readonly guessLocked: (message: GuessLockedMessage) => void;
  /** This player's guess was refused. */
  readonly guessRejected: (message: GuessRejectedMessage) => void;
  /** The round is over. */
  readonly roundReveal: (message: RoundRevealMessage) => void;
  /** The game is over. */
  readonly gameFinished: (message: GameFinishedMessage) => void;
  /** The connection closed, for any reason. */
  readonly left: () => void;
}

/** The round being played, as `round:start` announced it. */
export type CurrentRound = RoundStartMessage;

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
