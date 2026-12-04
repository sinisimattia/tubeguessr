import { ColyseusTestServer, boot } from '@colyseus/testing';
import type { Room } from '@colyseus/core';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import { GameMode, RoomPhase } from '@tubeguessr/core/games/enums';
import type { GameSettings } from '@tubeguessr/core/games/types';
import { makePlaylistImportJSON, makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { createGameServerConfiguration } from '../../app.config';
import { InMemoryPlaylistImportSource } from '../../playlists/testing/InMemoryPlaylistImportSource';
import { GameSettingsState } from '../state/GameSettingsState';
import type { GameRoomState } from '../state/GameRoomState';

const KNOWN_IMPORT_ID = 'import-known' as PlaylistImportId;
const SINGLE_CHANNEL_IMPORT_ID = 'import-single-channel' as PlaylistImportId;

function settingsWith(overrides: Partial<GameSettings> = {}): GameSettings {
  return { ...defaultGameSettings(), roundCount: 2, ...overrides };
}

function createOptions(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    importId: KNOWN_IMPORT_ID,
    settings: settingsWith(),
    nickname: 'Host',
    ...overrides,
  };
}

describe('GameRoom lobby', () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    const playlistImportSource = new InMemoryPlaylistImportSource([
      makePlaylistImportJSON({ id: KNOWN_IMPORT_ID }),
      makePlaylistImportJSON({
        id: SINGLE_CHANNEL_IMPORT_ID,
        videos: [
          makePlaylistVideoJSON({ videoId: 'video-1', channelId: 'channel-1' }),
          makePlaylistVideoJSON({ videoId: 'video-2', channelId: 'channel-1' }),
        ],
      }),
    ]);
    colyseus = await boot(createGameServerConfiguration(playlistImportSource));
  });

  afterAll(async () => {
    await colyseus.shutdown();
  });

  beforeEach(async () => {
    await colyseus.cleanup();
  });

  async function createRoomWithHost(): Promise<Room<GameRoomState>> {
    const room = await colyseus.createRoom<GameRoomState>('game', createOptions());
    return room;
  }

  it('creates a room in the lobby, mirrors the settings and makes the creator host', async () => {
    const room = await colyseus.createRoom<GameRoomState>('game', createOptions());
    const hostClient = await colyseus.connectTo(room, { nickname: 'Host' });

    expect(room.state.phase).toBe(RoomPhase.Lobby);
    expect(room.state.roundIndex).toBe(0);
    expect(room.state.hostSessionId).toBe(hostClient.sessionId);
    expect(room.state.settings.roundCount).toBe(2);
    expect(room.state.players.get(hostClient.sessionId)?.nickname).toBe('Host');
  });

  it('tells every client which import the room plays, so a joiner can build its search', async () => {
    const room = await colyseus.createRoom<GameRoomState>('game', createOptions());
    const guestClient = await colyseus.connectTo(room, { nickname: 'Guest' });
    await room.waitForNextPatch();

    expect(room.state.importId).toBe(KNOWN_IMPORT_ID);
    expect(guestClient.state.importId).toBe(KNOWN_IMPORT_ID);
  });

  it('lets a second player join', async () => {
    const room = await createRoomWithHost();
    const hostClient = await colyseus.connectTo(room, { nickname: 'Host' });
    const guestClient = await colyseus.connectTo(room, { nickname: 'Guest' });

    expect(room.state.players.size).toBe(2);
    expect(room.state.hostSessionId).toBe(hostClient.sessionId);
    expect(room.state.players.get(guestClient.sessionId)?.score).toBe(0);
    expect(room.state.players.get(guestClient.sessionId)?.hasLockedIn).toBe(false);
  });

  it('refuses a 21st player', async () => {
    const room = await createRoomWithHost();
    for (let index = 0; index < 20; index += 1) {
      await colyseus.connectTo(room, { nickname: `Player ${index}` });
    }
    expect(room.state.players.size).toBe(20);

    await expect(colyseus.connectTo(room, { nickname: 'One too many' })).rejects.toThrow(
      /locked/i,
    );
    expect(room.state.players.size).toBe(20);
  });

  it('suffixes a duplicate nickname', async () => {
    const room = await createRoomWithHost();
    await colyseus.connectTo(room, { nickname: 'Sam' });
    const second = await colyseus.connectTo(room, { nickname: 'Sam' });
    const third = await colyseus.connectTo(room, { nickname: ' sam ' });

    expect(room.state.players.get(second.sessionId)?.nickname).toBe('Sam 2');
    expect(room.state.players.get(third.sessionId)?.nickname).toBe('sam 3');
  });

  it('refuses a blank nickname with a readable code', async () => {
    const room = await createRoomWithHost();
    await colyseus.connectTo(room, { nickname: 'Host' });

    await expect(colyseus.connectTo(room, { nickname: '   ' })).rejects.toMatchObject({
      message: 'InvalidNicknameError',
    });
    await expect(colyseus.connectTo(room, {})).rejects.toMatchObject({
      message: 'InvalidNicknameError',
    });
    expect(room.state.players.size).toBe(1);
  });

  it('ignores `start` from a player who is not the host', async () => {
    const room = await createRoomWithHost();
    await colyseus.connectTo(room, { nickname: 'Host' });
    const guestClient = await colyseus.connectTo(room, { nickname: 'Guest' });
    const startGame = jest.spyOn(room as unknown as { startGame(): void }, 'startGame');

    guestClient.send('start');
    await room.waitForNextMessage();

    expect(startGame).not.toHaveBeenCalled();
    expect(room.state.phase).toBe(RoomPhase.Lobby);
  });

  it('hands `start` from the host to the room, once, while in the lobby', async () => {
    const room = await createRoomWithHost();
    const hostClient = await colyseus.connectTo(room, { nickname: 'Host' });
    const startGame = jest.spyOn(room as unknown as { startGame(): void }, 'startGame');

    hostClient.send('start');
    await room.waitForNextMessage();

    expect(startGame).toHaveBeenCalledTimes(1);
  });

  it('passes host to the oldest remaining player when the host leaves', async () => {
    const room = await createRoomWithHost();
    const hostClient = await colyseus.connectTo(room, { nickname: 'Host' });
    const secondClient = await colyseus.connectTo(room, { nickname: 'Second' });
    await colyseus.connectTo(room, { nickname: 'Third' });

    await hostClient.leave();
    await room.waitForNextPatch();

    expect(room.state.players.size).toBe(2);
    expect(room.state.players.has(hostClient.sessionId)).toBe(false);
    expect(room.state.hostSessionId).toBe(secondClient.sessionId);
  });

  it('keeps the host when a non-host leaves', async () => {
    const room = await createRoomWithHost();
    const hostClient = await colyseus.connectTo(room, { nickname: 'Host' });
    const guestClient = await colyseus.connectTo(room, { nickname: 'Guest' });

    await guestClient.leave();
    await room.waitForNextPatch();

    expect(room.state.hostSessionId).toBe(hostClient.sessionId);
  });

  it('rejects creation for an unknown import', async () => {
    await expect(
      colyseus.createRoom('game', createOptions({ importId: 'does-not-exist' })),
    ).rejects.toMatchObject({ message: 'PlaylistImportNotFoundError' });
  });

  it('rejects creation when the import id is missing', async () => {
    await expect(
      colyseus.createRoom('game', createOptions({ importId: undefined })),
    ).rejects.toMatchObject({ message: 'PlaylistImportNotFoundError' });
  });

  it('rejects creation for invalid settings', async () => {
    await expect(
      colyseus.createRoom('game', createOptions({ settings: settingsWith({ roundCount: 99 }) })),
    ).rejects.toMatchObject({ message: 'InvalidGameSettingsError' });
    await expect(
      colyseus.createRoom('game', createOptions({ settings: undefined })),
    ).rejects.toMatchObject({ message: 'InvalidGameSettingsError' });
    await expect(
      colyseus.createRoom('game', createOptions({ settings: settingsWith({ mode: 'nonsense' as GameMode }) })),
    ).rejects.toMatchObject({ message: 'InvalidGameSettingsError' });
  });

  it('rejects creation when the playlist has too few videos', async () => {
    await expect(
      colyseus.createRoom('game', createOptions({ settings: settingsWith({ roundCount: 3 }) })),
    ).rejects.toMatchObject({ message: 'NotEnoughVideosError' });
  });

  it('rejects guess-the-channel on a single-channel playlist', async () => {
    await expect(
      colyseus.createRoom('game', createOptions({
        importId: SINGLE_CHANNEL_IMPORT_ID,
        settings: settingsWith({ mode: GameMode.GuessTheChannel }),
      })),
    ).rejects.toMatchObject({ message: 'ChannelModeNeedsSeveralChannelsError' });
  });

  it('copies only the known settings, whatever else a client sends', async () => {
    const hostile = JSON.parse(
      JSON.stringify(settingsWith()).replace(
        '{',
        '{"__proto__":{"nickname":"x"},"stray":"value","constructor":1,',
      ),
    );
    expect(Object.keys(hostile)).toContain('__proto__');

    const room = await colyseus.createRoom<GameRoomState>(
      'game',
      createOptions({ settings: hostile }),
    );
    const hostClient = await colyseus.connectTo(room, { nickname: 'Host' });
    await room.waitForNextPatch();

    expect(Object.getPrototypeOf(room.state.settings)).toBe(GameSettingsState.prototype);
    expect(Object.keys(room.state.settings)).not.toContain('stray');
    expect((room.state.settings as unknown as Record<string, unknown>).stray).toBeUndefined();
    expect(room.state.settings.roundCount).toBe(2);
    expect(hostClient.state.settings.roundCount).toBe(2);
  });
});
