import {
  runIPlaylistImportServiceContract,
  runIPlaylistImportServiceSecurityContract,
} from '@tubeguessr/core/playlists/testing';
import { adaptJestToConformanceExpect } from '../../common/testing';
import {
  asPlaylistVideo,
  catalogVideo,
  makePlaylistImportsWorld,
} from './playlist-imports.test-world';

/**
 * `PlaylistImportsService` against core's shared `IPlaylistImportService` suite
 * and its server-only suite.
 *
 * The world's catalog holds two playable videos and one that is not, so the
 * suite's "exactly the playable videos, in order" assertion also proves the
 * unplayable one is dropped before storage. The store is `FakeDataSource`,
 * which enforces no constraints: `uq_playlist_videos_import_video` and the
 * foreign key are invisible to this run.
 */

const PLAYLIST_LINK = 'https://www.youtube.com/playlist?list=PLconformance0001';

const catalogVideos = [
  catalogVideo('conformanceV01'),
  catalogVideo('conformanceV02', { madeForKids: true }),
  catalogVideo('conformanceV03', { playable: false }),
];

const makeWorld = () => {
  const world = makePlaylistImportsWorld(catalogVideos);
  return {
    world,
    playlistLink: PLAYLIST_LINK,
    expectedVideos: catalogVideos.filter((video) => video.playable).map(asPlaylistVideo),
  };
};

runIPlaylistImportServiceContract({
  describe,
  it,
  expect: adaptJestToConformanceExpect(),
  makeContext: async () => {
    const { world, playlistLink, expectedVideos } = makeWorld();
    return { service: world.service, playlistLink, expectedVideos };
  },
});

runIPlaylistImportServiceSecurityContract({
  describe,
  it,
  expect: adaptJestToConformanceExpect(),
  makeContext: async () => {
    const { world, playlistLink, expectedVideos } = makeWorld();
    return {
      service: world.service,
      playlistLink,
      expectedVideos,
      expireAll: async () => world.expireAll(),
    };
  },
});
