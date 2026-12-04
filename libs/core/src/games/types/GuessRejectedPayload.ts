import type { GuessRejectionReason } from '../enums/GuessRejectionReason';

/** `guess:rejected`: the guess was refused and the player has not locked in. */
export interface GuessRejectedPayload {
  /** Why. */
  reason: GuessRejectionReason;
}
