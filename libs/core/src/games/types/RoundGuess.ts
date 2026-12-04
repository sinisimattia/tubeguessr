/**
 * A locked-in guess for one round.
 *
 * A player who never locked in has no `RoundGuess` at all and scores zero.
 */
export interface RoundGuess {
  /** The video picked, or `null` in guess-the-channel mode. */
  videoId: string | null;
  /** The channel guessed, or the channel of the picked video. */
  channelId: string;
  /** Milliseconds from the start of the round's timer to the lock-in, measured by the authority running the round. */
  lockedInAfterMs: number;
}
