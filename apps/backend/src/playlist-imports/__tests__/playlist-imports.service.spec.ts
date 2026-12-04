import {
  InvalidPlaylistLinkError,
  PlaylistHasNoPlayableVideosError,
  PlaylistImportNotFoundError,
} from '@tubeguessr/core/playlists/errors';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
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
});
