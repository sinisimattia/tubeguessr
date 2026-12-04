import type { ConfigService } from '@nestjs/config';
import { FixtureYouTubeCatalog } from '../adapters/FixtureYouTubeCatalog';
import { YouTubeDataApiCatalog } from '../adapters/YouTubeDataApiCatalog';
import { buildYouTubeCatalog } from '../youtube.module';

const configWith = (key: string | undefined): ConfigService =>
  ({
    get: (k: string) => (k === 'YOUTUBE_API_KEY' ? key : undefined),
    getOrThrow: () => key,
  }) as unknown as ConfigService;

describe('buildYouTubeCatalog', () => {
  it('picks the Data API adapter when a key is set', () => {
    expect(buildYouTubeCatalog(configWith('k'))).toBeInstanceOf(YouTubeDataApiCatalog);
  });

  it('picks the fixture adapter when the key is empty or absent', () => {
    expect(buildYouTubeCatalog(configWith(''))).toBeInstanceOf(FixtureYouTubeCatalog);
    expect(buildYouTubeCatalog(configWith(undefined))).toBeInstanceOf(FixtureYouTubeCatalog);
  });

  it('treats a whitespace-only key as unset (compose passes an empty string through in dev)', () => {
    expect(buildYouTubeCatalog(configWith('  '))).toBeInstanceOf(FixtureYouTubeCatalog);
  });

  it('refuses to boot in production with no key', () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      expect(() => buildYouTubeCatalog(configWith(''))).toThrow(/production/i);
    } finally {
      process.env.NODE_ENV = original;
    }
  });
});
