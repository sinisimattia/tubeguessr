import { ConfigService } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource, type ObjectLiteral, type Repository } from 'typeorm';
import { GLOBAL_PROVIDERS, I18N } from '../../app.module';
import { AuditService } from '../../audit/audit.service';
import { FakeDataSource, UNMETERED_THROTTLING } from '../../common/testing';
import { YOUTUBE_CATALOG } from '../../youtube';
import { PlaylistImportsController } from '../playlist-imports.controller';
import { PlaylistImportRecord } from '../playlist-import-record.entity';
import { PlaylistImportsService } from '../playlist-imports.service';
import { PlaylistVideoRecord } from '../playlist-video-record.entity';
import {
  StubYouTubeCatalog,
  catalogVideo,
  configWith,
} from './playlist-imports.test-world';

const LINK = 'https://www.youtube.com/playlist?list=PLcontroller0001';

describe('PlaylistImportsController', () => {
  let app: INestApplication;
  let source: FakeDataSource;
  let catalog: StubYouTubeCatalog;

  const repo = <T extends ObjectLiteral>(entity: { name: string }): Repository<T> =>
    source.getRepository(entity) as unknown as Repository<T>;

  beforeEach(async () => {
    source = new FakeDataSource();
    catalog = new StubYouTubeCatalog([
      catalogVideo('aaaaaaaaaaa'),
      catalogVideo('bbbbbbbbbbb', { playable: false }),
      catalogVideo('ccccccccccc', { madeForKids: true }),
    ]);

    const moduleRef = await Test.createTestingModule({
      imports: [I18N, UNMETERED_THROTTLING],
      controllers: [PlaylistImportsController],
      providers: [
        // THE SHIPPED ARRAY, so the statuses and bodies are the real ones. Both
        // routes are @Public(), so no strategy is needed to get past the guard.
        ...GLOBAL_PROVIDERS,
        // Only `PlatformAdminOverrideInterceptor` (in GLOBAL_PROVIDERS) injects it,
        // and it does nothing unless `PlatformAdminGuard` marked the request.
        { provide: AuditService, useValue: {} },
        PlaylistImportsService,
        { provide: ConfigService, useValue: configWith() },
        { provide: DataSource, useValue: source },
        { provide: YOUTUBE_CATALOG, useValue: catalog },
        {
          provide: getRepositoryToken(PlaylistImportRecord),
          useValue: repo<PlaylistImportRecord>(PlaylistImportRecord),
        },
        {
          provide: getRepositoryToken(PlaylistVideoRecord),
          useValue: repo<PlaylistVideoRecord>(PlaylistVideoRecord),
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.clearAllMocks();
  });

  describe('POST /playlist-imports', () => {
    it('answers 201 with the import, playable videos only, thumbnails included, with no credential', async () => {
      const response = await request(app.getHttpServer())
        .post('/playlist-imports')
        .send({ playlistLink: LINK })
        .expect(201);

      expect(response.body).toMatchObject({ sourcePlaylistId: 'PLcontroller0001' });
      expect(response.body.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(response.body.videos.map((video: { videoId: string }) => video.videoId))
        .toEqual(['aaaaaaaaaaa', 'ccccccccccc']);
      expect(response.body.videos[0].thumbnailUrl).toBe('https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg');
      expect(response.body.videos[0]).not.toHaveProperty('playable');
    });

    it('answers 400 errors.playlist_imports.invalid_link, translated, for a link that is not a playlist', async () => {
      const response = await request(app.getHttpServer())
        .post('/playlist-imports')
        .send({ playlistLink: 'https://example.com/?list=nope' })
        .expect(400);

      expect(response.body.message).toBe(
        'That is not a YouTube playlist link. Paste a link containing list=… or a playlist ID',
      );
    });

    it('answers 422 errors.playlist_imports.no_playable_videos when nothing is playable', async () => {
      catalog.videos = [catalogVideo('aaaaaaaaaaa', { playable: false })];

      const response = await request(app.getHttpServer())
        .post('/playlist-imports')
        .send({ playlistLink: LINK })
        .expect(422);

      expect(response.body.message).toBe('That playlist has no videos that can be played in a game');
    });

    it('answers 400 for a missing or non-string playlistLink, and for an undeclared field', async () => {
      await request(app.getHttpServer()).post('/playlist-imports').send({}).expect(400);
      await request(app.getHttpServer()).post('/playlist-imports').send({ playlistLink: 5 }).expect(400);
      await request(app.getHttpServer())
        .post('/playlist-imports')
        .send({ playlistLink: LINK, extra: true })
        .expect(400);
    });
  });

  describe('GET /playlist-imports/:importId', () => {
    it('answers 200 with the same body the import answered, with no credential', async () => {
      const created = await request(app.getHttpServer())
        .post('/playlist-imports')
        .send({ playlistLink: LINK })
        .expect(201);

      const response = await request(app.getHttpServer())
        .get(`/playlist-imports/${created.body.id}`)
        .expect(200);

      expect(response.body).toEqual(created.body);
    });

    it('answers 404 for an unknown id', async () => {
      const response = await request(app.getHttpServer())
        .get('/playlist-imports/00000000-0000-4000-8000-000000000000')
        .expect(404);

      expect(response.body.message).toBe('That playlist import was not found or has expired');
    });

    it('answers 404, not 400, for an id that is not a UUID', async () => {
      const response = await request(app.getHttpServer())
        .get('/playlist-imports/not-a-uuid')
        .expect(404);

      expect(response.body.message).toBe('That playlist import was not found or has expired');
    });

    it('answers 404 once the import has expired', async () => {
      const created = await request(app.getHttpServer())
        .post('/playlist-imports')
        .send({ playlistLink: LINK })
        .expect(201);
      for (const row of source.all(PlaylistImportRecord)) {
        row.expiresAt = new Date(Date.now() - 1000);
      }

      await request(app.getHttpServer()).get(`/playlist-imports/${created.body.id}`).expect(404);
    });
  });
});
