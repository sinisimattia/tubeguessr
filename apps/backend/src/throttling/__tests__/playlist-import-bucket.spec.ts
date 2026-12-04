import { ConfigService } from '@nestjs/config';
import { BUCKET_SUBJECT, buildBuckets, ThrottleSubject } from '../throttling.config';

describe('the playlistImport bucket', () => {
  it('allows 10 imports per hour by default, and refuses for the same hour', () => {
    expect(buildBuckets(new ConfigService({})).playlistImport).toEqual({
      limit: 10,
      ttl: 60 * 60 * 1000,
      blockDuration: 60 * 60 * 1000,
    });
  });

  it('is tunable from the environment', () => {
    const bucket = buildBuckets(new ConfigService({
      THROTTLE_PLAYLIST_IMPORT_LIMIT: '3',
      THROTTLE_PLAYLIST_IMPORT_WINDOW_MS: '1000',
    })).playlistImport;
    expect(bucket).toEqual({ limit: 3, ttl: 1000, blockDuration: 1000 });
  });

  it('counts against the same subject as sign-in', () => {
    expect(BUCKET_SUBJECT.playlistImport).toBe(ThrottleSubject.ADDRESS);
    expect(BUCKET_SUBJECT.playlistImport).toBe(BUCKET_SUBJECT.credential);
  });
});
