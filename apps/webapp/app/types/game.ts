import type { Room } from 'colyseus.js';
import type { GameSettings } from '@tubeguessr/core/games/types';

/**
 * Types for creating and joining a game: the game server's refusal vocabulary, the ways a
 * playlist import can fail, and what the settings form hands the page.
 *
 * What a room *is* (its settings, its players, its phases) is core's and the game
 * server's, and is imported rather than restated here.
 */

/**
 * A live connection to one room on the game server.
 *
 * Not serializable and never part of an SSR payload; the game store holds it in a
 * `shallowRef` on the client alone.
 */
export type GameRoom = Room;

/**
 * The numeric code a game-server refusal carries, grouping the domain error names by kind.
 *
 * A hand-maintained copy of the game server's own table (`toRoomRefusal`): the two apps
 * share no package for transport vocabulary, and `utils/__tests__/gameRefusalReason.spec.ts`
 * pins the names this webapp reads against core's real error classes.
 */
export enum GameServerErrorCode {
  /** The playlist import is missing or has expired. */
  ImportNotFound = 4404,
  /** The settings, the playlist size or the nickname were refused. */
  Refused = 4422,
  /** This address has created as many rooms as the game server allows for now. */
  TooManyRooms = 4429,
  /** The host removed someone from this address, and the room refuses it from then on. */
  Barred = 4403,
  /** The game server could not reach the backend. */
  Unavailable = 4503,
  /** Anything the game server did not foresee. */
  Unexpected = 4500,
  /**
   * Colyseus's own matchmaking code for a room that cannot be joined by id: it does not
   * exist, it has been disposed, or it is locked because it is full. Not in the game
   * server's table; the message tells the cases apart.
   */
  RoomUnavailable = 4212,
}

/**
 * Why creating or joining a game was refused, as a screen tells the person.
 *
 * Each member has one translated message, `game.errors.<member>`; the server's own
 * message is a class name, never prose to show.
 */
export enum GameRefusalReason {
  /** The import the game was to be built from no longer exists. */
  ImportNotFound = 'importNotFound',
  /** A setting is outside its bounds. */
  InvalidSettings = 'invalidSettings',
  /** The playlist has fewer videos than the game has rounds. */
  NotEnoughVideos = 'notEnoughVideos',
  /** Guess-the-channel was chosen for a playlist with a single channel. */
  ChannelModeNeedsSeveralChannels = 'channelModeNeedsSeveralChannels',
  /** The nickname has nothing visible in it. */
  InvalidNickname = 'invalidNickname',
  /** The room the link names does not exist, or no longer does. */
  RoomNotFound = 'roomNotFound',
  /** The room has as many players as it admits. */
  RoomFull = 'roomFull',
  /** This address has created too many rooms recently. */
  TooManyRooms = 'tooManyRooms',
  /** The streamer removed someone from this address, so the room refuses it. */
  Barred = 'barred',
  /** The game server, or the backend behind it, could not be reached. */
  Unavailable = 'unavailable',
  /** Anything else. */
  Unexpected = 'unexpected',
}

/**
 * Why the game server ended this tab's place in a room on purpose, as a screen tells the
 * person. Neither is followed by a reconnection attempt: there is no seat to come back to.
 *
 * Each member has one translated message, `game.ended.<member>`.
 */
export enum RoomEndReason {
  /** The streamer removed this viewer (close code `GameCloseCode.Kicked`). */
  Kicked = 'kicked',
  /** The streamer left or did not come back, so the room closed (`GameCloseCode.ClosedByHost`). */
  ClosedByHost = 'closedByHost',
}

/**
 * Why importing a playlist failed, as a screen tells the person.
 *
 * Each member has one translated message, `game.playlistErrors.<member>`.
 */
export enum PlaylistImportFailure {
  /** The text pasted is not a YouTube playlist link or ID. */
  InvalidLink = 'invalidLink',
  /** Every item of the playlist is private, deleted, not embeddable or the playlist is empty. */
  NoPlayableVideos = 'noPlayableVideos',
  /** The playlist does not exist or is private: it must be made public or unlisted. */
  PlaylistNotAccessible = 'playlistNotAccessible',
  /** YouTube could not be reached. */
  Unavailable = 'unavailable',
  /** The whole deployment has imported as many playlists as it may today. */
  DailyLimitReached = 'dailyLimitReached',
  /** This client has imported too many playlists for now. */
  RateLimited = 'rateLimited',
  /** The import read back is missing or has expired. */
  NotFound = 'notFound',
  /** Anything else. */
  Unexpected = 'unexpected',
}

/** What an import is worth knowing about when choosing settings. */
export interface PlaylistSummary {
  /** How many playable videos the import holds. */
  videoCount: number;
  /** How many distinct channels those videos come from. */
  channelCount: number;
}

/** What the settings form hands the page when the host presses create. */
export interface GameSubmission {
  /** The settings, already checked against the playlist. */
  settings: GameSettings;
  /** The host's nickname as typed; the room normalizes it. */
  nickname: string;
}
