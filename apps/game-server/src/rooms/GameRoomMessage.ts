/** The messages a client may send to a room. */
export enum GameRoomMessage {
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
}
