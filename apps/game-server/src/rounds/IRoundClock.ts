import type { IRoundTimer } from './IRoundTimer';

/**
 * The time a round runs on: what time it is, and a way to be called back later.
 *
 * The room backs it with its own Colyseus clock, which it clears when it is disposed, so
 * nothing a round schedules outlives the room. Tests back it with a clock they move by hand.
 */
export interface IRoundClock {
  /**
   * Reads the server's time.
   *
   * @returns milliseconds since the Unix epoch (UTC)
   */
  now(): number;

  /**
   * Calls `callback` once, `delayMs` from now, unless the timer is cleared first.
   *
   * @param callback - what to call
   * @param delayMs - how long to wait, in milliseconds
   * @returns a handle that cancels the call
   */
  setTimeout(callback: () => void, delayMs: number): IRoundTimer;
}
