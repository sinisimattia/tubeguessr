import MiniSearch from 'minisearch';
import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { SEARCH_RESULT_LIMIT } from './searchResultLimit';

/**
 * Builds a search over a playlist's videos, by title and by channel name.
 *
 * Everything runs in the browser over the import's own videos: there is no live YouTube
 * search during play (RFC-0001 §3, §5.3). A result is the video entity itself; what a
 * screen shows of it (title and channel, never a thumbnail) is the screen's business.
 *
 * Words match as they are typed (prefix) and survive a small typo (fuzzy), and every word
 * typed must match somewhere, in the title or the channel name.
 *
 * @param videos - the playlist's videos
 * @returns a function from a query to at most {@link SEARCH_RESULT_LIMIT} videos, best first;
 * an empty query finds nothing
 */
export function createVideoSearch(
  videos: readonly PlaylistVideo[],
): (query: string) => PlaylistVideo[] {
  const byId = new Map(videos.map((video) => [video.videoId, video]));
  const index = new MiniSearch<PlaylistVideo>({
    idField: 'videoId',
    fields: ['title', 'channelTitle'],
    searchOptions: { prefix: true, fuzzy: 0.2, combineWith: 'AND' },
  });
  index.addAll([...byId.values()]);

  return (query) => {
    if (query.trim() === '') return [];
    return index.search(query)
      .slice(0, SEARCH_RESULT_LIMIT)
      .map((result) => byId.get(result.id as string))
      .filter((video): video is PlaylistVideo => video !== undefined);
  };
}
