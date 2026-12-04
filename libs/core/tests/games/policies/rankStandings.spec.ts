import { rankStandings } from '@tubeguessr/core/games/policies';

const at = (seconds: number): Date => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));

describe('rankStandings', () => {
  it('orders by score descending', () => {
    const ranked = rankStandings([
      { sessionId: 'a', nickname: 'A', score: 10, joinedAt: at(1) },
      { sessionId: 'b', nickname: 'B', score: 30, joinedAt: at(2) },
    ]);
    expect(ranked.map((row) => row.sessionId)).toEqual(['b', 'a']);
    expect(ranked.map((row) => row.rank)).toEqual([1, 2]);
  });

  it('uses competition ranking (1, 1, 3) and orders ties by join time', () => {
    const ranked = rankStandings([
      { sessionId: 'late', nickname: 'L', score: 50, joinedAt: at(9) },
      { sessionId: 'low', nickname: 'W', score: 10, joinedAt: at(1) },
      { sessionId: 'early', nickname: 'E', score: 50, joinedAt: at(2) },
    ]);
    expect(ranked).toEqual([
      { sessionId: 'early', nickname: 'E', score: 50, rank: 1 },
      { sessionId: 'late', nickname: 'L', score: 50, rank: 1 },
      { sessionId: 'low', nickname: 'W', score: 10, rank: 3 },
    ]);
  });

  it('returns an empty list for no entries and does not mutate its input', () => {
    expect(rankStandings([])).toEqual([]);
    const entries = [
      { sessionId: 'a', nickname: 'A', score: 1, joinedAt: at(1) },
      { sessionId: 'b', nickname: 'B', score: 2, joinedAt: at(2) },
    ];
    rankStandings(entries);
    expect(entries.map((entry) => entry.sessionId)).toEqual(['a', 'b']);
  });
});
