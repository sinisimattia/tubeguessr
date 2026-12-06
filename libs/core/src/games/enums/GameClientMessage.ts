/**
 * The messages a client may send to a room.
 *
 * The values are part of the room protocol both ends of a game speak, and this enum is the
 * one place they are written down.
 */
export enum GameClientMessage {
  /** The host asks to leave the lobby and begin the first round. */
  Start = 'start',
  /**
   * The player's copy of a round's thumbnail has loaded: `{ roundIndex: number }`, naming
   * the round, so a late ack for an earlier round is not counted.
   */
  ThumbnailLoaded = 'thumbnail:loaded',
  /** The player locks in a guess: `{ videoId: string | null, channelId: string }`. */
  Guess = 'guess',
  /** The host asks to move on from a reveal: the next round, or the final standings. */
  Next = 'next',
  /** The streamer-room host ends the running round without scoring it. */
  Skip = 'skip',
  /** The streamer-room host removes a viewer: `{ sessionId: string }` (a `KickPayload`). */
  Kick = 'kick',
  /**
   * The host asks, once the game is over, to play again in the same room: back to the lobby
   * with the same playlist and settings, scores reset.
   */
  PlayAgain = 'play-again',
}
