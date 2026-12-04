import type { PlaylistImportId } from './PlaylistImportId';
import type { PlaylistVideoJSON } from './PlaylistVideoJSON';

/**
 * The wire shape of a {@link PlaylistImport}: the same facts, with the two
 * instants as ISO-8601 strings, because a serialized payload has no `Date`.
 */
export interface PlaylistImportJSON {
  /** The import's identifier. */
  id: PlaylistImportId;
  /** The YouTube playlist ID the import came from. */
  sourcePlaylistId: string;
  /** When the import was fetched, ISO-8601 UTC. */
  createdAt: string;
  /** `createdAt` plus 30 days, ISO-8601 UTC. */
  expiresAt: string;
  /** The playable videos only; never empty. */
  videos: PlaylistVideoJSON[];
}
