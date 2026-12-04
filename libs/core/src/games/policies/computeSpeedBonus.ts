/** The most a speed bonus can be worth. */
const MAX_SPEED_BONUS = 500;

/**
 * Points for answering quickly: 500 for an instant lock-in, falling linearly to 0 at
 * the deadline.
 *
 * `roundDurationMs` is always the full round timer (`roundTimerSeconds` times 1000),
 * never a deadline shortened by the first-lock-in countdown, and `lockedInAfterMs` is
 * measured from the start of that timer. A player who locks in after the countdown
 * shortened the round still earns the bonus the full-length scale gives them.
 *
 * @param lockedInAfterMs - milliseconds from the start of the round timer to the lock-in
 * @param roundDurationMs - the full length of the round timer, in milliseconds
 * @returns an integer from 0 to 500; 0 when the duration is not positive
 */
export function computeSpeedBonus(lockedInAfterMs: number, roundDurationMs: number): number {
  if (roundDurationMs <= 0) return 0;
  const bonus = Math.round(MAX_SPEED_BONUS * (1 - lockedInAfterMs / roundDurationMs));
  return Math.min(MAX_SPEED_BONUS, Math.max(0, bonus));
}
