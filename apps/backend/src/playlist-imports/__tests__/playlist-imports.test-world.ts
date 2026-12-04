import type { ConfigService } from '@nestjs/config';
import type { DataSource, ObjectLiteral, Repository } from 'typeorm';
import type { PlaylistVideoJSON } from '@tubeguessr/core/playlists/types';
import { FakeDataSource } from '../../common/testing';
import type { IYouTubeCatalog, YouTubeCatalogVideo } from '../../youtube';
import { PlaylistImportRecord } from '../playlist-import-record.entity';
import { PlaylistImportsService } from '../playlist-imports.service';
import { PlaylistVideoRecord } from '../playlist-video-record.entity';

/** A catalog that answers every playlist with the videos it was built with. */
export class StubYouTubeCatalog implements IYouTubeCatalog {
  public readonly requested: string[] = [];

  public constructor(public videos: YouTubeCatalogVideo[]) {}

  public async listPlaylistVideos(playlistId: string): Promise<YouTubeCatalogVideo[]> {
    this.requested.push(playlistId);
    return this.videos.map((video) => ({ ...video }));
  }
}

/** One catalog video, playable unless overridden. */
export function catalogVideo(
  videoId: string,
  overrides: Partial<YouTubeCatalogVideo> = {},
): YouTubeCatalogVideo {
  return {
    videoId,
    title: `Title of ${videoId}`,
    channelId: `channel-of-${videoId}`,
    channelTitle: `Channel of ${videoId}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    madeForKids: false,
    playable: true,
    ...overrides,
  };
}

/** What a stored video must read back as: the catalog video without `playable`. */
export function asPlaylistVideo(video: YouTubeCatalogVideo): PlaylistVideoJSON {
  return {
    videoId: video.videoId,
    title: video.title,
    channelId: video.channelId,
    channelTitle: video.channelTitle,
    thumbnailUrl: video.thumbnailUrl,
    madeForKids: video.madeForKids,
  };
}

/** A configuration holding only `values`, as the service reads it. */
export function configWith(values: Record<string, string> = {}): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

/**
 * A fresh store, a stub catalog over it, and the real service.
 *
 * @param videos - what the catalog answers every playlist with
 * @param config - the environment the service reads (its daily limit), none by default
 */
export function makePlaylistImportsWorld(
  videos: YouTubeCatalogVideo[],
  config: Record<string, string> = {},
): {
  source: FakeDataSource;
  catalog: StubYouTubeCatalog;
  service: PlaylistImportsService;
  /** Moves every stored import's `expiresAt` into the past. */
  expireAll: () => void;
} {
  const source = new FakeDataSource();
  const catalog = new StubYouTubeCatalog(videos);
  const repo = <T extends ObjectLiteral>(entity: { name: string }): Repository<T> =>
    source.getRepository(entity) as unknown as Repository<T>;
  const service = new PlaylistImportsService(
    repo<PlaylistImportRecord>(PlaylistImportRecord),
    repo<PlaylistVideoRecord>(PlaylistVideoRecord),
    source as unknown as DataSource,
    catalog,
    configWith(config),
  );
  return {
    source,
    catalog,
    service,
    expireAll: () => {
      for (const row of source.all(PlaylistImportRecord)) {
        row.expiresAt = new Date(Date.now() - 1000);
      }
    },
  };
}
