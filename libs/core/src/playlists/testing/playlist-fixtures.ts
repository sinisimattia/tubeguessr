import type { PlaylistImportId } from '../types/PlaylistImportId';
import type { PlaylistImportJSON } from '../types/PlaylistImportJSON';
import type { PlaylistVideoJSON } from '../types/PlaylistVideoJSON';

/**
 * Build a valid {@link PlaylistVideoJSON} wire object, overriding any fields.
 *
 * @param overrides - fields to replace on the default
 * @returns a complete wire object
 */
export function makePlaylistVideoJSON(
  overrides: Partial<PlaylistVideoJSON> = {},
): PlaylistVideoJSON {
  return {
    videoId: 'video-1',
    title: 'A video',
    channelId: 'channel-1',
    channelTitle: 'A channel',
    thumbnailUrl: 'https://i.ytimg.com/vi/video-1/maxresdefault.jpg',
    madeForKids: false,
    ...overrides,
  };
}

/**
 * Build a valid {@link PlaylistImportJSON} wire object, overriding any fields.
 *
 * The default holds two videos from two channels, expiring thirty days after it was
 * created.
 *
 * @param overrides - fields to replace on the default
 * @returns a complete wire object
 */
export function makePlaylistImportJSON(
  overrides: Partial<PlaylistImportJSON> = {},
): PlaylistImportJSON {
  return {
    id: 'import-1' as PlaylistImportId,
    sourcePlaylistId: 'PLfixture12345',
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2026-01-31T00:00:00.000Z',
    videos: [
      makePlaylistVideoJSON({ videoId: 'video-1', channelId: 'channel-1' }),
      makePlaylistVideoJSON({ videoId: 'video-2', channelId: 'channel-2' }),
    ],
    ...overrides,
  };
}
