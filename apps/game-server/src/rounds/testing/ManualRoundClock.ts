import type { IRoundClock } from '../IRoundClock';
import type { IRoundTimer } from '../IRoundTimer';

interface ScheduledCallback {
  dueAt: number;
  callback: () => void;
  cleared: boolean;
}

/**
 * A fake {@link IRoundClock} whose time moves only when a test says so.
 *
 * For tests only: it is excluded from the production build.
 */
export class ManualRoundClock implements IRoundClock {
  private currentTime: number;
  private readonly scheduled: ScheduledCallback[] = [];

  /** @param startTime - the time the clock reads before anything advances it, in milliseconds */
  public constructor(startTime = 1_000_000) {
    this.currentTime = startTime;
  }

  /** {@inheritDoc IRoundClock.now} */
  public now(): number {
    return this.currentTime;
  }

  /** {@inheritDoc IRoundClock.setTimeout} */
  public setTimeout(callback: () => void, delayMs: number): IRoundTimer {
    const entry: ScheduledCallback = {
      dueAt: this.currentTime + delayMs,
      callback,
      cleared: false,
    };
    this.scheduled.push(entry);
    return {
      clear: () => {
        entry.cleared = true;
      },
    };
  }

  /** How many callbacks are scheduled and not yet fired or cleared. */
  public get pendingCount(): number {
    return this.scheduled.filter((entry) => !entry.cleared).length;
  }

  /**
   * Moves time forward, firing every callback that falls due on the way, in order.
   *
   * @param milliseconds - how far to move
   */
  public advance(milliseconds: number): void {
    const target = this.currentTime + milliseconds;
    for (;;) {
      const due = this.scheduled
        .filter((entry) => !entry.cleared && entry.dueAt <= target)
        .sort((first, second) => first.dueAt - second.dueAt)[0];
      if (due === undefined) {
        break;
      }
      this.currentTime = due.dueAt;
      due.cleared = true;
      due.callback();
    }
    this.currentTime = target;
  }

  /**
   * Moves time forward without firing anything, as a real clock does between two ticks.
   *
   * @param milliseconds - how far to move
   */
  public advanceWithoutFiring(milliseconds: number): void {
    this.currentTime += milliseconds;
  }
}
