import type { ComputedRef, Ref } from 'vue';

/** A countdown to a deadline. */
export interface UseCountdown {
  /** Whole seconds left, rounded up and never below 0; `null` while there is no deadline. */
  readonly secondsLeft: ComputedRef<number | null>;
}

/** How often the clock is read while a deadline is set; finer than a second so 0 is not late. */
const TICK_MILLISECONDS = 250;

/**
 * Counts down to a deadline given in milliseconds since the Unix epoch.
 *
 * **The deadline is the game server's, read against this device's clock.** The protocol
 * sends `roundEndsAt` by server time and leaves skew to the client; this display does not
 * correct for it, because the server alone decides when a round ends and a guess is
 * refused by its clock, not by this number.
 *
 * The clock ticks only while there is a deadline, and stops when the caller's scope ends.
 *
 * @param deadline - the deadline in epoch milliseconds; 0 for none
 * @returns the seconds left
 */
export function useCountdown(deadline: Readonly<Ref<number>>): UseCountdown {
  const now = ref(Date.now());
  let ticker: ReturnType<typeof setInterval> | null = null;

  function stopTicking(): void {
    if (ticker !== null) clearInterval(ticker);
    ticker = null;
  }

  watch(deadline, (endsAt) => {
    now.value = Date.now();
    if (endsAt > 0 && ticker === null) {
      ticker = setInterval(() => {
        now.value = Date.now();
      }, TICK_MILLISECONDS);
    } else if (endsAt === 0) {
      stopTicking();
    }
  }, { immediate: true });

  onScopeDispose(stopTicking);

  const secondsLeft = computed<number | null>(() => {
    if (deadline.value === 0) return null;
    return Math.max(0, Math.ceil((deadline.value - now.value) / 1000));
  });

  return { secondsLeft };
}
