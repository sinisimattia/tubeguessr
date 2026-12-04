import { describe, expect, it } from 'vitest';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { buildPickShareRows } from '../buildPickShareRows';

const VIDEOS = [
  PlaylistVideo.fromJSON(makePlaylistVideoJSON({
    videoId: 'sky', title: 'Why is the sky blue?', channelId: 'c-1', channelTitle: 'Science',
  })),
  PlaylistVideo.fromJSON(makePlaylistVideoJSON({
    videoId: 'sea', title: 'Why is the sea salty?', channelId: 'c-2', channelTitle: 'Ocean',
  })),
];

describe('buildPickShareRows', () => {
  it('names each picked video and gives its share of the lock-ins, in the order sent', () => {
    const rows = buildPickShareRows({
      lockedInCount: 4,
      viewerCount: 10,
      picks: [
        { videoId: 'sea', channelId: 'c-2', count: 3 },
        { videoId: 'sky', channelId: 'c-1', count: 1 },
      ],
    }, VIDEOS);

    expect(rows).toEqual([
      { key: 'sea', label: 'Why is the sea salty?', count: 3, percentage: 75 },
      { key: 'sky', label: 'Why is the sky blue?', count: 1, percentage: 25 },
    ]);
  });

  it('names a channel pick by its channel, keyed apart from the videos', () => {
    const [row] = buildPickShareRows({
      lockedInCount: 3,
      viewerCount: 3,
      picks: [{ videoId: null, channelId: 'c-1', count: 1 }],
    }, VIDEOS);

    expect(row).toEqual({ key: 'channel:c-1', label: 'Science', count: 1, percentage: 33 });
  });

  it('leaves a pick it cannot name unnamed', () => {
    const [row] = buildPickShareRows({
      lockedInCount: 1,
      viewerCount: 1,
      picks: [{ videoId: 'gone', channelId: 'c-9', count: 1 }],
    }, VIDEOS);

    expect(row?.label).toBeNull();
  });

  it('gives no share when nobody has locked in', () => {
    const [row] = buildPickShareRows({
      lockedInCount: 0,
      viewerCount: 1,
      picks: [{ videoId: 'sky', channelId: 'c-1', count: 0 }],
    }, VIDEOS);

    expect(row?.percentage).toBe(0);
  });
});
