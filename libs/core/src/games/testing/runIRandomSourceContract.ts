import type { ConformanceRunner } from '../../shared/testing/ConformanceRunner';
import type { IRandomSource } from '../contracts/IRandomSource';

const DRAWS = 1_000;

/**
 * Holds an `IRandomSource` implementation to its contract.
 *
 * Draws 1,000 values and asserts each lies in `[0, 1)` and that they are not all the
 * same, which catches a source stuck on one value.
 *
 * @param factory - makes a fresh source for each test
 * @param runner - the host test runner's grouping and assertion primitives
 */
export function runIRandomSourceContract(
  factory: () => IRandomSource,
  runner: ConformanceRunner,
): void {
  const { describe, it, expect } = runner;

  describe('IRandomSource', () => {
    it('returns floats in [0, 1)', () => {
      const source = factory();
      for (let i = 0; i < DRAWS; i++) {
        const value = source.next();
        expect.ok(value >= 0 && value < 1, `draw ${i} was ${value}, outside [0, 1)`);
      }
    });

    it('does not return the same value every time', () => {
      const source = factory();
      const seen = new Set<number>();
      for (let i = 0; i < DRAWS; i++) seen.add(source.next());
      expect.ok(seen.size > 1, `${DRAWS} draws all returned the same value`);
    });
  });
}
