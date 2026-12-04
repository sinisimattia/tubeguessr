import { Logger } from '@nestjs/common';
import {
  InvalidPlaylistLinkError,
  PlaylistImportDailyLimitReachedError,
  PlaylistHasNoPlayableVideosError,
  PlaylistImportNotFoundError,
} from '@tubeguessr/core/playlists/errors';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import {
  DEFAULT_PLAYLIST_IMPORT_DAILY_LIMIT,
  PLAYLIST_IMPORT_PURGE_INTERVAL_MS,
} from '../playlist-imports.service';
import { PlaylistImportRecord } from '../playlist-import-record.entity';
import { PlaylistVideoRecord } from '../playlist-video-record.entity';
import {
  asPlaylistVideo,
  catalogVideo,
  makePlaylistImportsWorld,
} from './playlist-imports.test-world';

const LINK = 'https://www.youtube.com/playlist?list=PLservice000001';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

describe('PlaylistImportsService', () => {
  afterEach(() => jest.clearAllMocks());

  describe('importPlaylist', () => {
    it('stores only the playable videos, in playlist order, and returns them', async () => {
      const videos = [
        catalogVideo('aaaaaaaaaaa'),
        catalogVideo('bbbbbbbbbbb', { playable: false }),
        catalogVideo('ccccccccccc'),
      ];
      const { service, catalog, source } = makePlaylistImportsWorld(videos);

      const imported = await service.importPlaylist({ playlistLink: LINK });

      expect(catalog.requested).toEqual(['PLservice000001']);
      expect(imported.sourcePlaylistId).toBe('PLservice000001');
      expect(imported.videos.map((video) => video.toJSON())).toEqual([
        asPlaylistVideo(videos[0]),
        asPlaylistVideo(videos[2]),
      ]);
      expect(source.all(PlaylistVideoRecord).map((row) => [row.videoId, row.position])).toEqual([
        ['aaaaaaaaaaa', 0],
        ['ccccccccccc', 1],
      ]);
    });

    it('expires thirty days after it was created', async () => {
      const { service, source } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);

      const imported = await service.importPlaylist({ playlistLink: LINK });

      expect(imported.expiresAt.getTime() - imported.createdAt.getTime()).toBe(THIRTY_DAYS_MS);
      const [row] = source.all(PlaylistImportRecord);
      expect((row.expiresAt as Date).getTime() - (row.createdAt as Date).getTime())
        .toBe(THIRTY_DAYS_MS);
    });

    it('keeps the first occurrence when a playlist lists a video twice', async () => {
      const first = catalogVideo('aaaaaaaaaaa', { title: 'first listing' });
      const duplicate = catalogVideo('aaaaaaaaaaa', { title: 'second listing' });
      const other = catalogVideo('bbbbbbbbbbb');
      const { service, source } = makePlaylistImportsWorld([first, other, duplicate]);

      const imported = await service.importPlaylist({ playlistLink: LINK });

      expect(imported.videos.map((video) => video.videoId)).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb']);
      expect(imported.videos[0].title).toBe('first listing');
      expect(source.all(PlaylistVideoRecord)).toHaveLength(2);
    });

    it('rejects a link that is not a playlist, without calling YouTube', async () => {
      const { service, catalog } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);

      await expect(service.importPlaylist({ playlistLink: 'https://example.com/?list=nope' }))
        .rejects.toBeInstanceOf(InvalidPlaylistLinkError);
      expect(catalog.requested).toEqual([]);
    });

    it('rejects a playlist whose videos are all unplayable and stores nothing', async () => {
      const { service, source } = makePlaylistImportsWorld([
        catalogVideo('aaaaaaaaaaa', { playable: false }),
        catalogVideo('bbbbbbbbbbb', { playable: false }),
      ]);

      await expect(service.importPlaylist({ playlistLink: LINK }))
        .rejects.toBeInstanceOf(PlaylistHasNoPlayableVideosError);
      expect(source.all(PlaylistImportRecord)).toHaveLength(0);
      expect(source.all(PlaylistVideoRecord)).toHaveLength(0);
    });

    it('rejects an empty playlist', async () => {
      const { service } = makePlaylistImportsWorld([]);

      await expect(service.importPlaylist({ playlistLink: LINK }))
        .rejects.toBeInstanceOf(PlaylistHasNoPlayableVideosError);
    });
  });

  describe('getImport', () => {
    it('reads back what was imported', async () => {
      const { service } = makePlaylistImportsWorld([
        catalogVideo('aaaaaaaaaaa'),
        catalogVideo('bbbbbbbbbbb'),
      ]);
      const imported = await service.importPlaylist({ playlistLink: LINK });

      const fetched = await service.getImport(imported.id);

      expect(fetched.toJSON()).toEqual(imported.toJSON());
    });

    it('reads as not found after expiresAt', async () => {
      const { service, expireAll } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      const imported = await service.importPlaylist({ playlistLink: LINK });

      expireAll();

      await expect(service.getImport(imported.id))
        .rejects.toBeInstanceOf(PlaylistImportNotFoundError);
    });

    it('reads as not found for an id nobody was issued', async () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);

      await expect(service.getImport('00000000-0000-4000-8000-000000000000' as PlaylistImportId))
        .rejects.toBeInstanceOf(PlaylistImportNotFoundError);
    });

    it('reads a string that is not a UUID as not found, never as a database error', async () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);

      await expect(service.getImport('no-such-import' as PlaylistImportId))
        .rejects.toBeInstanceOf(PlaylistImportNotFoundError);
    });
  });

  describe('background purge', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('runs hourly, well inside the margin the 30-day limit leaves', () => {
      expect(PLAYLIST_IMPORT_PURGE_INTERVAL_MS).toBe(60 * 60 * 1000);
    });

    it('purges once at start-up, not a full interval after boot', () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      const purge = jest.spyOn(service, 'purgeExpired').mockResolvedValue(0);

      service.onModuleInit();

      expect(purge).toHaveBeenCalledTimes(1);
      service.onModuleDestroy();
    });

    it('purges again on every interval', () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      const purge = jest.spyOn(service, 'purgeExpired').mockResolvedValue(0);

      service.onModuleInit();
      jest.advanceTimersByTime(PLAYLIST_IMPORT_PURGE_INTERVAL_MS - 1);
      expect(purge).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(1);
      expect(purge).toHaveBeenCalledTimes(2);
      jest.advanceTimersByTime(PLAYLIST_IMPORT_PURGE_INTERVAL_MS * 2);
      expect(purge).toHaveBeenCalledTimes(4);
      service.onModuleDestroy();
    });

    it('does not stop the application from starting when the start-up purge fails', async () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      jest.spyOn(service, 'purgeExpired').mockRejectedValue(new Error('database unavailable'));
      const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      expect(() => service.onModuleInit()).not.toThrow();
      await Promise.resolve();
      await Promise.resolve();

      expect(logged).toHaveBeenCalled();
      service.onModuleDestroy();
      logged.mockRestore();
    });

    it('stops purging once destroyed', () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      const purge = jest.spyOn(service, 'purgeExpired').mockResolvedValue(0);
      service.onModuleInit();
      service.onModuleDestroy();

      jest.advanceTimersByTime(PLAYLIST_IMPORT_PURGE_INTERVAL_MS * 3);

      expect(purge).toHaveBeenCalledTimes(1);
    });
  });

  describe('purgeExpired (YouTube 30-day storage limit)', () => {
    it('deletes an expired import and its videos and keeps an unexpired one', async () => {
      const { service, source, catalog, expireAll } = makePlaylistImportsWorld([
        catalogVideo('aaaaaaaaaaa'),
        catalogVideo('bbbbbbbbbbb'),
      ]);
      const expired = await service.importPlaylist({ playlistLink: LINK });
      expireAll();
      catalog.videos = [catalogVideo('ccccccccccc')];
      // importPlaylist itself purges first, so use the method directly below
      // by seeding the survivor rather than importing it.
      source.seed(PlaylistImportRecord, [{
        id: 'survivor',
        sourcePlaylistId: 'PLsurvivor0001',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 1000 * 60),
      }]);
      source.seed(PlaylistVideoRecord, [{
        id: 'survivor-video', importId: 'survivor', position: 0, videoId: 'ccccccccccc',
        title: 't', channelId: 'c', channelTitle: 'ct', thumbnailUrl: 'u', madeForKids: false,
      }]);

      await service.purgeExpired();

      expect(source.all(PlaylistImportRecord).map((row) => row.id)).toEqual(['survivor']);
      expect(source.all(PlaylistVideoRecord).map((row) => row.importId)).toEqual(['survivor']);
      expect(source.all(PlaylistImportRecord).some((row) => row.id === expired.id)).toBe(false);
    });

    it('runs at the start of every importPlaylist call', async () => {
      const { service, source, expireAll } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      const first = await service.importPlaylist({ playlistLink: LINK });
      expireAll();

      const second = await service.importPlaylist({ playlistLink: LINK });

      expect(source.all(PlaylistImportRecord).map((row) => row.id)).toEqual([second.id]);
      expect(source.all(PlaylistVideoRecord).every((row) => row.importId === second.id)).toBe(true);
      expect(first.id).not.toBe(second.id);
    });

    it('still imports when the purge throws', async () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      jest.spyOn(service, 'purgeExpired').mockRejectedValue(new Error('database unavailable'));

      const imported = await service.importPlaylist({ playlistLink: LINK });

      expect(imported.videos).toHaveLength(1);
    });

    it('does not purge for a link that is not a playlist', async () => {
      const { service } = makePlaylistImportsWorld([catalogVideo('aaaaaaaaaaa')]);
      const purge = jest.spyOn(service, 'purgeExpired');

      await expect(service.importPlaylist({ playlistLink: 'https://example.com/?list=nope' }))
        .rejects.toBeInstanceOf(InvalidPlaylistLinkError);
      expect(purge).not.toHaveBeenCalled();
    });
  });

  describe('the daily limit', () => {
    const DAY_MS = 24 * 60 * 60 * 1000;

    it('refuses once the deployment has imported its limit in 24 hours, without calling YouTube', async () => {
      const { service, catalog, source } = makePlaylistImportsWorld(
        [catalogVideo('aaaaaaaaaaa')],
        { PLAYLIST_IMPORT_DAILY_LIMIT: '2' },
      );
      await service.importPlaylist({ playlistLink: LINK });
      await service.importPlaylist({ playlistLink: LINK });

      await expect(service.importPlaylist({ playlistLink: LINK }))
        .rejects.toBeInstanceOf(PlaylistImportDailyLimitReachedError);
      expect(catalog.requested).toHaveLength(2);
      expect(source.all(PlaylistImportRecord)).toHaveLength(2);
    });

    it('counts only the last 24 hours', async () => {
      const { service, source } = makePlaylistImportsWorld(
        [catalogVideo('aaaaaaaaaaa')],
        { PLAYLIST_IMPORT_DAILY_LIMIT: '1' },
      );
      await service.importPlaylist({ playlistLink: LINK });
      const [row] = source.all(PlaylistImportRecord);
      row.createdAt = new Date(Date.now() - DAY_MS - 1000);

      await expect(service.importPlaylist({ playlistLink: LINK })).resolves.toBeDefined();
    });

    it('defaults to a limit a worst-case import cannot push past YouTube\'s default daily quota', () => {
      // 500 videos at most, 50 per page: 10 `playlistItems.list` and 10 `videos.list` calls,
      // one unit each, against a default quota of 10,000 units a day.
      const worstCaseUnitsPerImport = 20;
      expect(DEFAULT_PLAYLIST_IMPORT_DAILY_LIMIT * worstCaseUnitsPerImport)
        .toBeLessThanOrEqual(10_000);
    });

    it('ignores a limit that is not a positive number', async () => {
      const { service } = makePlaylistImportsWorld(
        [catalogVideo('aaaaaaaaaaa')],
        { PLAYLIST_IMPORT_DAILY_LIMIT: 'zero' },
      );

      await expect(service.importPlaylist({ playlistLink: LINK })).resolves.toBeDefined();
    });
  });
});
