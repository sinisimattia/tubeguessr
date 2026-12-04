import type { ComputedRef, Ref } from 'vue';
import type { PlaylistImport } from '@tubeguessr/core/playlists/entities';
import {
  InvalidPlaylistLinkError,
  PlaylistHasNoPlayableVideosError,
  PlaylistImportNotFoundError,
  PlaylistImportDailyLimitReachedError,
  PlaylistNotFoundOrPrivateError,
} from '@tubeguessr/core/playlists/errors';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { ApiError } from '~/fetchers';
import { PlaylistImportHttpService } from '~/services';
import { useAuthStore } from '~/stores/auth';
import type { PlaylistSummary } from '~/types';
import { PlaylistImportFailure } from '~/types';

/** The state of importing one playlist, and the verb that does it. */
export interface UsePlaylistImport {
  /** The import held, or `null` before one succeeds and after one fails. */
  readonly playlistImport: Ref<PlaylistImport | null>;
  /** What the held import is worth knowing about, or `null` when none is held. */
  readonly summary: ComputedRef<PlaylistSummary | null>;
  /** Whether a request is in flight. */
  readonly loading: Ref<boolean>;
  /** Why the last attempt failed, or `null`. */
  readonly failure: Ref<PlaylistImportFailure | null>;
  /**
   * Imports the playlist a link names, replacing whatever was held.
   *
   * Resolves either way: a failure is {@link failure}, never a throw.
   *
   * @param playlistLink - a YouTube playlist link or a bare playlist ID, as pasted
   */
  readonly importPlaylist: (playlistLink: string) => Promise<void>;
  /**
   * Reads an existing import back by its id, replacing whatever was held: how a room gets
   * the videos its search runs over.
   *
   * Resolves either way: a failure is {@link failure}, never a throw.
   *
   * @param importId - the import's identifier, as the room's state names it
   */
  readonly loadImport: (importId: PlaylistImportId) => Promise<void>;
}

/**
 * What a failed import means to a person.
 *
 * Core's two errors are the service's own mapping; the rest are the statuses it passes
 * through untouched. `429` is the backend's per-address throttle and `502` is YouTube being
 * unreachable, and they are told apart because the advice differs: wait, or try later.
 */
function failureOf(error: unknown): PlaylistImportFailure {
  if (error instanceof InvalidPlaylistLinkError) return PlaylistImportFailure.InvalidLink;
  if (error instanceof PlaylistHasNoPlayableVideosError) {
    return PlaylistImportFailure.NoPlayableVideos;
  }
  if (error instanceof PlaylistNotFoundOrPrivateError) {
    return PlaylistImportFailure.PlaylistNotAccessible;
  }
  if (error instanceof PlaylistImportDailyLimitReachedError) {
    return PlaylistImportFailure.DailyLimitReached;
  }
  if (error instanceof PlaylistImportNotFoundError) return PlaylistImportFailure.NotFound;
  if (error instanceof ApiError && error.status === 429) return PlaylistImportFailure.RateLimited;
  if (error instanceof ApiError && error.status === 502) return PlaylistImportFailure.Unavailable;
  return PlaylistImportFailure.Unexpected;
}

/**
 * Importing a playlist, as the create-a-game page reaches it, or reading one back, as a room
 * reaches the videos its search runs over.
 *
 * The state is local to the caller: one page owns one import. Nothing else needs to agree
 * about it, so it is not in a store.
 *
 * **Every attempt drops the import held before it, and only the newest answers.** An earlier,
 * slower response never overwrites a later one: each attempt takes a sequence number and
 * a response that is no longer the newest is discarded.
 *
 * (Dropping happens as soon as the attempt starts, not only on failure.)
 *
 * **A failed attempt drops the import held before it.** The settings form is built from the
 * import, and a form still showing the previous playlist's counts beside an error about the
 * link just pasted would invite creating a game on something the person has just replaced.
 *
 * The anonymous request goes through the same client every other public call is made on:
 * the route needs no credential, and the client presents one only if there is one.
 *
 * @returns the state and the one verb
 */
export function usePlaylistImport(): UsePlaylistImport {
  const store = useAuthStore();
  const playlistImport = ref<PlaylistImport | null>(null);
  const loading = ref(false);
  const failure = ref<PlaylistImportFailure | null>(null);

  const summary = computed<PlaylistSummary | null>(() => {
    const held = playlistImport.value;
    if (held === null) return null;
    return { videoCount: held.videos.length, channelCount: held.channelCount };
  });

  /** Which attempt is the newest. A response from any other is stale and is dropped. */
  let latest = 0;

  /** Runs one attempt: only the newest answers, and the held import goes while it runs. */
  async function run(
    fetchImport: (service: PlaylistImportHttpService) => Promise<PlaylistImport>,
  ): Promise<void> {
    latest += 1;
    const attempt = latest;
    loading.value = true;
    failure.value = null;
    // The held import goes while the new one is fetched, so nothing built from the old
    // playlist can be acted on beside a request for its replacement.
    playlistImport.value = null;
    try {
      const service = new PlaylistImportHttpService(store.authenticatedClient());
      const imported = await fetchImport(service);
      if (attempt === latest) playlistImport.value = imported;
    } catch (error) {
      if (attempt === latest) failure.value = failureOf(error);
    } finally {
      if (attempt === latest) loading.value = false;
    }
  }

  return {
    playlistImport,
    summary,
    loading,
    failure,
    importPlaylist: (playlistLink) => run((service) => service.importPlaylist({ playlistLink })),
    loadImport: (importId) => run((service) => service.getImport(importId)),
  };
}
