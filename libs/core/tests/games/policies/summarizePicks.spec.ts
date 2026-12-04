import { summarizePicks } from '@tubeguessr/core/games/policies';

const guess = (videoId: string | null, channelId: string): {
  videoId: string | null;
  channelId: string;
  lockedInAfterMs: number;
} => ({ videoId, channelId, lockedInAfterMs: 0 });

describe('summarizePicks', () => {
  it('reports the counts', () => {
    const summary = summarizePicks([guess('v1', 'c1'), guess('v2', 'c2')], 10);
    expect(summary.lockedInCount).toBe(2);
    expect(summary.viewerCount).toBe(10);
  });

  it('groups by video and orders by count descending', () => {
    const summary = summarizePicks(
      [guess('v1', 'c1'), guess('v2', 'c2'), guess('v2', 'c2'), guess('v2', 'c2')],
      4,
    );
    expect(summary.picks).toEqual([
      { videoId: 'v2', channelId: 'c2', count: 3 },
      { videoId: 'v1', channelId: 'c1', count: 1 },
    ]);
  });

  it('groups by channel when there is no video', () => {
    const summary = summarizePicks([guess(null, 'c1'), guess(null, 'c1'), guess(null, 'c2')], 3);
    expect(summary.picks).toEqual([
      { videoId: null, channelId: 'c1', count: 2 },
      { videoId: null, channelId: 'c2', count: 1 },
    ]);
  });

  it('breaks ties by first lock-in order', () => {
    const summary = summarizePicks([guess('b', 'c'), guess('a', 'c'), guess('a', 'c'), guess('b', 'c')], 4);
    expect(summary.picks.map((pick) => pick.videoId)).toEqual(['b', 'a']);
  });

  it('keeps the top 5 by default and honours a limit, without shortening lockedInCount', () => {
    const guesses = Array.from({ length: 8 }, (_, index) => guess(`v${index}`, 'c'));
    const summary = summarizePicks(guesses, 8);
    expect(summary.picks).toHaveLength(5);
    expect(summary.lockedInCount).toBe(8);
    expect(summarizePicks(guesses, 8, 2).picks).toHaveLength(2);
  });

  it('is empty for no guesses', () => {
    expect(summarizePicks([], 0)).toEqual({ lockedInCount: 0, viewerCount: 0, picks: [] });
  });
});
