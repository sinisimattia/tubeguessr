import type { PlaylistImportJSON } from '@tubeguessr/core/playlists/types';

/**
 * A playlist import, as every caller is shown it: core's wire shape, videos
 * with their `thumbnailUrl`. An alias rather than a second interface, so there
 * is nowhere to add a field `PlaylistImport.toJSON` does not produce.
 */
export type PlaylistImportResponseDto = PlaylistImportJSON;
