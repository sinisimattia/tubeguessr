import type { PlaylistImport } from '@tubeguessr/core/playlists/entities';

/**
 * Where the game server reads a playlist import from (ADR-0008: a port, not a vendor).
 *
 * The backend owns imports, Postgres and YouTube; the game server only reads. The HTTP
 * adapter is the real one and an in-memory adapter stands in for it in tests.
 */
export interface IPlaylistImportSource {
  /**
   * Reads one import.
   *
   * @param importId - the identifier a host got when the import was made
   * @returns the import
   * @throws {PlaylistImportNotFoundError} when the import is unknown, expired or malformed
   * @throws {PlaylistImportSourceUnavailableError} when the source cannot be reached or
   * answers something unexpected
   */
  read(importId: string): Promise<PlaylistImport>;
}
