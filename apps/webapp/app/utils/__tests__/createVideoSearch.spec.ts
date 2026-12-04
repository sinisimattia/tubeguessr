import { describe, expect, it } from 'vitest';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { createVideoSearch } from '../createVideoSearch';
import { SEARCH_RESULT_LIMIT } from '../searchResultLimit';

function video(videoId: string, title: string, channelTitle: string): PlaylistVideo {
  return PlaylistVideo.fromJSON(makePlaylistVideoJSON({ videoId, title, channelTitle, channelId: `c-${channelTitle}` }));
}

const VIDEOS = [
  video('sky', 'Why is the sky blue?', 'Science Corner'),
  video('sea', 'Why is the sea salty?', 'Ocean Facts'),
  video('cake', 'Lemon cake in ten minutes', 'Kitchen Weekly'),
];

describe('createVideoSearch', () => {
  it('finds a video by words of its title', () => {
    const search = createVideoSearch(VIDEOS);

    expect(search('sky blue').map((found) => found.videoId)).toEqual(['sky']);
  });

  it('finds a video by its channel name', () => {
    const search = createVideoSearch(VIDEOS);

    expect(search('kitchen').map((found) => found.videoId)).toEqual(['cake']);
  });

  it('matches the start of a word as it is typed', () => {
    const search = createVideoSearch(VIDEOS);

    expect(search('lem').map((found) => found.videoId)).toEqual(['cake']);
  });

  it('finds nothing for an empty query', () => {
    expect(createVideoSearch(VIDEOS)('   ')).toEqual([]);
  });

  it('returns the video entities themselves', () => {
    expect(createVideoSearch(VIDEOS)('sea')[0]).toBe(VIDEOS[1]);
  });

  it('returns at most ten results', () => {
    const many = Array.from({ length: 25 }, (_, index) => video(`v${index}`, `Episode ${index}`, 'Show'));

    const found = createVideoSearch(many)('episode');

    expect(SEARCH_RESULT_LIMIT).toBe(10);
    expect(found).toHaveLength(10);
  });
});
