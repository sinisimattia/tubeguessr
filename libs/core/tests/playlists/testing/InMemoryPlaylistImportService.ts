import type { IPlaylistImportService } from '@tubeguessr/core/playlists/contracts';
import { PlaylistImport } from '@tubeguessr/core/playlists/entities';
import {
  InvalidPlaylistLinkError,
  PlaylistImportNotFoundError,
} from '@tubeguessr/core/playlists/errors';
import { parsePlaylistLink } from '@tubeguessr/core/playlists/policies';
import type {
  ImportPlaylistInput,
  PlaylistImportId,
  PlaylistImportJSON,
} from '@tubeguessr/core/playlists/types';

/** A reference implementation: the fixture stands in for YouTube. */
export class InMemoryPlaylistImportService implements IPlaylistImportService {
  private readonly stored = new Map<string, PlaylistImportJSON>();
  private next = 1;
  /** The moment `now()` reports; tests move it. */
  public clock = new Date('2026-01-01T00:00:00.000Z');

  public constructor(
    private readonly knownPlaylistId: string,
    private readonly template: PlaylistImportJSON,
    private readonly broken: 'none' | 'ignores-expiry' | 'ignores-link' = 'none',
  ) {}

  public async importPlaylist(input: ImportPlaylistInput): Promise<PlaylistImport> {
    if (this.broken !== 'ignores-link') {
      const sourceId = parsePlaylistLink(input.playlistLink);
      if (sourceId !== this.knownPlaylistId) throw new InvalidPlaylistLinkError(input.playlistLink);
    }
    const createdAt = this.clock;
    const json: PlaylistImportJSON = {
      ...this.template,
      id: `imp-${this.next++}` as PlaylistImportId,
      createdAt: createdAt.toISOString(),
      expiresAt: new Date(createdAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
    this.stored.set(json.id, json);
    return PlaylistImport.fromJSON(json);
  }

  public async getImport(id: PlaylistImportId): Promise<PlaylistImport> {
    const json = this.stored.get(id);
    if (!json) throw new PlaylistImportNotFoundError(id);
    if (this.broken !== 'ignores-expiry' && new Date(json.expiresAt) <= this.clock) {
      throw new PlaylistImportNotFoundError(id);
    }
    return PlaylistImport.fromJSON(json);
  }

  /** Moves the clock past every import's expiry. */
  public expireAll(): void {
    this.clock = new Date(this.clock.getTime() + 31 * 24 * 60 * 60 * 1000);
  }
}
