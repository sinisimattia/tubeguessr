import { FixtureYouTubeCatalog } from '../adapters/FixtureYouTubeCatalog';

describe('FixtureYouTubeCatalog', () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('throws at construction in production', () => {
    process.env.NODE_ENV = 'production';
    expect(() => new FixtureYouTubeCatalog()).toThrow(/production/i);
  });

  it('returns 8 videos across 3 channels, exactly one unplayable', async () => {
    process.env.NODE_ENV = 'test';
    const videos = await new FixtureYouTubeCatalog().listPlaylistVideos('PLfixture0001');
    expect(videos).toHaveLength(8);
    expect(new Set(videos.map((v) => v.channelId)).size).toBe(3);
    expect(videos.filter((v) => !v.playable)).toHaveLength(1);
    expect(videos.filter((v) => v.playable)).toHaveLength(7);
  });

  it('uses documented i.ytimg.com thumbnails only', async () => {
    process.env.NODE_ENV = 'test';
    const videos = await new FixtureYouTubeCatalog().listPlaylistVideos('PLfixture0001');
    for (const v of videos) {
      expect(v.thumbnailUrl).toMatch(
        new RegExp(`^https://i\\.ytimg\\.com/vi/${v.videoId}/(maxresdefault|sddefault|hqdefault|mqdefault|default)\\.jpg$`),
      );
    }
  });
});
