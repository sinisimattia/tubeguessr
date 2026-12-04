import { describe, expect, it } from 'vitest';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { buildRevealRows } from '../buildRevealRows';

const HIT = {
  basePoints: 5000, speedBonus: 100, total: 5100, channelCorrect: true, videoCorrect: true,
};
const MISS = { basePoints: 0, speedBonus: 0, total: 0, channelCorrect: false, videoCorrect: false };

describe('buildRevealRows', () => {
  it('lists each scored player, best round first, with what they picked', () => {
    const answer = makePlaylistVideoJSON({ videoId: 'sky', title: 'Sky', channelId: 'c-1', channelTitle: 'Science' });
    const rows = buildRevealRows({
      reveal: {
        answer,
        scores: { 's-1': MISS, 's-2': HIT },
        picks: { 's-1': null, 's-2': 'sky' },
        channelPicks: { 's-1': null, 's-2': 'c-1' },
      },
      players: [
        { sessionId: 's-1', nickname: 'Ada', score: 0, hasLockedIn: false, connectedAt: 1, spectator: false },
        { sessionId: 's-2', nickname: 'Grace', score: 5100, hasLockedIn: true, connectedAt: 2, spectator: false },
      ],
      sessionId: 's-1',
      videos: [PlaylistVideo.fromJSON(answer)],
    });

    expect(rows).toEqual([
      { sessionId: 's-2', nickname: 'Grace', isSelf: false, pickLabel: 'Sky', score: HIT },
      { sessionId: 's-1', nickname: 'Ada', isSelf: true, pickLabel: null, score: MISS },
    ]);
  });

  it('leaves out a player who has since left the room', () => {
    const answer = makePlaylistVideoJSON({ videoId: 'sky' });
    const rows = buildRevealRows({
      reveal: { answer, scores: { gone: HIT }, picks: { gone: 'sky' }, channelPicks: { gone: 'c' } },
      players: [],
      sessionId: 's-1',
      videos: [],
    });

    expect(rows).toEqual([]);
  });
});
