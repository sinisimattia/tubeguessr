import type { PlaylistVideoJSON } from '@tubeguessr/core/playlists/types';

/**
 * One video of a YouTube playlist as the catalog reports it.
 *
 * The six facts of a `PlaylistVideo` (reused, not redefined) plus `playable`,
 * which the importer uses to decide whether the video is stored at all: only
 * playable videos ever become `PlaylistVideo`s.
 */
export type YouTubeCatalogVideo = PlaylistVideoJSON & {
  /** Embeddable and not private. Unplayable videos are reported, never stored. */
  playable: boolean;
};
