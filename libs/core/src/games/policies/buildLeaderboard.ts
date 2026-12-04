import type { Leaderboard } from '../types/Leaderboard';
import type { RankedStanding } from '../types/RankedStanding';

/**
 * Cuts a ranking down to a top list and the caller's own row.
 *
 * @param ranked - the full ranking, best first
 * @param sessionId - the caller's session, or `null` for a caller with no row (the host)
 * @param size - how many rows the top list keeps; 10 by default
 * @returns the top rows, the caller's row (even when inside the top) or `null`, and the total
 */
export function buildLeaderboard(
  ranked: RankedStanding[],
  sessionId: string | null,
  size = 10,
): Leaderboard {
  return {
    top: ranked.slice(0, size),
    own: sessionId === null ? null : (ranked.find((row) => row.sessionId === sessionId) ?? null),
    total: ranked.length,
  };
}
