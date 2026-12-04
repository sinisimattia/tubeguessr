import type { PlaylistImportId, PlaylistImportJSON } from '@tubeguessr/core/playlists/types';
import type { ApiClient } from '~/types';

/**
 * The playlist-import endpoints. Both are public: a host pastes a link before any account
 * exists, and an import holds only public YouTube metadata.
 */

/**
 * Imports a playlist: the backend fetches it from YouTube, keeps its playable videos and
 * stores the snapshot.
 *
 * Throttled per client address, so it can answer `429`.
 *
 * @param client - the transport to issue through
 * @param playlistLink - a YouTube playlist link or a bare playlist ID, as pasted
 * @returns the stored import, as it crosses the wire
 */
export async function postPlaylistImport(
  client: ApiClient,
  playlistLink: string,
): Promise<PlaylistImportJSON> {
  return client<PlaylistImportJSON>({
    method: 'POST',
    path: '/playlist-imports',
    body: { playlistLink },
  });
}

/**
 * Reads an import back.
 *
 * @param client - the transport to issue through
 * @param importId - the import's identifier
 * @returns the import, as it crosses the wire
 */
export async function getPlaylistImport(
  client: ApiClient,
  importId: PlaylistImportId,
): Promise<PlaylistImportJSON> {
  return client<PlaylistImportJSON>({
    method: 'GET',
    path: `/playlist-imports/${importId}`,
  });
}
