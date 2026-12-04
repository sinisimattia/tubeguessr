import type { IRandomSource } from '@tubeguessr/core/games/contracts';

/** The production {@link IRandomSource}: `Math.random`, which is enough to pick rounds. */
export class MathRandomSource implements IRandomSource {
  /** {@inheritDoc IRandomSource.next} */
  public next(): number {
    return Math.random();
  }
}
