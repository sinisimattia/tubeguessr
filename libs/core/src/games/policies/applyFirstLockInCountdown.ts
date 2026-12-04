/**
 * What remains of a round once the first lock-in starts the countdown: the countdown,
 * or less if less already remained.
 *
 * @param remainingMs - milliseconds left on the round timer
 * @param countdownMs - the countdown length in milliseconds
 * @returns the new time remaining, in milliseconds
 */
export function applyFirstLockInCountdown(remainingMs: number, countdownMs: number): number {
  return Math.min(remainingMs, countdownMs);
}
