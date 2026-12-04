import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { ApiError } from '~/fetchers';
import { usePlaylistImport } from '~/composables/usePlaylistImport';
import type { StubBackend } from '~/services/__tests__/stubBackend';
import { stubBackend } from '~/services/__tests__/stubBackend';
import { useAuthStore } from '~/stores/auth';
import { stubNuxtAutoImports } from '~/test/stubNuxtAutoImports';
import type { ApiClient, ApiRequest } from '~/types';
import { PlaylistImportFailure } from '~/types';

/** A transport that answers every request with the given refusal. */
function refusing(status: number): ApiClient {
  return async <T>(_request: ApiRequest): Promise<T> => (
    Promise.reject(new ApiError(status, { error: 'Refused', message: 'errors.test' }))
  );
}

/** A transport that never reaches a backend. */
function unreachable(): ApiClient {
  return async <T>(_request: ApiRequest): Promise<T> => Promise.reject(new TypeError('Failed to fetch'));
}

describe('usePlaylistImport', () => {
  let backend: StubBackend;

  beforeEach(() => {
    stubNuxtAutoImports();
    vi.stubGlobal('useRuntimeConfig', () => ({
      apiBaseServer: '',
      public: { apiBase: 'http://backend.test', appName: 'Test' },
    }));
    setActivePinia(createPinia());
    backend = stubBackend();
    backend.putPlaylist('PLworldplaylist1', [
      makePlaylistVideoJSON({ videoId: 'a', channelId: 'channel-1' }),
      makePlaylistVideoJSON({ videoId: 'b', channelId: 'channel-1' }),
      makePlaylistVideoJSON({ videoId: 'c', channelId: 'channel-2' }),
    ]);
    useAuthStore().adoptTransport(backend.client);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts idle: nothing imported, nothing loading, nothing failed', () => {
    const { playlistImport, summary, loading, failure } = usePlaylistImport();

    expect(playlistImport.value).toBeNull();
    expect(summary.value).toBeNull();
    expect(loading.value).toBe(false);
    expect(failure.value).toBeNull();
  });

  it('is loading while the request is in flight', async () => {
    const { importPlaylist, loading } = usePlaylistImport();

    const pending = importPlaylist('PLworldplaylist1');
    expect(loading.value).toBe(true);
    await pending;

    expect(loading.value).toBe(false);
  });

  it('holds the import and its counts on success', async () => {
    const { importPlaylist, playlistImport, summary, failure } = usePlaylistImport();

    await importPlaylist('PLworldplaylist1');

    expect(playlistImport.value?.videos).toHaveLength(3);
    expect(summary.value).toEqual({ videoCount: 3, channelCount: 2 });
    expect(failure.value).toBeNull();
  });

  it('reports a link that is not a playlist', async () => {
    const { importPlaylist, playlistImport, failure } = usePlaylistImport();

    await importPlaylist('https://example.com/?list=nope');

    expect(failure.value).toBe(PlaylistImportFailure.InvalidLink);
    expect(playlistImport.value).toBeNull();
  });

  it('reports a playlist with nothing playable', async () => {
    const { importPlaylist, failure } = usePlaylistImport();

    await importPlaylist('PLemptyplaylist1');

    expect(failure.value).toBe(PlaylistImportFailure.NoPlayableVideos);
  });

  it.each([
    [429, PlaylistImportFailure.RateLimited],
    [502, PlaylistImportFailure.Unavailable],
    [500, PlaylistImportFailure.Unexpected],
  ])('reports a %i as %s', async (status, expected) => {
    useAuthStore().adoptTransport(refusing(status));
    const { importPlaylist, failure } = usePlaylistImport();

    await importPlaylist('PLworldplaylist1');

    expect(failure.value).toBe(expected);
  });

  it('reports a backend that cannot be reached as unexpected', async () => {
    useAuthStore().adoptTransport(unreachable());
    const { importPlaylist, failure } = usePlaylistImport();

    await importPlaylist('PLworldplaylist1');

    expect(failure.value).toBe(PlaylistImportFailure.Unexpected);
  });

  it('drops the earlier import when a later one fails, and the failure when one succeeds', async () => {
    const { importPlaylist, playlistImport, failure } = usePlaylistImport();
    await importPlaylist('PLworldplaylist1');

    await importPlaylist('https://example.com/?list=nope');
    expect(playlistImport.value).toBeNull();
    expect(failure.value).toBe(PlaylistImportFailure.InvalidLink);

    await importPlaylist('PLworldplaylist1');
    expect(playlistImport.value).not.toBeNull();
    expect(failure.value).toBeNull();
  });
});
