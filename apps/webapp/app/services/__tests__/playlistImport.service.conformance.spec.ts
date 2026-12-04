import { describe, it } from 'vitest';
import {
  makePlaylistVideoJSON,
  runIPlaylistImportServiceContract,
} from '@tubeguessr/core/playlists/testing';
import { adaptVitestToConformanceExpect } from '~/test/adapt-vitest';
import { PlaylistImportHttpService } from '../playlistImport.service';
import { stubBackend } from './stubBackend';

/**
 * `PlaylistImportHttpService` against core's shared `IPlaylistImportService` suite, the
 * same one the backend's service is driven through, under a different runner.
 *
 * The world's videos are built here from literals, through core's own fixture, and the
 * stub is only asked to *serve* them. What the suite compares against is never read back
 * out of the stub, which would make every comparison a value against itself.
 */

/** The ID a link below carries; ten to sixty-four characters, as `parsePlaylistLink` wants. */
const SOURCE_PLAYLIST_ID = 'PLfixture0001';

runIPlaylistImportServiceContract({
  describe,
  it,
  expect: adaptVitestToConformanceExpect(),
  makeContext: async () => {
    const backend = stubBackend();
    const expectedVideos = [
      makePlaylistVideoJSON({ videoId: 'video-1', title: 'First', channelId: 'channel-1' }),
      makePlaylistVideoJSON({ videoId: 'video-2', title: 'Second', channelId: 'channel-2', madeForKids: true }),
      makePlaylistVideoJSON({ videoId: 'video-3', title: 'Third', channelId: 'channel-1' }),
    ];
    backend.putPlaylist(SOURCE_PLAYLIST_ID, expectedVideos);

    return {
      service: new PlaylistImportHttpService(backend.client),
      playlistLink: `https://www.youtube.com/playlist?list=${SOURCE_PLAYLIST_ID}`,
      expectedVideos,
    };
  },
});
