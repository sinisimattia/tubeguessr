import { PlaylistImport } from '@tubeguessr/core/playlists/entities';
import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import type { PlaylistImportJSON } from '@tubeguessr/core/playlists/types';
import { PlaylistImportSourceUnavailableError } from './errors/PlaylistImportSourceUnavailableError';
import type { IPlaylistImportSource } from './IPlaylistImportSource';
import type { FetchFunction } from './types/FetchFunction';

/**
 * Reads imports from the backend's public `GET /playlist-imports/:importId`.
 *
 * A 404 is the backend's one answer for an unknown, expired or malformed id, and becomes
 * {@link PlaylistImportNotFoundError}. Every other failure is
 * {@link PlaylistImportSourceUnavailableError}.
 */
export class HttpPlaylistImportSource implements IPlaylistImportSource {
  /**
   * @param backendInternalUrl - where the backend answers from the game server's network, with no trailing slash
   * @param fetchFunction - the HTTP client; the platform `fetch` unless a test says otherwise
   * @param timeoutMilliseconds - how long to wait for the backend before giving up
   */
  public constructor(
    private readonly backendInternalUrl: string,
    private readonly fetchFunction: FetchFunction = (url, signal) => fetch(url, { signal }),
    private readonly timeoutMilliseconds: number = 5000,
  ) {}

  /** {@inheritDoc IPlaylistImportSource.read} */
  public async read(importId: string): Promise<PlaylistImport> {
    const url = `${this.backendInternalUrl}/playlist-imports/${encodeURIComponent(importId)}`;
    let response: Awaited<ReturnType<FetchFunction>>;
    try {
      response = await this.fetchFunction(url, AbortSignal.timeout(this.timeoutMilliseconds));
    } catch (error) {
      throw new PlaylistImportSourceUnavailableError(
        error instanceof Error ? error.message : 'the request failed',
      );
    }
    if (response.status === 404) {
      throw new PlaylistImportNotFoundError(importId);
    }
    if (!response.ok) {
      throw new PlaylistImportSourceUnavailableError(`the backend answered ${response.status}`);
    }
    try {
      return PlaylistImport.fromJSON((await response.json()) as PlaylistImportJSON);
    } catch {
      throw new PlaylistImportSourceUnavailableError('the backend answered an unreadable import');
    }
  }
}
