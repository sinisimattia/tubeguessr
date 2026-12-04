import { BadGatewayException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { PlaylistNotFoundOrPrivateError } from '@tubeguessr/core/playlists/errors';
import { YouTubeDataApiCatalog } from '../adapters/YouTubeDataApiCatalog';

const config = { getOrThrow: jest.fn(() => 'test-key') } as unknown as ConfigService;

function json(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as unknown as Response;
}

const thumb = (name: string) => ({ url: `https://i.ytimg.com/vi/x/${name}.jpg`, width: 1, height: 1 });

describe('YouTubeDataApiCatalog', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => jest.restoreAllMocks());

  function stubTwoPages(): void {
    fetchMock.mockImplementation(async (input: unknown) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/playlistItems')) {
        return url.searchParams.get('pageToken') === 'PAGE2'
          ? json({ items: [{ contentDetails: { videoId: 'vidC' } }] })
          : json({
              nextPageToken: 'PAGE2',
              items: [{ contentDetails: { videoId: 'vidA' } }, { contentDetails: { videoId: 'vidB' } }],
            });
      }
      return json({
        items: [
          {
            id: 'vidA',
            snippet: {
              title: 'A', channelId: 'c1', channelTitle: 'Chan 1',
              thumbnails: { default: thumb('default'), high: thumb('hqdefault'), maxres: thumb('maxresdefault') },
            },
            status: { embeddable: true, privacyStatus: 'public', madeForKids: true },
          },
          {
            id: 'vidB',
            snippet: {
              title: 'B', channelId: 'c1', channelTitle: 'Chan 1',
              thumbnails: { default: thumb('default'), medium: thumb('mqdefault'), high: thumb('hqdefault') },
            },
            status: { embeddable: true, privacyStatus: 'private', madeForKids: false },
          },
          {
            id: 'vidC',
            snippet: {
              title: 'C', channelId: 'c2', channelTitle: 'Chan 2',
              thumbnails: { default: thumb('default'), standard: thumb('sddefault') },
            },
            status: { embeddable: false, privacyStatus: 'public', madeForKids: false },
          },
        ],
      });
    });
  }

  it('follows playlistItems pagination, then hydrates through videos.list', async () => {
    stubTwoPages();
    const videos = await new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx');

    expect(videos.map((v) => v.videoId)).toEqual(['vidA', 'vidB', 'vidC']);
    const urls = fetchMock.mock.calls.map((c) => new URL(String(c[0])));
    const items = urls.filter((u) => u.pathname.endsWith('/playlistItems'));
    expect(items).toHaveLength(2);
    expect(items[0].searchParams.get('part')).toBe('contentDetails');
    expect(items[0].searchParams.get('maxResults')).toBe('50');
    expect(items[0].searchParams.get('playlistId')).toBe('PLx');
    expect(items[0].searchParams.get('key')).toBe('test-key');
    expect(items[1].searchParams.get('pageToken')).toBe('PAGE2');
    const vids = urls.filter((u) => u.pathname.endsWith('/videos'));
    expect(vids).toHaveLength(1);
    expect(vids[0].searchParams.get('part')).toBe('snippet,status');
    expect(vids[0].searchParams.get('id')).toBe('vidA,vidB,vidC');
  });

  it('picks the largest documented thumbnail, falling back when maxres is absent', async () => {
    stubTwoPages();
    const videos = await new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx');
    expect(videos.map((v) => v.thumbnailUrl)).toEqual([
      'https://i.ytimg.com/vi/x/maxresdefault.jpg',
      'https://i.ytimg.com/vi/x/hqdefault.jpg',
      'https://i.ytimg.com/vi/x/sddefault.jpg',
    ]);
  });

  it('marks playable = embeddable and not private; carries madeForKids', async () => {
    stubTwoPages();
    const videos = await new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx');
    expect(videos.map((v) => v.playable)).toEqual([true, false, false]);
    expect(videos.map((v) => v.madeForKids)).toEqual([true, false, false]);
    expect(videos[0]).toMatchObject({ title: 'A', channelId: 'c1', channelTitle: 'Chan 1' });
  });

  it.each([
    ['thumbnail', { thumbnails: {} }],
    ['title', { title: '' }],
    ['channelId', { channelId: '' }],
    ['channelTitle', { channelTitle: '' }],
  ])('marks an otherwise playable video unplayable when its %s is missing', async (_field, override) => {
    fetchMock.mockImplementation(async (input: unknown) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/playlistItems')) {
        return json({ items: [{ contentDetails: { videoId: 'vidX' } }] });
      }
      return json({
        items: [{
          id: 'vidX',
          snippet: {
            title: 'T', channelId: 'c1', channelTitle: 'Chan',
            thumbnails: { default: thumb('default') },
            ...override,
          },
          status: { embeddable: true, privacyStatus: 'public', madeForKids: false },
        }],
      });
    });
    const [video] = await new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx');
    expect(video.playable).toBe(false);
  });

  it('stops at 500 videos', async () => {
    fetchMock.mockImplementation(async (input: unknown) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/playlistItems')) {
        const page = Number(url.searchParams.get('pageToken') ?? 0);
        return json({
          nextPageToken: String(page + 1),
          items: Array.from({ length: 50 }, (_, i) => ({ contentDetails: { videoId: `v${page * 50 + i}` } })),
        });
      }
      const ids = (url.searchParams.get('id') ?? '').split(',');
      return json({
        items: ids.map((id) => ({
          id,
          snippet: { title: id, channelId: 'c', channelTitle: 'C', thumbnails: { default: thumb('default') } },
          status: { embeddable: true, privacyStatus: 'public', madeForKids: false },
        })),
      });
    });
    const videos = await new YouTubeDataApiCatalog(config).listPlaylistVideos('PLbig');
    expect(videos).toHaveLength(500);
    const idCalls = fetchMock.mock.calls
      .map((c) => new URL(String(c[0])))
      .filter((u) => u.pathname.endsWith('/videos'));
    expect(idCalls).toHaveLength(10);
  });

  it('maps a 404 playlistNotFound on playlistItems to PlaylistNotFoundOrPrivateError', async () => {
    fetchMock.mockResolvedValue(
      json({ error: { code: 404, errors: [{ reason: 'playlistNotFound' }] } }, false, 404),
    );
    await expect(new YouTubeDataApiCatalog(config).listPlaylistVideos('WL')).rejects.toBeInstanceOf(
      PlaylistNotFoundOrPrivateError,
    );
  });

  it('maps a 403 playlistItemsNotAccessible to PlaylistNotFoundOrPrivateError', async () => {
    fetchMock.mockResolvedValue(
      json({ error: { code: 403, errors: [{ reason: 'playlistItemsNotAccessible' }] } }, false, 403),
    );
    await expect(new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx')).rejects.toBeInstanceOf(
      PlaylistNotFoundOrPrivateError,
    );
  });

  it('keeps a 403 quotaExceeded as a 502 outage', async () => {
    fetchMock.mockResolvedValue(
      json({ error: { code: 403, errors: [{ reason: 'quotaExceeded' }] } }, false, 403),
    );
    await expect(new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('keeps a 5xx on playlistItems as a 502 outage', async () => {
    fetchMock.mockResolvedValue(json({}, false, 503));
    await expect(new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('maps a non-2xx response to BadGatewayException errors.youtube.unavailable', async () => {
    fetchMock.mockResolvedValue(json({ error: {} }, false, 403));
    const attempt = new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx');
    await expect(attempt).rejects.toBeInstanceOf(BadGatewayException);
    await expect(attempt).rejects.toMatchObject({
      response: { messageKey: 'errors.youtube.unavailable' },
    });
  });

  it('maps a network failure the same way', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(new YouTubeDataApiCatalog(config).listPlaylistVideos('PLx')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });
});
