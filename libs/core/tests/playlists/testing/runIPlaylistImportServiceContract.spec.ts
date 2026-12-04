import {
  makePlaylistImportJSON,
  makePlaylistVideoJSON,
  runIPlaylistImportServiceContract,
  runIPlaylistImportServiceSecurityContract,
} from '@tubeguessr/core/playlists/testing';
import type { IPlaylistImportServiceSecurityContractDeps } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportJSON } from '@tubeguessr/core/playlists/types';
import { jestConformanceExpect } from '../../shared/testing/jestConformanceExpect';
import { InMemoryPlaylistImportService } from './InMemoryPlaylistImportService';

const PLAYLIST_ID = 'PLfixture12345';
const LINK = `https://www.youtube.com/playlist?list=${PLAYLIST_ID}`;

function template(): PlaylistImportJSON {
  return makePlaylistImportJSON({
    sourcePlaylistId: PLAYLIST_ID,
    videos: [
      makePlaylistVideoJSON({ videoId: 'v1', channelId: 'c1' }),
      makePlaylistVideoJSON({ videoId: 'v2', channelId: 'c2' }),
    ],
  });
}

type Broken = 'none' | 'ignores-expiry' | 'ignores-link';

function build(broken: Broken = 'none') {
  const service = new InMemoryPlaylistImportService(PLAYLIST_ID, template(), broken);
  return {
    service,
    playlistLink: LINK,
    expectedVideos: template().videos,
    expireAll: async () => service.expireAll(),
  };
}

const runner = {
  describe,
  it: (name: string, body: () => Promise<unknown>) =>
    it(name, async () => {
      await body();
    }),
  expect: jestConformanceExpect,
};

describe('IPlaylistImportService, in-memory reference', () => {
  runIPlaylistImportServiceContract({ ...runner, makeContext: async () => build() });
});

describe('IPlaylistImportService, in-memory reference (server-only tier)', () => {
  runIPlaylistImportServiceSecurityContract({ ...runner, makeContext: async () => build() });
});

describe('the suites reject non-conforming services', () => {
  async function outcomes(
    run: (deps: IPlaylistImportServiceSecurityContractDeps) => void,
    broken: Broken,
  ): Promise<string[]> {
    const bodies: Array<() => Promise<unknown>> = [];
    run({
      describe: (_n, body) => body(),
      it: (_n, body) => bodies.push(body),
      expect: jestConformanceExpect,
      makeContext: async () => build(broken),
    });
    return Promise.all(
      bodies.map((body) =>
        body().then(
          () => 'passed',
          () => 'failed',
        ),
      ),
    );
  }

  it('fails a service that accepts any link', async () => {
    expect(await outcomes(runIPlaylistImportServiceContract, 'ignores-link')).toContain('failed');
  });

  it('fails a service that serves expired imports', async () => {
    expect(await outcomes(runIPlaylistImportServiceSecurityContract, 'ignores-expiry')).toContain(
      'failed',
    );
  });
});
