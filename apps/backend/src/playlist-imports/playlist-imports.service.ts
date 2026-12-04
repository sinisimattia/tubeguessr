import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { PlaylistImport, PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import {
  PlaylistHasNoPlayableVideosError,
  PlaylistImportDailyLimitReachedError,
  PlaylistImportNotFoundError,
} from '@tubeguessr/core/playlists/errors';
import type { IPlaylistImportService } from '@tubeguessr/core/playlists/contracts';
import { parsePlaylistLink } from '@tubeguessr/core/playlists/policies';
import type { ImportPlaylistInput, PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { IYouTubeCatalog, YOUTUBE_CATALOG } from '../youtube';
import { PlaylistImportRecord } from './playlist-import-record.entity';
import { PlaylistVideoRecord } from './playlist-video-record.entity';

/** How long an import stays readable: 30 days, in milliseconds. */
export const PLAYLIST_IMPORT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * How often the background purge runs: hourly. The retention limit is 30 days and
 * {@link PLAYLIST_IMPORT_TTL_MS} is exactly that, so the purge interval is the most any
 * import can outlive it by; an hour keeps that overshoot negligible.
 */
export const PLAYLIST_IMPORT_PURGE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * How many imports the whole deployment makes in 24 hours unless `PLAYLIST_IMPORT_DAILY_LIMIT`
 * says otherwise.
 *
 * An import reads at most 500 videos, 50 per call: 10 `playlistItems.list` and 10
 * `videos.list` calls at one quota unit each, so 20 units at worst. YouTube's default
 * allowance is 10,000 units a day; 400 worst-case imports spend 8,000 of them and leave room
 * for retries. Raise it with the environment variable once the project's quota is raised.
 */
export const DEFAULT_PLAYLIST_IMPORT_DAILY_LIMIT = 400;

const DAY_MS = 24 * 60 * 60 * 1000;

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Imports a YouTube playlist's playable videos and reads the import back.
 *
 * Implements core's `IPlaylistImportService` and is held to its shared and
 * server-only conformance suites. It throws core's domain errors; the
 * controller maps them to HTTP.
 *
 * ## Expired imports are deleted, not just hidden
 *
 * {@link PlaylistImportsService.purgeExpired} exists to satisfy YouTube's rule
 * that API data must not be stored for more than 30 days (RFC-0001, docs/rfcs/0001-tubeguessr-game-design.md).
 * Reading an expired import as not found is not enough: the titles, channel
 * names and thumbnail URLs would stay in Postgres. The purge runs once at start-up (a
 * deployment restarted less often than the interval would otherwise carry expired rows),
 * at the start of every `importPlaylist` (the write-path sweep this backend uses elsewhere,
 * e.g. `MfaChallengeService`) and on an hourly timer, so a deployment that
 * stops importing still deletes. No scheduling dependency: a plain `setInterval`,
 * unreferenced so it never keeps the process alive.
 */
@Injectable()
export class PlaylistImportsService
implements IPlaylistImportService, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PlaylistImportsService.name);

  private purgeTimer: NodeJS.Timeout | undefined;

  private readonly dailyLimit: number;

  public constructor(
    @InjectRepository(PlaylistImportRecord)
    private readonly imports: Repository<PlaylistImportRecord>,
    @InjectRepository(PlaylistVideoRecord)
    private readonly videos: Repository<PlaylistVideoRecord>,
    private readonly dataSource: DataSource,
    @Inject(YOUTUBE_CATALOG) private readonly catalog: IYouTubeCatalog,
    config: ConfigService,
  ) {
    const configured = Number(config.get<string>('PLAYLIST_IMPORT_DAILY_LIMIT'));
    this.dailyLimit = Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_PLAYLIST_IMPORT_DAILY_LIMIT;
  }

  /**
   * Purges once now, then hourly. The start-up run is not awaited and its failure only
   * logs: a database that is briefly unavailable must not stop the application booting.
   */
  public onModuleInit(): void {
    const purge = (): void => {
      this.purgeExpired().catch((error: unknown) => {
        this.logger.error('Purging expired playlist imports failed', error);
      });
    };
    purge();
    this.purgeTimer = setInterval(purge, PLAYLIST_IMPORT_PURGE_INTERVAL_MS);
    this.purgeTimer.unref();
  }

  /** Stops the background purge. */
  public onModuleDestroy(): void {
    if (this.purgeTimer !== undefined) clearInterval(this.purgeTimer);
  }

  /**
   * Deletes every import past `expiresAt`, with its videos, so YouTube API data
   * is not kept beyond 30 days (RFC-0001, docs/rfcs/0001-tubeguessr-game-design.md). The videos are deleted
   * explicitly as well as by the foreign key's cascade, so the purge does not
   * depend on the cascade being present.
   *
   * @returns how many imports were deleted
   */
  public async purgeExpired(): Promise<number> {
    const expired = await this.imports.find({
      where: { expiresAt: LessThanOrEqual(new Date()) },
    });
    if (expired.length < 1) return 0;
    await this.dataSource.transaction(async (manager) => {
      for (const row of expired) {
        await manager.delete(PlaylistVideoRecord, { importId: row.id });
        await manager.delete(PlaylistImportRecord, { id: row.id });
      }
    });
    return expired.length;
  }

  /**
   * Fetches a playlist through the YouTube catalog port and stores its
   * playable videos, deduplicated by video ID (first occurrence wins), for 30
   * days.
   *
   * @param input - the pasted link or bare playlist ID
   * @returns the stored import
   * @throws InvalidPlaylistLinkError when the link is not a YouTube playlist
   * @throws PlaylistImportDailyLimitReachedError when the deployment has made its daily
   * limit of imports (`PLAYLIST_IMPORT_DAILY_LIMIT`) in the last 24 hours, counted across
   * every caller; YouTube is not called
   * @throws PlaylistHasNoPlayableVideosError when nothing playable remains
   * @throws PlaylistNotFoundOrPrivateError when YouTube has no readable playlist under that id (from the catalog)
   * @throws BadGatewayException when YouTube cannot be reached (from the catalog)
   */
  public async importPlaylist(input: ImportPlaylistInput): Promise<PlaylistImport> {
    const sourcePlaylistId = parsePlaylistLink(input.playlistLink);
    // Cleanup must never fail the caller's import; the timer path logs the
    // same failure and carries on.
    try {
      await this.purgeExpired();
    } catch (error) {
      this.logger.error('Purging expired playlist imports failed', error);
    }
    // Counted from the stored rows, which the purge keeps for 30 days: the last 24 hours
    // are always there. A rolling window rather than YouTube's own midnight-Pacific reset,
    // which only makes it stricter. Two imports racing past the count can both go ahead;
    // the limit leaves enough of the quota unspent for that.
    const recent = await this.imports.count({
      where: { createdAt: MoreThan(new Date(Date.now() - DAY_MS)) },
    });
    if (recent >= this.dailyLimit) throw new PlaylistImportDailyLimitReachedError(this.dailyLimit);
    const listed = await this.catalog.listPlaylistVideos(sourcePlaylistId);

    const seen = new Set<string>();
    const playable = listed.filter((video) => {
      if (!video.playable || seen.has(video.videoId)) return false;
      seen.add(video.videoId);
      return true;
    });
    if (playable.length < 1) throw new PlaylistHasNoPlayableVideosError(sourcePlaylistId);

    const createdAt = new Date();
    const importRow: PlaylistImportRecord = {
      id: randomUUID(),
      sourcePlaylistId,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + PLAYLIST_IMPORT_TTL_MS),
    };
    const videoRows: PlaylistVideoRecord[] = playable.map((video, position) => ({
      id: randomUUID(),
      importId: importRow.id,
      position,
      videoId: video.videoId,
      title: video.title,
      channelId: video.channelId,
      channelTitle: video.channelTitle,
      thumbnailUrl: video.thumbnailUrl,
      madeForKids: video.madeForKids,
    }));

    await this.dataSource.transaction(async (manager) => {
      await manager.insert(PlaylistImportRecord, importRow);
      for (const row of videoRows) await manager.insert(PlaylistVideoRecord, row);
    });

    return this.toEntity(importRow, videoRows);
  }

  /**
   * Reads an import by id. An expired import reads as not found, as does an id
   * that is not a UUID (it can match nothing, and must not reach the database
   * as a malformed value).
   *
   * @param id - the import id
   * @returns the import with its videos in playlist order
   * @throws PlaylistImportNotFoundError when unknown or past `expiresAt`
   */
  public async getImport(id: PlaylistImportId): Promise<PlaylistImport> {
    if (!UUID_SHAPE.test(id)) throw new PlaylistImportNotFoundError(id);
    const importRow = await this.imports.findOne({ where: { id } });
    if (importRow === null || importRow.expiresAt.getTime() <= Date.now()) {
      throw new PlaylistImportNotFoundError(id);
    }
    const videoRows = await this.videos.find({
      where: { importId: id },
      order: { position: 'ASC' },
    });
    return this.toEntity(importRow, videoRows);
  }

  private toEntity(
    importRow: PlaylistImportRecord,
    videoRows: PlaylistVideoRecord[],
  ): PlaylistImport {
    return new PlaylistImport({
      id: importRow.id as PlaylistImportId,
      sourcePlaylistId: importRow.sourcePlaylistId,
      createdAt: importRow.createdAt,
      expiresAt: importRow.expiresAt,
      videos: videoRows.map((row) => new PlaylistVideo({
        videoId: row.videoId,
        title: row.title,
        channelId: row.channelId,
        channelTitle: row.channelTitle,
        thumbnailUrl: row.thumbnailUrl,
        madeForKids: row.madeForKids,
      })),
    });
  }
}
