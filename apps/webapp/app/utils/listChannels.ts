import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { ChannelOption } from '~/types';

/**
 * The distinct channels a playlist's videos come from, by name.
 *
 * @param videos - the playlist's videos
 * @returns each channel once, sorted by name
 */
export function listChannels(videos: readonly PlaylistVideo[]): ChannelOption[] {
  const byId = new Map<string, ChannelOption>();
  for (const video of videos) {
    if (!byId.has(video.channelId)) {
      byId.set(video.channelId, { channelId: video.channelId, channelTitle: video.channelTitle });
    }
  }
  return [...byId.values()]
    .sort((first, second) => first.channelTitle.localeCompare(second.channelTitle));
}
