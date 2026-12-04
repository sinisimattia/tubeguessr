import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import { makePlaylistImportJSON } from '@tubeguessr/core/playlists/testing';
import { PlaylistImportSourceUnavailableError } from '../errors/PlaylistImportSourceUnavailableError';
import { HttpPlaylistImportSource } from '../HttpPlaylistImportSource';
import type { FetchFunction } from '../types/FetchFunction';

function respondingWith(status: number, body: unknown = {}): jest.MockedFunction<FetchFunction> {
  return jest.fn<ReturnType<FetchFunction>, Parameters<FetchFunction>>(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));
}

describe('HttpPlaylistImportSource', () => {
  it('reads an import from the backend and revives it as an entity', async () => {
    const fetchFunction = respondingWith(200, makePlaylistImportJSON({ id: 'abc' as never }));
    const source = new HttpPlaylistImportSource('http://backend:3000', fetchFunction);

    const playlistImport = await source.read('abc');

    expect(fetchFunction).toHaveBeenCalledWith(
      'http://backend:3000/playlist-imports/abc',
      expect.any(AbortSignal),
    );
    expect(playlistImport.id).toBe('abc');
    expect(playlistImport.channelCount).toBe(2);
  });

  it('encodes the id into the path', async () => {
    const fetchFunction = respondingWith(404);
    const source = new HttpPlaylistImportSource('http://backend:3000', fetchFunction);

    await expect(source.read('../health')).rejects.toBeInstanceOf(PlaylistImportNotFoundError);
    expect(fetchFunction).toHaveBeenCalledWith(
      'http://backend:3000/playlist-imports/..%2Fhealth',
      expect.any(AbortSignal),
    );
  });

  it('reads a 404 as not found', async () => {
    const source = new HttpPlaylistImportSource('http://backend:3000', respondingWith(404));
    await expect(source.read('gone')).rejects.toBeInstanceOf(PlaylistImportNotFoundError);
  });

  it('reads any other failure as the source being unavailable', async () => {
    const source = new HttpPlaylistImportSource('http://backend:3000', respondingWith(500));
    await expect(source.read('abc')).rejects.toBeInstanceOf(PlaylistImportSourceUnavailableError);
  });

  it('reads a network failure as the source being unavailable', async () => {
    const failing: FetchFunction = async () => {
      throw new Error('connect ECONNREFUSED');
    };
    const source = new HttpPlaylistImportSource('http://backend:3000', failing);
    await expect(source.read('abc')).rejects.toBeInstanceOf(PlaylistImportSourceUnavailableError);
  });

  it('reads an unreadable body as the source being unavailable', async () => {
    const source = new HttpPlaylistImportSource('http://backend:3000', respondingWith(200, { nope: 1 }));
    await expect(source.read('abc')).rejects.toBeInstanceOf(PlaylistImportSourceUnavailableError);
  });

  it('gives up on a backend that never answers', async () => {
    const neverAnswering: FetchFunction = (_url, signal) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const source = new HttpPlaylistImportSource('http://backend:3000', neverAnswering, 20);
    await expect(source.read('abc')).rejects.toBeInstanceOf(PlaylistImportSourceUnavailableError);
  });
});
