import { describe, expect, it } from 'vitest';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { buildPlayerRows } from '../buildPlayerRows';

const VIDEOS = [
  PlaylistVideo.fromJSON(makePlaylistVideoJSON({ videoId: 'sky', title: 'Sky', channelId: 'c-1' })),
];

describe('buildPlayerRows', () => {
  it('marks the host and the viewer, and names the picks it was told', () => {
    const rows = buildPlayerRows({
      players: [
        { sessionId: 's-1', nickname: 'Ada', score: 0, hasLockedIn: true, connectedAt: 1, spectator: false },
        { sessionId: 's-2', nickname: 'Grace', score: 0, hasLockedIn: false, connectedAt: 2, spectator: false },
      ],
      hostSessionId: 's-2',
      sessionId: 's-1',
      lockedPicks: { 's-1': { videoId: 'sky', channelId: 'c-1' } },
      videos: VIDEOS,
    });

    expect(rows).toEqual([
      { sessionId: 's-1', nickname: 'Ada', isHost: false, isSelf: true, hasLockedIn: true, pickLabel: 'Sky' },
      { sessionId: 's-2', nickname: 'Grace', isHost: true, isSelf: false, hasLockedIn: false, pickLabel: null },
    ]);
  });
});
