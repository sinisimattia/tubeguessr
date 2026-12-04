import type { PlaylistVideo } from '../entities/PlaylistVideo';
import type { PlaylistImportId } from './PlaylistImportId';

/** The facts that make up a {@link PlaylistImport}, with real `Date`s and entities. */
export interface PlaylistImportProps {
  /** The import's identifier. */
  id: PlaylistImportId;
  /** The YouTube playlist ID the import came from. */
  sourcePlaylistId: string;
  /** When the import was fetched (UTC). */
  createdAt: Date;
  /** `createdAt` plus 30 days (UTC). */
  expiresAt: Date;
  /** The playable videos; must hold at least one. */
  videos: readonly PlaylistVideo[];
}
