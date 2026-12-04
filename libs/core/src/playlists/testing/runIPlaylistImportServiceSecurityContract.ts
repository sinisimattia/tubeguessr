import { PlaylistImportNotFoundError } from '../errors/PlaylistImportNotFoundError';
import type { IPlaylistImportServiceSecurityContractDeps } from './IPlaylistImportServiceSecurityContractDeps';

/**
 * The server-only tier (DEC-1): assertions only the implementation that owns the
 * store can honestly satisfy, because they need its clock moved.
 *
 * @param deps - the host runner's primitives and the world factory
 */
export function runIPlaylistImportServiceSecurityContract(
  deps: IPlaylistImportServiceSecurityContractDeps,
): void {
  const { describe, it, expect, makeContext } = deps;

  describe('IPlaylistImportService (server-only)', () => {
    it('reads an import as not found once it has expired', async () => {
      const { service, playlistLink, expireAll } = await makeContext();
      const imported = await service.importPlaylist({ playlistLink });
      expect.equal(
        (await service.getImport(imported.id)).id,
        imported.id,
        'the import must be readable before it expires, or the next assertion proves nothing',
      );

      await expireAll();

      await expect.rejects(
        () => service.getImport(imported.id),
        PlaylistImportNotFoundError,
        'an import past its expiresAt must read as not found',
      );
    });
  });
}
