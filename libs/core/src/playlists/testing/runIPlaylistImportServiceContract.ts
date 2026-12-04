import { InvalidPlaylistLinkError } from '../errors/InvalidPlaylistLinkError';
import { PlaylistImportNotFoundError } from '../errors/PlaylistImportNotFoundError';
import type { PlaylistImportId } from '../types/PlaylistImportId';
import type { IPlaylistImportServiceContractDeps } from './IPlaylistImportServiceContractDeps';

/**
 * Holds an `IPlaylistImportService` to the assertions every implementation can
 * demonstrate through the contract's own methods (DEC-1). Expiry is not here: only
 * the store's owner can move the clock, so it lives in
 * {@link runIPlaylistImportServiceSecurityContract}.
 *
 * @param deps - the host runner's primitives and the world factory
 */
export function runIPlaylistImportServiceContract(deps: IPlaylistImportServiceContractDeps): void {
  const { describe, it, expect, makeContext } = deps;

  describe('IPlaylistImportService', () => {
    describe('importPlaylist', () => {
      it('returns the world\'s playable videos', async () => {
        const { service, playlistLink, expectedVideos } = await makeContext();
        const imported = await service.importPlaylist({ playlistLink });
        expect.equal(
          JSON.stringify(imported.videos.map((video) => video.toJSON())),
          JSON.stringify(expectedVideos),
          'the import must hold exactly the playable videos, in order, field for field',
        );
      });

      it('expires thirty days after it was created', async () => {
        const { service, playlistLink } = await makeContext();
        const imported = await service.importPlaylist({ playlistLink });
        expect.equal(
          imported.expiresAt.getTime() - imported.createdAt.getTime(),
          30 * 24 * 60 * 60 * 1000,
          'expiresAt must be createdAt plus 30 days',
        );
      });

      it('rejects a link that is not a playlist', async () => {
        const { service } = await makeContext();
        await expect.rejects(
          () => service.importPlaylist({ playlistLink: 'https://example.com/?list=nope' }),
          InvalidPlaylistLinkError,
          'a link off YouTube must be refused as an invalid link',
        );
      });
    });

    describe('getImport', () => {
      it('round-trips an import by id', async () => {
        const { service, playlistLink } = await makeContext();
        const imported = await service.importPlaylist({ playlistLink });
        const fetched = await service.getImport(imported.id);
        expect.equal(
          JSON.stringify(fetched.toJSON()),
          JSON.stringify(imported.toJSON()),
          'reading an import back must return what was imported',
        );
      });

      it('rejects an unknown id', async () => {
        const { service } = await makeContext();
        await expect.rejects(
          () => service.getImport('no-such-import' as PlaylistImportId),
          PlaylistImportNotFoundError,
          'an id that was never issued must read as not found',
        );
      });
    });
  });
}
