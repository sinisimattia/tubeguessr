import type { IRandomSource } from '../contracts/IRandomSource';
import { NotEnoughVideosError } from '../errors/NotEnoughVideosError';

/**
 * Picks the videos a game will use, one per round, with no repeats.
 *
 * A partial Fisher-Yates shuffle over a copy of the input: each of the `roundCount`
 * steps swaps a randomly chosen remaining id into place, so only as many draws are
 * consumed as rounds are picked. The input is not modified.
 *
 * Videos named in `played` (a previous game in the same room) are picked only once the
 * unplayed ones run out: the unplayed come first, in random order, then as many played ones
 * as are still needed, also at random. With nothing played the draws, and so the result,
 * are exactly those of a plain shuffle.
 *
 * @param videoIds - the ids to pick from; assumed distinct
 * @param roundCount - how many to pick
 * @param random - the source of randomness
 * @param played - ids to pick last; ids not in `videoIds` are ignored
 * @returns `roundCount` distinct ids, in round order
 * @throws {NotEnoughVideosError} when `videoIds` has fewer than `roundCount` entries
 */
export function pickRoundVideoIds(
  videoIds: readonly string[],
  roundCount: number,
  random: IRandomSource,
  played: ReadonlySet<string> = new Set(),
): string[] {
  if (videoIds.length < roundCount) {
    throw new NotEnoughVideosError(videoIds.length, roundCount);
  }
  const fresh = videoIds.filter((id) => !played.has(id));
  const stale = videoIds.filter((id) => played.has(id));
  const fromFresh = Math.min(fresh.length, roundCount);
  return [
    ...shuffleTake(fresh, fromFresh, random),
    ...shuffleTake(stale, roundCount - fromFresh, random),
  ];
}

/** The first `count` ids of a partial Fisher-Yates shuffle over a copy of `ids`. */
function shuffleTake(ids: readonly string[], count: number, random: IRandomSource): string[] {
  const pool = [...ids];
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random.next() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
