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
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';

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

  it('reports the deployment\'s daily limit, told apart from this client\'s own throttle', async () => {
    useAuthStore().adoptTransport(
      async <T>(_request: ApiRequest): Promise<T> => Promise.reject(
        new ApiError(503, {
          error: 'Service Unavailable',
          message: 'errors.test',
          code: 'PLAYLIST_IMPORT_DAILY_LIMIT_REACHED',
        }),
      ),
    );
    const { importPlaylist, failure } = usePlaylistImport();

    await importPlaylist('PLanyplaylist');

    expect(failure.value).toBe(PlaylistImportFailure.DailyLimitReached);
  });

  it('reports a private or nonexistent playlist, told apart from an empty one by its code', async () => {
    useAuthStore().adoptTransport(
      async <T>(_request: ApiRequest): Promise<T> => Promise.reject(
        new ApiError(422, {
          error: 'Unprocessable Entity',
          message: 'errors.test',
          code: 'PLAYLIST_NOT_FOUND_OR_PRIVATE',
        }),
      ),
    );
    const { importPlaylist, failure } = usePlaylistImport();

    await importPlaylist('PLprivateplaylist');

    expect(failure.value).toBe(PlaylistImportFailure.PlaylistNotAccessible);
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

  it('lets the latest import win when an earlier, slower one answers last', async () => {
    const releases: (() => void)[] = [];
    const slowFirst: ApiClient = async <T>(request: ApiRequest): Promise<T> => {
      const link = (request.body as { playlistLink: string }).playlistLink;
      if (link === 'PLworldplaylist1') {
        await new Promise<void>((resolve) => releases.push(resolve));
      }
      return backend.client<T>(request);
    };
    backend.putPlaylist('PLotherplaylist1', [makePlaylistVideoJSON({ videoId: 'z' })]);
    useAuthStore().adoptTransport(slowFirst);
    const { importPlaylist, playlistImport, loading } = usePlaylistImport();

    const stale = importPlaylist('PLworldplaylist1');
    await importPlaylist('PLotherplaylist1');
    expect(playlistImport.value?.videos).toHaveLength(1);

    releases.forEach((release) => release());
    await stale;

    expect(playlistImport.value?.videos).toHaveLength(1);
    expect(loading.value).toBe(false);
  });

  it('stays loading until the latest import answers, not the first to finish', async () => {
    const releases: (() => void)[] = [];
    const slow: ApiClient = async <T>(request: ApiRequest): Promise<T> => {
      await new Promise<void>((resolve) => releases.push(resolve));
      return backend.client<T>(request);
    };
    useAuthStore().adoptTransport(slow);
    const { importPlaylist, loading } = usePlaylistImport();

    const first = importPlaylist('PLworldplaylist1');
    const second = importPlaylist('PLworldplaylist1');
    releases[0]?.();
    await first;
    expect(loading.value).toBe(true);

    releases[1]?.();
    await second;
    expect(loading.value).toBe(false);
  });

  describe('loadImport', () => {
    it('reads an import back by its id, so a room can search its videos', async () => {
      const importer = usePlaylistImport();
      await importer.importPlaylist('PLworldplaylist1');
      const id = importer.playlistImport.value?.id;
      expect(id).toBeDefined();

      const { loadImport, playlistImport, loading } = usePlaylistImport();
      await loadImport(id!);

      expect(playlistImport.value?.videos.map((video) => video.videoId)).toEqual(['a', 'b', 'c']);
      expect(loading.value).toBe(false);
    });

    it('says the import is gone when the backend no longer has it', async () => {
      const { loadImport, playlistImport, failure } = usePlaylistImport();

      await loadImport('00000000-0000-4000-8000-000000000000' as PlaylistImportId);

      expect(playlistImport.value).toBeNull();
      expect(failure.value).toBe(PlaylistImportFailure.NotFound);
    });

    it('reads an unreachable backend as unexpected', async () => {
      useAuthStore().adoptTransport(unreachable());
      const { loadImport, failure } = usePlaylistImport();

      await loadImport('import-1' as PlaylistImportId);

      expect(failure.value).toBe(PlaylistImportFailure.Unexpected);
    });
  });
});
