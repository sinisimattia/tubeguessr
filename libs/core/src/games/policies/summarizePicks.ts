import type { PickSummaryPayload } from '../types/PickSummaryPayload';
import type { RoundGuess } from '../types/RoundGuess';

/**
 * Summarizes a round's locked-in guesses as its most popular picks.
 *
 * Guesses are grouped by video, or by channel when the guess has no video. Groups are
 * ordered by count, highest first; ties keep the order in which each group first locked in.
 *
 * @param guesses - the locked-in guesses, in lock-in order
 * @param viewerCount - how many viewers are in the room
 * @param limit - how many picks to keep; 5 by default
 * @returns the counts and the top `limit` picks
 */
export function summarizePicks(
  guesses: RoundGuess[],
  viewerCount: number,
  limit = 5,
): PickSummaryPayload {
  const groups = new Map<string, { videoId: string | null; channelId: string; count: number }>();
  for (const guess of guesses) {
    const key = guess.videoId === null ? `channel:${guess.channelId}` : `video:${guess.videoId}`;
    const group = groups.get(key);
    if (group) {
      group.count += 1;
    } else {
      groups.set(key, { videoId: guess.videoId, channelId: guess.channelId, count: 1 });
    }
  }
  // Array.prototype.sort is stable, so equal counts keep their first-lock-in order.
  const picks = [...groups.values()]
    .sort((left, right) => right.count - left.count)
    .slice(0, limit);
  return { lockedInCount: guesses.length, viewerCount, picks };
}
