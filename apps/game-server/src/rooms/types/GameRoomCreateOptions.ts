/**
 * What a client sends to create a room.
 *
 * Nothing is trusted: the room checks every field, so each is typed `unknown`.
 */
export interface GameRoomCreateOptions {
  /** The playlist import the game is played on. */
  importId?: unknown;
  /** The settings the host chose. */
  settings?: unknown;
  /** The creator's nickname; checked when the creator joins, as every nickname is. */
  nickname?: unknown;
}
