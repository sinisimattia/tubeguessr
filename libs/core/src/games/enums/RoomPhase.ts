/**
 * Where a room is in its life.
 *
 * A room moves `Lobby` then `Round` then `Reveal`, back to `Round` for each remaining
 * round, and from the last `Reveal` to `Finished`. From `Finished` the host may send the
 * room back to `Lobby` to play again.
 */
export enum RoomPhase {
  /** Players are joining and the host is choosing settings. No round has started. */
  Lobby = 'lobby',
  /** A thumbnail is showing, the timer is running and guesses are being accepted. */
  Round = 'round',
  /** The answer and points are showing. No guesses are accepted. */
  Reveal = 'reveal',
  /** The last reveal is done and the final scoreboard is showing. */
  Finished = 'finished',
}
