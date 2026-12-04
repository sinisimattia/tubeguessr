import type { RankedStanding } from '../types/RankedStanding';

/**
 * Ranks players by score, highest first.
 *
 * Ties share a rank and the next rank is skipped (competition ranking: 1, 1, 3); tied
 * players are ordered by when they joined, earliest first.
 *
 * @param entries - the players to rank; not modified
 * @returns one row per entry, best first
 */
export function rankStandings(
  entries: { sessionId: string; nickname: string; score: number; joinedAt: Date }[],
): RankedStanding[] {
  const sorted = [...entries].sort(
    (left, right) => right.score - left.score || left.joinedAt.getTime() - right.joinedAt.getTime(),
  );
  let rank = 0;
  return sorted.map((entry, index) => {
    if (index === 0 || entry.score !== sorted[index - 1].score) {
      rank = index + 1;
    }
    return { sessionId: entry.sessionId, nickname: entry.nickname, score: entry.score, rank };
  });
}
