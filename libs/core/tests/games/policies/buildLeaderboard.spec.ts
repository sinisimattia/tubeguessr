import type { RankedStanding } from '@tubeguessr/core/games/types';
import { buildLeaderboard } from '@tubeguessr/core/games/policies';

function rows(count: number): RankedStanding[] {
  return Array.from({ length: count }, (_, index) => ({
    sessionId: `s${index + 1}`,
    nickname: `N${index + 1}`,
    score: 1000 - index,
    rank: index + 1,
  }));
}

describe('buildLeaderboard', () => {
  it('keeps the first 10 rows and reports the total', () => {
    const board = buildLeaderboard(rows(25), null);
    expect(board.top).toHaveLength(10);
    expect(board.top[0].sessionId).toBe('s1');
    expect(board.total).toBe(25);
    expect(board.own).toBeNull();
  });

  it('honours a custom size', () => {
    expect(buildLeaderboard(rows(25), null, 3).top).toHaveLength(3);
  });

  it('gives the caller their own row when outside the top', () => {
    const board = buildLeaderboard(rows(25), 's20');
    expect(board.own).toEqual({ sessionId: 's20', nickname: 'N20', score: 981, rank: 20 });
  });

  it('gives the caller their own row even inside the top', () => {
    expect(buildLeaderboard(rows(25), 's2').own?.rank).toBe(2);
  });

  it('has no own row for an unknown session, and handles fewer rows than the size', () => {
    const board = buildLeaderboard(rows(2), 'missing');
    expect(board.own).toBeNull();
    expect(board.top).toHaveLength(2);
    expect(board.total).toBe(2);
  });
});
