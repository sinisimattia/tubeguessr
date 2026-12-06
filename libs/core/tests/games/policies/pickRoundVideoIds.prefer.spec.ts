import { pickRoundVideoIds } from '@tubeguessr/core/games/policies';
import type { IRandomSource } from '@tubeguessr/core/games/contracts';

function scripted(values: readonly number[]): IRandomSource {
  let i = 0;
  return { next: () => values[i++ % values.length] };
}

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('pickRoundVideoIds with videos already played', () => {
  it('picks only unplayed videos when there are enough of them', () => {
    const played = new Set(['a', 'b', 'c']);
    for (const draws of [[0], [0.5], [0.99], [0.3, 0.8, 0.1]]) {
      const picked = pickRoundVideoIds(IDS, 3, scripted(draws), played);
      expect([...picked].sort()).toEqual(['d', 'e', 'f']);
    }
  });

  it('plays the unplayed videos first and fills the rest from the played ones', () => {
    const picked = pickRoundVideoIds(IDS, 5, scripted([0.4, 0.7, 0.2]), new Set(['a', 'b', 'c', 'd']));
    expect(picked).toHaveLength(5);
    expect(new Set(picked).size).toBe(5);
    expect([...picked.slice(0, 2)].sort()).toEqual(['e', 'f']);
    for (const id of picked.slice(2)) expect(['a', 'b', 'c', 'd']).toContain(id);
  });

  it('picks as before when every video has been played', () => {
    const draws = [0, 0.99, 0];
    expect(pickRoundVideoIds(IDS, 3, scripted(draws), new Set(IDS))).toEqual(
      pickRoundVideoIds(IDS, 3, scripted(draws)),
    );
  });

  it('ignores played ids that are not in the playlist', () => {
    const picked = pickRoundVideoIds(['x', 'y'], 2, scripted([0.5]), new Set(['zzz']));
    expect([...picked].sort()).toEqual(['x', 'y']);
  });
});
