import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { FixtureYouTubeCatalog } from './adapters/FixtureYouTubeCatalog';
import { YouTubeDataApiCatalog } from './adapters/YouTubeDataApiCatalog';
import { type IYouTubeCatalog, YOUTUBE_CATALOG } from './IYouTubeCatalog';

/**
 * Picks the adapter for this deployment, once, at start-up.
 *
 * A non-empty `YOUTUBE_API_KEY` selects {@link YouTubeDataApiCatalog}; absent,
 * empty or whitespace-only selects {@link FixtureYouTubeCatalog}, whose constructor throws
 * under `NODE_ENV=production` — so a production deployment without a key
 * refuses to boot rather than serving fixtures. Exported by name so the spec
 * tests the function that ships.
 */
export function buildYouTubeCatalog(config: ConfigService): IYouTubeCatalog {
  const key = config.get<string>('YOUTUBE_API_KEY');
  return typeof key === 'string' && key.trim().length > 0
    ? new YouTubeDataApiCatalog(config)
    : new FixtureYouTubeCatalog();
}

/** Binds {@link YOUTUBE_CATALOG}. `ConfigModule` is imported for the reason `MailModule` documents. */
@Module({
  imports: [ConfigModule],
  providers: [
    { provide: YOUTUBE_CATALOG, inject: [ConfigService], useFactory: buildYouTubeCatalog },
  ],
  exports: [YOUTUBE_CATALOG],
})
export class YouTubeModule {}
