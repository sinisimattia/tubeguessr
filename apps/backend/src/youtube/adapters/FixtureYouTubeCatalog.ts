import type { IYouTubeCatalog } from '../IYouTubeCatalog';
import type { YouTubeCatalogVideo } from '../types/YouTubeCatalogVideo.types';

const video = (
  videoId: string,
  title: string,
  channelId: string,
  channelTitle: string,
  overrides: Partial<YouTubeCatalogVideo> = {},
): YouTubeCatalogVideo => ({
  videoId,
  title,
  channelId,
  channelTitle,
  thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  madeForKids: false,
  playable: true,
  ...overrides,
});

/** 8 videos, 3 channels, one unplayable: 7 playable for any playlist ID. */
const FIXTURE_VIDEOS: readonly YouTubeCatalogVideo[] = [
  video('fixtureVid01', 'Fixture: Sunrise Timelapse', 'UCfixtureChan01', 'Fixture Nature'),
  video('fixtureVid02', 'Fixture: Forest Walk', 'UCfixtureChan01', 'Fixture Nature'),
  video('fixtureVid03', 'Fixture: Ocean Waves', 'UCfixtureChan01', 'Fixture Nature'),
  video('fixtureVid04', 'Fixture: Sourdough Basics', 'UCfixtureChan02', 'Fixture Kitchen'),
  video('fixtureVid05', 'Fixture: Knife Skills', 'UCfixtureChan02', 'Fixture Kitchen'),
  video('fixtureVid06', 'Fixture: Counting Songs', 'UCfixtureChan03', 'Fixture Kids', { madeForKids: true }),
  video('fixtureVid07', 'Fixture: Alphabet Adventure', 'UCfixtureChan03', 'Fixture Kids', { madeForKids: true }),
  video('fixtureVid08', 'Fixture: Private Upload', 'UCfixtureChan02', 'Fixture Kitchen', { playable: false }),
];

/**
 * {@link IYouTubeCatalog} that answers from a fixed list and calls nothing.
 *
 * ADR-0008's development adapter for this port: no API key, no network, the
 * same answer for every playlist ID (including `PLfixture0001`).
 *
 * **Refuses production at construction.** A deployment with no
 * `YOUTUBE_API_KEY` would otherwise silently serve fake videos to real
 * players; throwing here turns that into a boot failure.
 */
export class FixtureYouTubeCatalog implements IYouTubeCatalog {
  public constructor() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'FixtureYouTubeCatalog must not run in production: set YOUTUBE_API_KEY to use the YouTube Data API.',
      );
    }
  }

  /** @returns a fresh copy of the fixed list, whatever `playlistId` is */
  public async listPlaylistVideos(playlistId: string): Promise<YouTubeCatalogVideo[]> {
    void playlistId; // the fixture answers identically for every playlist
    return FIXTURE_VIDEOS.map((v) => ({ ...v }));
  }
}
