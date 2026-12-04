/** A scheduled call from an {@link IRoundClock}, which can be cancelled. */
export interface IRoundTimer {
  /** Cancels the call; does nothing if it already happened. */
  clear(): void;
}
