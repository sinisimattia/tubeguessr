import { describe, expect, it } from 'vitest';
import {
  InvalidPlaylistLinkError,
  PlaylistHasNoPlayableVideosError,
  PlaylistImportNotFoundError,
  PlaylistImportDailyLimitReachedError,
  PlaylistNotFoundOrPrivateError,
} from '@tubeguessr/core/playlists/errors';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { ApiError } from '~/fetchers';
import type { ApiClient, ApiRequest } from '~/types';
import { PlaylistImportHttpService } from '../playlistImport.service';
import { stubBackend } from './stubBackend';

/**
 * What the conformance suite cannot reach: the refusals only this side of the wire
 * decodes, driven through the stub's model of the backend, and the ones this service
 * deliberately leaves alone.
 */

/** A transport that refuses every request the way the backend's filter would. */
function refusing(status: number): ApiClient {
  return async <T>(_request: ApiRequest): Promise<T> => (
    Promise.reject(new ApiError(status, { error: 'Refused', message: 'errors.test' }))
  );
}

describe('PlaylistImportHttpService', () => {
  it('maps a 400 to InvalidPlaylistLinkError, naming the link', async () => {
    const service = new PlaylistImportHttpService(stubBackend().client);

    await expect(service.importPlaylist({ playlistLink: 'https://example.com/?list=nope' }))
      .rejects.toThrow(InvalidPlaylistLinkError);
    await expect(service.importPlaylist({ playlistLink: 'https://example.com/?list=nope' }))
      .rejects.toThrow('https://example.com/?list=nope');
  });

  it('maps a 422 to PlaylistHasNoPlayableVideosError', async () => {
    // A playlist link YouTube has nothing playable for: nothing was put in the world.
    const service = new PlaylistImportHttpService(stubBackend().client);

    await expect(service.importPlaylist({ playlistLink: 'PLemptyplaylist1' }))
      .rejects.toThrow(PlaylistHasNoPlayableVideosError);
  });

  it('maps a 503 coded PLAYLIST_IMPORT_DAILY_LIMIT_REACHED to PlaylistImportDailyLimitReachedError', async () => {
    const client = (async () => Promise.reject(new ApiError(503, {
      error: 'Service Unavailable',
      message: 'errors.test',
      code: 'PLAYLIST_IMPORT_DAILY_LIMIT_REACHED',
    }))) as unknown as ApiClient;
    const service = new PlaylistImportHttpService(client);

    await expect(service.importPlaylist({ playlistLink: 'PLanyplaylist' }))
      .rejects.toThrow(PlaylistImportDailyLimitReachedError);
  });

  it('maps a 422 coded PLAYLIST_NOT_FOUND_OR_PRIVATE to PlaylistNotFoundOrPrivateError', async () => {
    const client = (async () => Promise.reject(new ApiError(422, {
      error: 'Unprocessable Entity',
      message: 'errors.test',
      code: 'PLAYLIST_NOT_FOUND_OR_PRIVATE',
    }))) as unknown as ApiClient;
    const service = new PlaylistImportHttpService(client);

    await expect(service.importPlaylist({ playlistLink: 'PLprivateplaylist' }))
      .rejects.toThrow(PlaylistNotFoundOrPrivateError);
  });

  it('maps a 404 on read to PlaylistImportNotFoundError, naming the id', async () => {
    const service = new PlaylistImportHttpService(stubBackend().client);

    await expect(service.getImport('missing-import' as PlaylistImportId))
      .rejects.toThrow(PlaylistImportNotFoundError);
    await expect(service.getImport('missing-import' as PlaylistImportId))
      .rejects.toThrow('missing-import');
  });

  it('serves a playlist that was put in the world', async () => {
    const backend = stubBackend();
    backend.putPlaylist('PLworldplaylist1', [makePlaylistVideoJSON()]);
    const service = new PlaylistImportHttpService(backend.client);

    const imported = await service.importPlaylist({ playlistLink: 'PLworldplaylist1' });

    expect(imported.videos).toHaveLength(1);
  });

  it.each([429, 502, 500])('leaves a %i as the ApiError it is', async (status) => {
    const service = new PlaylistImportHttpService(refusing(status));

    await expect(service.importPlaylist({ playlistLink: 'PLworldplaylist1' }))
      .rejects.toMatchObject({ name: 'ApiError', status });
  });

  it('leaves a transport fault as the fault it is', async () => {
    const unreachable: ApiClient = async <T>(): Promise<T> => Promise.reject(new TypeError('Failed to fetch'));
    const service = new PlaylistImportHttpService(unreachable);

    await expect(service.getImport('x' as PlaylistImportId)).rejects.toThrow(TypeError);
  });
});
