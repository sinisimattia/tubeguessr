import { NotEnoughVideosError } from '@tubeguessr/core/games/errors';
import { pickRoundVideoIds } from '@tubeguessr/core/games/policies';
import type { IRandomSource } from '@tubeguessr/core/games/contracts';

/** Replays a fixed script of draws, cycling if it runs out. */
function scripted(values: readonly number[]): IRandomSource {
  let i = 0;
  return { next: () => values[i++ % values.length] };
}

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('pickRoundVideoIds', () => {
  it('returns roundCount distinct ids drawn from the input', () => {
    const picked = pickRoundVideoIds(IDS, 4, scripted([0.1, 0.9, 0.5, 0.3]));
    expect(picked).toHaveLength(4);
    expect(new Set(picked).size).toBe(4);
    for (const id of picked) expect(IDS).toContain(id);
  });

  it('is deterministic for a scripted source', () => {
    // i=0: j=floor(0*6)=0 -> a; i=1: j=1+floor(0.99*5)=5 -> f; i=2: j=2+floor(0*4)=2 -> c
    expect(pickRoundVideoIds(IDS, 3, scripted([0, 0.99, 0]))).toEqual(['a', 'f', 'c']);
  });

  it('can return every id when roundCount equals the pool size', () => {
    const picked = pickRoundVideoIds(['x', 'y', 'z'], 3, scripted([0.4, 0.7, 0.2]));
    expect([...picked].sort()).toEqual(['x', 'y', 'z']);
  });

  it('does not mutate its input', () => {
    const input = [...IDS];
    pickRoundVideoIds(input, 3, scripted([0.9, 0.1, 0.5]));
    expect(input).toEqual(IDS);
  });

  it('throws NotEnoughVideosError when there are too few ids', () => {
    expect(() => pickRoundVideoIds(['a', 'b', 'c'], 5, scripted([0]))).toThrow(
      NotEnoughVideosError,
    );
  });
});
