import type { ConformanceExpect } from '../../shared/testing/ConformanceExpect';
import type { PlaylistImportServiceContractContext } from './IPlaylistImportServiceContractDeps';

/**
 * The world for the server-only suite: everything above, plus the one thing only the
 * store's owner can do.
 */
export interface PlaylistImportServiceSecurityContractContext
  extends PlaylistImportServiceContractContext {
  /**
   * Moves the store's clock past the expiry of every import it holds (30 days and
   * then some). Only the implementation that owns the store can; a remote client has
   * no clock to move (DEC-1).
   */
  expireAll: () => Promise<void>;
}

/** Runner primitives + the world factory the server-only suite needs. */
export interface IPlaylistImportServiceSecurityContractDeps {
  describe: (name: string, body: () => void) => void;
  it: (name: string, body: () => Promise<unknown>) => void;
  expect: ConformanceExpect;
  /** Fresh world per call. */
  makeContext: () => Promise<PlaylistImportServiceSecurityContractContext>;
}
