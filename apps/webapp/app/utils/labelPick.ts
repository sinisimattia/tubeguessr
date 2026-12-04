import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { GuessPick } from '~/types';

/**
 * What a pick reads as: the picked video's title, or, for a channel-only pick, the
 * channel's name.
 *
 * The room sends ids only; the names come from the import's own videos, which every client
 * already holds for its search.
 *
 * @param videos - the playlist's videos
 * @param pick - the pick, or `null` for none
 * @returns the readable name, or `null` when there is no pick or it names nothing known
 */
export function labelPick(videos: readonly PlaylistVideo[], pick: GuessPick | null): string | null {
  if (pick === null) return null;
  if (pick.videoId !== null) {
    return videos.find((video) => video.videoId === pick.videoId)?.title ?? null;
  }
  return videos.find((video) => video.channelId === pick.channelId)?.channelTitle ?? null;
}
