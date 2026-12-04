import type { Leaderboard } from './Leaderboard';

/** `viewer:finished`: the last round is over, as one client sees it. */
export interface ViewerFinishedPayload {
  /** The final top list, with the receiver's own row. */
  leaderboard: Leaderboard;
}
