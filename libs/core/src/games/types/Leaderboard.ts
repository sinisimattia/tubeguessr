import type { RankedStanding } from './RankedStanding';

/** A top list plus the caller's own row, so a viewer outside it still sees where they stand. */
export interface Leaderboard {
  /** The highest-ranked rows. */
  top: RankedStanding[];
  /** The caller's own row, even when it is inside `top`; `null` when the caller has none. */
  own: RankedStanding | null;
  /** How many players are ranked in all. */
  total: number;
}
