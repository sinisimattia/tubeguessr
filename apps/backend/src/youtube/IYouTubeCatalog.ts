import type { YouTubeCatalogVideo } from './types/YouTubeCatalogVideo.types';

/**
 * The port through which the backend reads a YouTube playlist.
 *
 * ADR-0008 (ports, not vendors): nothing outside this folder knows whether the
 * answer came from the YouTube Data API or from a fixed list. Per ADR-0014 an
 * adapter reports only the documented `snippet.thumbnails` — never the
 * undocumented auto-generated frames, never a re-hosted or scraped image.
 *
 * It lives in the backend rather than `@tubeguessr/core` because only this
 * app's plumbing names the capability; core's `IPlaylistImportService` is the
 * domain-facing contract.
 */
export interface IYouTubeCatalog {
  /**
   * Lists the videos of a playlist, playable or not.
   *
   * @param playlistId - a YouTube playlist ID (already parsed from a link)
   * @returns every video found, in playlist order, capped by the adapter
   * @throws PlaylistNotFoundOrPrivateError when the playlist does not exist or is private
   * @throws BadGatewayException `errors.youtube.unavailable` when YouTube cannot be reached or refuses
   */
  listPlaylistVideos(playlistId: string): Promise<YouTubeCatalogVideo[]>;
}

/** The DI token {@link IYouTubeCatalog} is bound under. A `Symbol`, as `MAILER` is. */
export const YOUTUBE_CATALOG = Symbol('YOUTUBE_CATALOG');
