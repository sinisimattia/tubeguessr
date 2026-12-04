import { PlaylistImport } from '@tubeguessr/core/playlists/entities';
import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import type { PlaylistImportJSON } from '@tubeguessr/core/playlists/types';
import type { IPlaylistImportSource } from '../IPlaylistImportSource';

/**
 * A fake {@link IPlaylistImportSource} that serves a fixed set of imports from memory.
 *
 * For tests only: it is excluded from the production build.
 */
export class InMemoryPlaylistImportSource implements IPlaylistImportSource {
  private readonly importsById = new Map<string, PlaylistImportJSON>();

  /** @param imports - the imports this source knows; any other id is not found */
  public constructor(imports: readonly PlaylistImportJSON[]) {
    for (const playlistImport of imports) {
      this.importsById.set(playlistImport.id, playlistImport);
    }
  }

  /** {@inheritDoc IPlaylistImportSource.read} */
  public async read(importId: string): Promise<PlaylistImport> {
    const playlistImportJson = this.importsById.get(importId);
    if (playlistImportJson === undefined) {
      throw new PlaylistImportNotFoundError(importId);
    }
    return PlaylistImport.fromJSON(playlistImportJson);
  }
}
