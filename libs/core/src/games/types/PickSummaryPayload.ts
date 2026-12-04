import type { PickShare } from './PickShare';

/** `pick:summary`: how the round's lock-ins are spreading, capped so it never grows with the audience. */
export interface PickSummaryPayload {
  /** How many viewers have locked in. */
  lockedInCount: number;
  /** How many viewers are in the room. */
  viewerCount: number;
  /** The most-picked answers, most picked first. */
  picks: PickShare[];
}
