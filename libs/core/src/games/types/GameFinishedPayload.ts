import type { RankedStanding } from './RankedStanding';

/** `game:finished`: the game is over. */
export interface GameFinishedPayload {
  /**
   * Every player present, highest score first, with their competition rank: equal scores
   * share a rank (1, 1, 3) and are listed by who joined first.
   */
  standings: RankedStanding[];
}
