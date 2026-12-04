import type { ConformanceExpect } from '../../shared/testing/ConformanceExpect';
import type { IPlaylistImportService } from '../contracts/IPlaylistImportService';
import type { PlaylistVideoJSON } from '../types/PlaylistVideoJSON';

/**
 * One isolated world for the shared suite, built fresh for each test.
 *
 * The host stands YouTube up however it can — a stub for the backend, a recorded
 * response for a client — so long as importing {@link PlaylistImportServiceContractContext.playlistLink}
 * yields exactly {@link PlaylistImportServiceContractContext.expectedVideos}.
 */
export interface PlaylistImportServiceContractContext {
  /** The implementation under test. */
  service: IPlaylistImportService;
  /** A link the world's YouTube answers for. */
  playlistLink: string;
  /**
   * The playable videos importing `playlistLink` must return, in order. Compared as
   * wire shapes, so a store that drops or rewrites a field fails.
   */
  expectedVideos: PlaylistVideoJSON[];
}

/** Runner primitives + the world factory the shared suite needs. */
export interface IPlaylistImportServiceContractDeps {
  describe: (name: string, body: () => void) => void;
  it: (name: string, body: () => Promise<unknown>) => void;
  expect: ConformanceExpect;
  /** Fresh world per call. */
  makeContext: () => Promise<PlaylistImportServiceContractContext>;
}
