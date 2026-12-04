import type { PlaylistImport } from '../entities/PlaylistImport';
import type { ImportPlaylistInput } from '../types/ImportPlaylistInput';
import type { PlaylistImportId } from '../types/PlaylistImportId';

/**
 * Imports YouTube playlists and serves the cached snapshots.
 *
 * Imports hold only public YouTube metadata, so both methods are open to guests; that
 * is a decision about the routes, not a rule this contract enforces.
 */
export interface IPlaylistImportService {
  /**
   * Fetches a playlist, keeps only its playable videos and stores the snapshot.
   *
   * @param input - the playlist to import
   * @returns the stored import, expiring 30 days after it was created
   * @throws {InvalidPlaylistLinkError} when `playlistLink` is not a playlist link or ID
   * @throws {PlaylistHasNoPlayableVideosError} when no video of the playlist is playable
   */
  importPlaylist(input: ImportPlaylistInput): Promise<PlaylistImport>;

  /**
   * Reads an import back.
   *
   * @param id - the import's identifier
   * @returns the import
   * @throws {PlaylistImportNotFoundError} when the import is missing or has expired
   */
  getImport(id: PlaylistImportId): Promise<PlaylistImport>;
}
