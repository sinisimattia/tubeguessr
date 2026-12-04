import { GameServerMessage, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import { ColyseusTestServer, boot } from '@colyseus/testing';
import type { Room } from '@colyseus/core';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type { GameSettings } from '@tubeguessr/core/games/types';
import { makePlaylistImportJSON, makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import type { Room as ClientRoom } from 'colyseus.js';
import { createGameServerConfiguration } from '../../app.config';
import { InMemoryPlaylistImportSource } from '../../playlists/testing/InMemoryPlaylistImportSource';
import type { GameRoomState } from '../state/GameRoomState';

const IMPORT_ID = 'import-reconnection' as PlaylistImportId;

/** Not 2568 or 2569, which the lobby and round specs boot on: jest runs them in parallel. */
const TEST_PORT = 2570;

/** Short, so the "window closes" cases finish quickly. */
const RECONNECTION_WINDOW_SECONDS = 1;

const ANSWER = makePlaylistVideoJSON({
  videoId: 'answer-video-id',
  title: 'The Secret Answer Title',
  channelId: 'answer-channel-id',
  channelTitle: 'The Secret Channel',
  thumbnailUrl: 'https://i.ytimg.com/vi/thumbnail-one/maxresdefault.jpg',
});
const SECOND = makePlaylistVideoJSON({
  videoId: 'second-video-id',
  title: 'Second title',
  channelId: 'other-channel-id',
  thumbnailUrl: 'https://i.ytimg.com/vi/thumbnail-two/maxresdefault.jpg',
});

interface ReceivedMessage {
  type: string;
  payload: unknown;
}

function recordMessages(client: ClientRoom): ReceivedMessage[] {
  const received: ReceivedMessage[] = [];
  for (const type of Object.values(GameServerMessage)) {
    client.onMessage(type, (payload: unknown) => received.push({ type, payload }));
  }
  return received;
}

async function waitFor(condition: () => boolean, what: string, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function waitForMessage(
  received: ReceivedMessage[],
  type: GameServerMessage,
  count = 1,
): Promise<unknown[]> {
  const ofType = () => received.filter((message) => message.type === type);
  await waitFor(() => ofType().length >= count, `${count} × ${type}`);
  return ofType().map((message) => message.payload);
}

describe('GameRoom reconnection', () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    const playlistImportSource = new InMemoryPlaylistImportSource([
      makePlaylistImportJSON({ id: IMPORT_ID, videos: [ANSWER, SECOND] }),
    ]);
    colyseus = await boot(
      createGameServerConfiguration(
        playlistImportSource,
        { next: () => 0 },
        RECONNECTION_WINDOW_SECONDS,
      ),
      TEST_PORT,
    );
  });

  afterAll(async () => {
    await colyseus.shutdown();
  });

  beforeEach(async () => {
    await colyseus.cleanup();
  });

  async function createRoom(overrides: Partial<GameSettings> = {}): Promise<Room<GameRoomState>> {
    const settings: GameSettings = { ...defaultGameSettings(), roundCount: 2, ...overrides };
    return colyseus.createRoom<GameRoomState>('game', { importId: IMPORT_ID, settings });
  }

  async function join(room: Room<GameRoomState>, nickname: string) {
    const client = await colyseus.connectTo(room, { nickname });
    const received = recordMessages(client);
    return { client, received };
  }

  /** Drops the socket the way a reload or a lost network does: not a consented leave. */
  async function drop(room: Room<GameRoomState>, client: ClientRoom): Promise<string> {
    const token = client.reconnectionToken;
    const sessionId = client.sessionId;
    await client.leave(false);
    await waitFor(() => room.state.players.get(sessionId)?.connected === false, 'disconnect');
    return token;
  }

  async function reconnect(token: string) {
    const client = await colyseus.sdk.reconnect<GameRoomState>(token);
    const received = recordMessages(client);
    return { client, received };
  }

  async function startAndLoad(
    players: ReadonlyArray<{ client: ClientRoom; received: ReceivedMessage[] }>,
  ): Promise<void> {
    players[0].client.send('start');
    for (const player of players) {
      await waitForMessage(player.received, GameServerMessage.RoundStart);
      player.client.send('thumbnail:loaded', { roundIndex: 1 });
    }
    for (const player of players) {
      await waitForMessage(player.received, GameServerMessage.RoundTimer);
    }
  }

  it('keeps a dropped host as host, with their nickname, while they may come back', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    await join(room, 'Guest');
    const hostSessionId = host.client.sessionId;

    await drop(room, host.client);

    expect(room.state.hostSessionId).toBe(hostSessionId);
    expect(room.state.players.get(hostSessionId)?.nickname).toBe('Host');

    const back = await reconnect(host.client.reconnectionToken);
    expect(back.client.sessionId).toBe(hostSessionId);
    await waitFor(() => room.state.players.get(hostSessionId)?.connected === true, 'reconnect');
    expect(room.state.hostSessionId).toBe(hostSessionId);
  });

  it('keeps a reconnecting player’s score', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad([host, guest]);
    guest.client.send('guess', { videoId: ANSWER.videoId });
    host.client.send('guess', { videoId: SECOND.videoId });
    await waitForMessage(guest.received, GameServerMessage.RoundReveal);
    const scoreBefore = room.state.players.get(guest.client.sessionId)?.score ?? 0;
    expect(scoreBefore).toBeGreaterThan(0);

    const token = await drop(room, guest.client);
    await reconnect(token);

    await waitFor(() => room.state.players.get(guest.client.sessionId)?.connected === true, 'reconnect');
    expect(room.state.players.get(guest.client.sessionId)?.score).toBe(scoreBefore);
  });

  it('removes the player and passes host on once the window closes', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    const hostSessionId = host.client.sessionId;

    await drop(room, host.client);

    await waitFor(() => !room.state.players.has(hostSessionId), 'window to close', 4_000);
    expect(room.state.hostSessionId).toBe(guest.client.sessionId);
  });

  it('removes a player who leaves on purpose straight away', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');

    await host.client.leave(true);

    await waitFor(() => !room.state.players.has(host.client.sessionId), 'removal', 500);
    expect(room.state.hostSessionId).toBe(guest.client.sessionId);
  });

  it('does not let a dropped player hold up the round', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad([host, guest]);

    await drop(room, guest.client);
    host.client.send('guess', { videoId: ANSWER.videoId });

    const [reveal] = await waitForMessage(host.received, GameServerMessage.RoundReveal);
    // The dropped player is still in the game: they are scored, for no guess.
    expect(Object.keys((reveal as { scores: object }).scores).sort()).toEqual(
      [host.client.sessionId, guest.client.sessionId].sort(),
    );
  });

  it('brings a player who comes back mid-round into it, with no answer data', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad([host, guest]);

    const token = await drop(room, guest.client);
    const back = await reconnect(token);

    const [roundStart] = await waitForMessage(back.received, GameServerMessage.RoundStart);
    expect(roundStart).toEqual({ roundIndex: 1, thumbnailUrl: ANSWER.thumbnailUrl });
    await waitForMessage(back.received, GameServerMessage.RoundTimer);
    const everything = JSON.stringify(back.received);
    expect(everything).not.toContain(ANSWER.videoId);
    expect(everything).not.toContain(ANSWER.title);
    expect(everything).not.toContain(ANSWER.channelId);
    expect(room.state.phase).toBe(RoomPhase.Round);
  });

  it('gives a player who locked in before dropping their own pick back, and nothing more', async () => {
    const room = await createRoom({ guessVisibility: GuessVisibility.EndOfRound });
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    const third = await join(room, 'Third');
    await startAndLoad([host, guest, third]);
    host.client.send('guess', { videoId: SECOND.videoId });
    guest.client.send('guess', { videoId: ANSWER.videoId });
    await waitFor(() => room.state.players.get(guest.client.sessionId)?.hasLockedIn === true, 'lock-in');

    const token = await drop(room, guest.client);
    const back = await reconnect(token);

    const locked = await waitForMessage(back.received, GameServerMessage.GuessLocked);
    expect(locked).toEqual([
      { sessionId: guest.client.sessionId, videoId: ANSWER.videoId, channelId: ANSWER.channelId },
    ]);
    expect(JSON.stringify(back.received)).not.toContain(SECOND.videoId);
  });

  it('shows the reveal again to a player who comes back during it', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad([host, guest]);
    const token = await drop(room, guest.client);
    host.client.send('guess', { videoId: ANSWER.videoId });
    const [reveal] = await waitForMessage(host.received, GameServerMessage.RoundReveal);

    const back = await reconnect(token);

    const [again] = await waitForMessage(back.received, GameServerMessage.RoundReveal);
    expect(again).toEqual(reveal);
    // The round it reveals comes first, so the client knows which round (and whether the last).
    const types = back.received.map((message) => message.type);
    expect(types.indexOf(GameServerMessage.RoundStart)).toBeGreaterThanOrEqual(0);
    expect(types.indexOf(GameServerMessage.RoundStart))
      .toBeLessThan(types.indexOf(GameServerMessage.RoundReveal));
  });

  it('does not let a dropped player hold up the thumbnail wait', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    host.client.send('start');
    await waitForMessage(host.received, GameServerMessage.RoundStart);
    await waitForMessage(guest.received, GameServerMessage.RoundStart);
    host.client.send('thumbnail:loaded', { roundIndex: 1 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(room.state.roundEndsAt).toBe(0);

    await drop(room, guest.client);

    await waitForMessage(host.received, GameServerMessage.RoundTimer);
  });

  it('in Live visibility, gives a locked-in player who comes back the picks they had seen', async () => {
    const room = await createRoom({ guessVisibility: GuessVisibility.Live });
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    const third = await join(room, 'Third');
    await startAndLoad([host, guest, third]);
    host.client.send('guess', { videoId: SECOND.videoId });
    await waitFor(() => room.state.players.get(host.client.sessionId)?.hasLockedIn === true, 'host');
    guest.client.send('guess', { videoId: ANSWER.videoId });
    await waitFor(() => room.state.players.get(guest.client.sessionId)?.hasLockedIn === true, 'guest');

    const token = await drop(room, guest.client);
    const back = await reconnect(token);

    const locked = await waitForMessage(back.received, GameServerMessage.GuessLocked, 2);
    expect(locked).toEqual(expect.arrayContaining([
      { sessionId: host.client.sessionId, videoId: SECOND.videoId, channelId: SECOND.channelId },
      { sessionId: guest.client.sessionId, videoId: ANSWER.videoId, channelId: ANSWER.channelId },
    ]));
  });

  it('shows the final standings again to a player who comes back after the game', async () => {
    const room = await createRoom({ roundCount: 1 });
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad([host, guest]);
    host.client.send('guess', { videoId: ANSWER.videoId });
    guest.client.send('guess', { videoId: ANSWER.videoId });
    await waitForMessage(host.received, GameServerMessage.RoundReveal);
    host.client.send('next');
    const [finished] = await waitForMessage(host.received, GameServerMessage.GameFinished);

    const token = await drop(room, guest.client);
    const back = await reconnect(token);

    const [again] = await waitForMessage(back.received, GameServerMessage.GameFinished);
    expect(again).toEqual(finished);
  });
});
