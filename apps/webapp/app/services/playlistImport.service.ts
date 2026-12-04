import type { IPlaylistImportService } from '@tubeguessr/core/playlists/contracts';
import { PlaylistImport } from '@tubeguessr/core/playlists/entities';
import {
  InvalidPlaylistLinkError,
  PlaylistHasNoPlayableVideosError,
  PlaylistImportNotFoundError,
  PlaylistImportDailyLimitReachedError,
  PlaylistNotFoundOrPrivateError,
} from '@tubeguessr/core/playlists/errors';
import type { ImportPlaylistInput, PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { ApiError, getPlaylistImport, postPlaylistImport } from '~/fetchers';
import type { ApiClient } from '~/types';

/**
 * Implements the core contract over the wire.
 *
 * Turns a response into the entity the contract promises and a failure into the error it
 * names, and does nothing else. **`PlaylistImport.fromJSON` on every path, never a cast**:
 * the reviver revives the instants and re-runs the invariant that an import holds a video.
 *
 * **These refusals are read by status, not by `code`.** The backend's controller maps core's
 * errors itself, with a translated message and no `code`, so the shared domain-error table
 * the other services switch on never sees them. The statuses are the controller's own and
 * each is unambiguous on its route: `400` is a link that is no playlist, `422` a playlist
 * with nothing playable (or, with `code` `PLAYLIST_NOT_FOUND_OR_PRIVATE`, one YouTube cannot show), `404` an import that is missing or has expired, and `503` coded `PLAYLIST_IMPORT_DAILY_LIMIT_REACHED` a deployment that has imported its limit for the day.
 *
 * Everything else is returned untouched (`429` throttled, `502` YouTube unreachable, a
 * transport fault): this layer does not know what those mean for a screen, and a
 * `PlaylistImportNotFoundError` invented for a `502` would be a lie. The composable that
 * knows what to tell a person reads them.
 */
export class PlaylistImportHttpService implements IPlaylistImportService {
  private readonly client: ApiClient;

  /** @param client - the transport to issue requests through */
  public constructor(client: ApiClient) {
    this.client = client;
  }

  /** {@inheritDoc IPlaylistImportService.importPlaylist} */
  public async importPlaylist(input: ImportPlaylistInput): Promise<PlaylistImport> {
    try {
      return PlaylistImport.fromJSON(await postPlaylistImport(this.client, input.playlistLink));
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        throw new InvalidPlaylistLinkError(input.playlistLink);
      }
      if (error instanceof ApiError && error.status === 422
        && error.body.code === 'PLAYLIST_NOT_FOUND_OR_PRIVATE') {
        // Both 422s share a status; this one has a `code` because the remedy differs.
        throw new PlaylistNotFoundOrPrivateError(input.playlistLink);
      }
      if (error instanceof ApiError && error.status === 503
        && error.body.code === 'PLAYLIST_IMPORT_DAILY_LIMIT_REACHED') {
        // The backend names no number; nothing on this side reads it.
        throw new PlaylistImportDailyLimitReachedError(0);
      }
      if (error instanceof ApiError && error.status === 422) {
        // The backend does not say which playlist; the person's own text is the
        // best name this side has for it.
        throw new PlaylistHasNoPlayableVideosError(input.playlistLink);
      }
      throw error;
    }
  }

  /** {@inheritDoc IPlaylistImportService.getImport} */
  public async getImport(id: PlaylistImportId): Promise<PlaylistImport> {
    try {
      return PlaylistImport.fromJSON(await getPlaylistImport(this.client, id));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        throw new PlaylistImportNotFoundError(id);
      }
      throw error;
    }
  }
}
