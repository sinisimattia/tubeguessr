import { ConfigService } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { ThrottlerStorage } from '@nestjs/throttler';
import request from 'supertest';
import { DataSource, type ObjectLiteral, type Repository } from 'typeorm';
import { GLOBAL_PROVIDERS, I18N } from '../../app.module';
import { AuditService } from '../../audit/audit.service';
import { FakeDataSource, meteredThrottling } from '../../common/testing';
import { ForgeThrottlerGuard } from '../../throttling/forge-throttler.guard';
import { ThrottleSubject } from '../../throttling/throttling.config';
import { YOUTUBE_CATALOG } from '../../youtube';
import { PlaylistImportRecord } from '../playlist-import-record.entity';
import { PlaylistImportsController } from '../playlist-imports.controller';
import { PlaylistImportsService } from '../playlist-imports.service';
import { PlaylistVideoRecord } from '../playlist-video-record.entity';
import {
  StubYouTubeCatalog,
  catalogVideo,
  configWith,
} from './playlist-imports.test-world';

/** Counts in memory as the library's contract says a store must (see D16). */
class CountingStorage implements ThrottlerStorage {
  private readonly hits = new Map<string, number>();

  public async increment(
    key: string,
    _ttl: number,
    limit: number,
    blockDuration: number,
  ): ReturnType<ThrottlerStorage['increment']> {
    const hits = (this.hits.get(key) ?? 0) + 1;
    const blocked = hits > limit;
    this.hits.set(key, Math.min(hits, limit + 1));
    return {
      totalHits: hits,
      timeToExpire: Math.ceil(blockDuration / 1000),
      isBlocked: blocked,
      timeToBlockExpire: blocked ? Math.ceil(blockDuration / 1000) : 0,
    };
  }
}

const LINK = 'https://www.youtube.com/playlist?list=PLthrottle0001';

describe('CLIENT_ADDRESS subject', () => {
  it('reads the address Express reports', () => {
    expect(ForgeThrottlerGuard.subjectOf(ThrottleSubject.CLIENT_ADDRESS, { ip: '203.0.113.7' }))
      .toBe('client:203.0.113.7');
  });

  it('falls back to the shared malformed subject when there is no address', () => {
    expect(ForgeThrottlerGuard.subjectOf(ThrottleSubject.CLIENT_ADDRESS, {}))
      .toBe(ForgeThrottlerGuard.MALFORMED);
    expect(ForgeThrottlerGuard.subjectOf(ThrottleSubject.CLIENT_ADDRESS, { ip: '' }))
      .toBe(ForgeThrottlerGuard.MALFORMED);
  });
});

describe('POST /playlist-imports throttling', () => {
  let app: INestApplication;

  const repo = <T extends ObjectLiteral>(source: FakeDataSource, entity: { name: string }) =>
    source.getRepository(entity) as unknown as Repository<T>;

  beforeEach(async () => {
    const source = new FakeDataSource();
    const moduleRef = await Test.createTestingModule({
      imports: [I18N, meteredThrottling(new CountingStorage())],
      controllers: [PlaylistImportsController],
      providers: [
        ...GLOBAL_PROVIDERS,
        { provide: AuditService, useValue: {} },
        PlaylistImportsService,
        { provide: ConfigService, useValue: configWith() },
        { provide: DataSource, useValue: source },
        { provide: YOUTUBE_CATALOG, useValue: new StubYouTubeCatalog([catalogVideo('aaaaaaaaaaa')]) },
        {
          provide: getRepositoryToken(PlaylistImportRecord),
          useValue: repo<PlaylistImportRecord>(source, PlaylistImportRecord),
        },
        {
          provide: getRepositoryToken(PlaylistVideoRecord),
          useValue: repo<PlaylistVideoRecord>(source, PlaylistVideoRecord),
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    // `req.ip` honours `trust proxy`, so the address can be chosen per request.
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const importFrom = (address: string) =>
    request(app.getHttpServer())
      .post('/playlist-imports')
      .set('X-Forwarded-For', address)
      .send({ playlistLink: LINK });

  it('refuses the 11th request from one address and still serves another', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await importFrom('198.51.100.1').expect(201);
    }

    const refused = await importFrom('198.51.100.1').expect(429);
    expect(refused.body.code).toBe('TOO_MANY_ATTEMPTS');

    await importFrom('198.51.100.2').expect(201);
  });
});
