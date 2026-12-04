import type { IRandomSource } from '../contracts/IRandomSource';
import { NotEnoughVideosError } from '../errors/NotEnoughVideosError';

/**
 * Picks the videos a game will use, one per round, with no repeats.
 *
 * A partial Fisher-Yates shuffle over a copy of the input: each of the `roundCount`
 * steps swaps a randomly chosen remaining id into place, so only as many draws are
 * consumed as rounds are picked. The input is not modified.
 *
 * @param videoIds - the ids to pick from; assumed distinct
 * @param roundCount - how many to pick
 * @param random - the source of randomness
 * @returns `roundCount` distinct ids, in round order
 * @throws {NotEnoughVideosError} when `videoIds` has fewer than `roundCount` entries
 */
export function pickRoundVideoIds(
  videoIds: readonly string[],
  roundCount: number,
  random: IRandomSource,
): string[] {
  if (videoIds.length < roundCount) {
    throw new NotEnoughVideosError(videoIds.length, roundCount);
  }
  const pool = [...videoIds];
  for (let i = 0; i < roundCount; i++) {
    const j = i + Math.floor(random.next() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, roundCount);
}
