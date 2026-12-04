/**
 * A source of randomness, injected so rules that need chance stay deterministic under
 * test.
 */
export interface IRandomSource {
  /**
   * Draws the next value.
   *
   * @returns a float in the half-open range `[0, 1)`: never negative, never 1
   */
  next(): number;
}
