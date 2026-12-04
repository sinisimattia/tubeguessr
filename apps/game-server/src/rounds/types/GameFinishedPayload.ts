import type { Standing } from './Standing';

/** `game:finished`: the game is over. */
export interface GameFinishedPayload {
  /** Every player present, highest score first; ties go to whoever joined first. */
  standings: Standing[];
}
