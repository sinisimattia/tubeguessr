import { ColyseusTestServer, boot } from '@colyseus/testing';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import { makePlaylistImportJSON, makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { MatchMakeError } from 'colyseus.js';
import { createGameServerConfiguration } from '../../app.config';
import { RoomCreationAdmission } from '../../admission/RoomCreationAdmission';
import { InMemoryPlaylistImportSource } from '../../playlists/testing/InMemoryPlaylistImportSource';

const IMPORT_ID = 'import-admission' as PlaylistImportId;

/** Not 2568, 2569 or 2570, which the other room specs boot on: jest runs them in parallel. */
const TEST_PORT = 2571;

const TOO_MANY_ROOMS = 4429;

/**
 * Room creation goes through the HTTP matchmaking route here (`sdk.create`), not
 * `createRoom`, which skips it: the limit lives where a real client's request arrives.
 */
describe('GameRoom admission', () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    const playlistImportSource = new InMemoryPlaylistImportSource([
      makePlaylistImportJSON({
        id: IMPORT_ID,
        videos: [
          makePlaylistVideoJSON({ videoId: 'video-one' }),
          makePlaylistVideoJSON({ videoId: 'video-two' }),
        ],
      }),
    ]);
    colyseus = await boot(
      createGameServerConfiguration(
        playlistImportSource,
        { next: () => 0 },
        1,
        new RoomCreationAdmission({ limit: 1, windowMs: 60_000, trustProxy: false }),
      ),
      TEST_PORT,
    );
  });

  afterAll(async () => {
    await colyseus.shutdown();
  });

  const createOptions = () => ({
    importId: IMPORT_ID,
    settings: { ...defaultGameSettings(), roundCount: 2 },
    nickname: 'Host',
  });

  it('refuses a second room from the same address, and still lets players join the first', async () => {
    const host = await colyseus.sdk.create('game', createOptions());

    const refusal = await colyseus.sdk.create('game', createOptions()).then(
      () => null,
      (error: unknown) => error,
    );

    expect(refusal).toBeInstanceOf(MatchMakeError);
    expect((refusal as MatchMakeError).code).toBe(TOO_MANY_ROOMS);
    expect((refusal as MatchMakeError).message).toBe('TooManyRoomsError');

    const guest = await colyseus.sdk.joinById(host.roomId, { nickname: 'Guest' });
    expect(guest.roomId).toBe(host.roomId);

    await guest.leave();
    await host.leave();
  });
});
