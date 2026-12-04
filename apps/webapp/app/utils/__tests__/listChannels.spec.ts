import { describe, expect, it } from 'vitest';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { listChannels } from '../listChannels';

describe('listChannels', () => {
  it('lists each channel once, by name', () => {
    const videos = [
      makePlaylistVideoJSON({ videoId: 'a', channelId: 'c-2', channelTitle: 'Ocean Facts' }),
      makePlaylistVideoJSON({ videoId: 'b', channelId: 'c-1', channelTitle: 'Kitchen Weekly' }),
      makePlaylistVideoJSON({ videoId: 'c', channelId: 'c-2', channelTitle: 'Ocean Facts' }),
    ].map((json) => PlaylistVideo.fromJSON(json));

    expect(listChannels(videos)).toEqual([
      { channelId: 'c-1', channelTitle: 'Kitchen Weekly' },
      { channelId: 'c-2', channelTitle: 'Ocean Facts' },
    ]);
  });
});
