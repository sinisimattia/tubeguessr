import { describe, expect, it } from 'vitest';
import { makePlaylistImportJSON } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import type { ApiClient, ApiRequest } from '~/types';
import { getPlaylistImport, postPlaylistImport } from '../playlistImport.fetchers';

/** A transport that records what it was asked and answers with `answer`. */
function recording(answer: unknown): { client: ApiClient; requests: ApiRequest[] } {
  const requests: ApiRequest[] = [];
  const client: ApiClient = async <T>(request: ApiRequest): Promise<T> => {
    requests.push(request);
    return answer as T;
  };
  return { client, requests };
}

describe('playlist import fetchers', () => {
  it('posts the link to /playlist-imports and returns the body as it came', async () => {
    const wire = makePlaylistImportJSON();
    const { client, requests } = recording(wire);

    const result = await postPlaylistImport(client, 'https://www.youtube.com/playlist?list=PLfixture0001');

    expect(result).toBe(wire);
    expect(requests).toEqual([{
      method: 'POST',
      path: '/playlist-imports',
      body: { playlistLink: 'https://www.youtube.com/playlist?list=PLfixture0001' },
    }]);
  });

  it('reads an import back by id', async () => {
    const wire = makePlaylistImportJSON();
    const { client, requests } = recording(wire);

    const result = await getPlaylistImport(client, 'import-1' as PlaylistImportId);

    expect(result).toBe(wire);
    expect(requests).toEqual([{ method: 'GET', path: '/playlist-imports/import-1' }]);
  });
});
