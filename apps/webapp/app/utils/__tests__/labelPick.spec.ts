import { describe, expect, it } from 'vitest';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { labelPick } from '../labelPick';

const VIDEOS = [
  PlaylistVideo.fromJSON(makePlaylistVideoJSON({
    videoId: 'sky', title: 'Why is the sky blue?', channelId: 'c-1', channelTitle: 'Science Corner',
  })),
];

describe('labelPick', () => {
  it('names a picked video by its title', () => {
    expect(labelPick(VIDEOS, { videoId: 'sky', channelId: 'c-1' })).toBe('Why is the sky blue?');
  });

  it('names a channel-only pick by the channel', () => {
    expect(labelPick(VIDEOS, { videoId: null, channelId: 'c-1' })).toBe('Science Corner');
  });

  it('has no name for a pick it cannot find, or for no pick', () => {
    expect(labelPick(VIDEOS, { videoId: 'gone', channelId: 'c-9' })).toBeNull();
    expect(labelPick(VIDEOS, null)).toBeNull();
  });
});
