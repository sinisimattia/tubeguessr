/**
 * When players can see each other's guesses.
 */
export enum GuessVisibility {
  /** Everyone's guesses are revealed together, at the end of the round. */
  EndOfRound = 'end_of_round',
  /**
   * Before locking in, a player sees only who has locked in. After locking in, they
   * see everyone's picks as they arrive.
   */
  Live = 'live',
}
