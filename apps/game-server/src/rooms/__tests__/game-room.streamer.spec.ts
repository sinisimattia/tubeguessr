import { ColyseusTestServer, boot } from '@colyseus/testing';
import type { Room } from '@colyseus/core';
import {
  GameClientMessage,
  GameCloseCode,
  GameServerMessage,
  GuessVisibility,
  RoomPhase,
} from '@tubeguessr/core/games/enums';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type {
  GameSettings,
  PickSummaryPayload,
  ViewerFinishedPayload,
  ViewerRevealPayload,
} from '@tubeguessr/core/games/types';
import { makePlaylistImportJSON, makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { Client } from 'colyseus.js';
import type { Room as ClientRoom } from 'colyseus.js';
import { createGameServerConfiguration } from '../../app.config';
import { RoomCreationAdmission } from '../../admission/RoomCreationAdmission';
import { InMemoryPlaylistImportSource } from '../../playlists/testing/InMemoryPlaylistImportSource';
import type { GameRoomState } from '../state/GameRoomState';

const IMPORT_ID = 'import-streamer' as PlaylistImportId;

/** Not 2568 to 2571, which the other room specs boot on: jest runs them in parallel. */
const TEST_PORT = 2572;

/** Short, so the "window lapses" cases finish quickly. */
const RECONNECTION_WINDOW_SECONDS = 1;

const BARRED = 4403;

const ANSWER = makePlaylistVideoJSON({
  videoId: 'answer-video-id',
  channelId: 'answer-channel-id',
  thumbnailUrl: 'https://i.ytimg.com/vi/thumbnail-one/maxresdefault.jpg',
});
const SECOND = makePlaylistVideoJSON({
  videoId: 'second-video-id',
  channelId: 'other-channel-id',
  thumbnailUrl: 'https://i.ytimg.com/vi/thumbnail-two/maxresdefault.jpg',
});

interface ReceivedMessage {
  type: string;
  payload: unknown;
}

interface Connected {
  client: ClientRoom<GameRoomState>;
  received: ReceivedMessage[];
  closeCodes: number[];
}

function record(client: ClientRoom<GameRoomState>): Connected {
  const received: ReceivedMessage[] = [];
  const closeCodes: number[] = [];
  for (const type of Object.values(GameServerMessage)) {
    client.onMessage(type, (payload: unknown) => received.push({ type, payload }));
  }
  client.onLeave((code) => closeCodes.push(code));
  return { client, received, closeCodes };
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

function ofType<T>(received: ReceivedMessage[], type: GameServerMessage): T[] {
  return received.filter((message) => message.type === type).map((message) => message.payload as T);
}

async function waitForMessage<T>(
  received: ReceivedMessage[],
  type: GameServerMessage,
  count = 1,
): Promise<T[]> {
  await waitFor(() => ofType(received, type).length >= count, `${count} × ${type}`);
  return ofType<T>(received, type);
}

function revealsOf(connected: Connected): Promise<ViewerRevealPayload[]> {
  return waitForMessage<ViewerRevealPayload>(connected.received, GameServerMessage.ViewerReveal);
}

function summariesOf(connected: Connected): Promise<PickSummaryPayload[]> {
  return waitForMessage<PickSummaryPayload>(connected.received, GameServerMessage.PickSummary);
}

/** Lets messages already sent arrive, for the cases that check nothing came. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 100));
}

function clientSessionIds(connected: Connected): string[] {
  return [...(connected.client.state?.players?.keys() ?? [])].sort();
}

describe('GameRoom in streamer mode', () => {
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
        // One trusted hop, so a test names its client's address in X-Forwarded-For.
        new RoomCreationAdmission({ limit: 1_000, windowMs: 60_000, trustProxy: 1 }),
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
    const settings: GameSettings = {
      ...defaultGameSettings(),
      roundCount: 2,
      streamerMode: true,
      ...overrides,
    };
    return colyseus.createRoom<GameRoomState>('game', { importId: IMPORT_ID, settings });
  }

  async function join(
    room: Room<GameRoomState>,
    nickname: string,
    address?: string,
  ): Promise<Connected> {
    const client = address === undefined
      ? await colyseus.connectTo(room, { nickname })
      : await new Client(`ws://localhost:${TEST_PORT}`, { headers: { 'x-forwarded-for': address } })
          .joinById<GameRoomState>(room.roomId, { nickname });
    return record(client as ClientRoom<GameRoomState>);
  }

  /** Drops the socket the way a reload or a lost network does: not a consented leave. */
  async function drop(room: Room<GameRoomState>, connected: Connected): Promise<string> {
    const token = connected.client.reconnectionToken;
    const sessionId = connected.client.sessionId;
    await connected.client.leave(false);
    await waitFor(() => room.state.players.get(sessionId)?.connected === false, 'disconnect');
    return token;
  }

  async function reconnect(token: string): Promise<Connected> {
    return record(await colyseus.sdk.reconnect<GameRoomState>(token));
  }

  async function startAndLoad(host: Connected, viewers: readonly Connected[]): Promise<void> {
    host.client.send(GameClientMessage.Start);
    for (const viewer of viewers) {
      await waitForMessage(viewer.received, GameServerMessage.RoundStart);
      viewer.client.send(GameClientMessage.ThumbnailLoaded, { roundIndex: 1 });
    }
    for (const viewer of viewers) {
      await waitForMessage(viewer.received, GameServerMessage.RoundTimer);
    }
  }

  describe('seats and state', () => {
    it('seats the creator as a spectating host and admits up to 300 viewers', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');

      expect(room.maxClients).toBe(301);
      expect(room.state.hostSessionId).toBe(host.client.sessionId);
      expect(room.state.players.get(host.client.sessionId)?.spectator).toBe(true);
      expect(room.state.settings.streamerMode).toBe(true);
    });

    it('shows each viewer only their own row, the host every row, and everyone the counts', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      const ben = await join(room, 'Ben');
      await room.waitForNextPatch();
      await waitFor(() => host.client.state?.players?.size === 3, 'host to see everyone');

      expect(clientSessionIds(host)).toEqual(
        [host.client.sessionId, ann.client.sessionId, ben.client.sessionId].sort(),
      );
      expect(clientSessionIds(ann)).toEqual([ann.client.sessionId]);
      expect(clientSessionIds(ben)).toEqual([ben.client.sessionId]);
      expect(ann.client.state.players.get(ann.client.sessionId)?.spectator).toBe(false);
      expect(room.state.viewerCount).toBe(2);
      expect(ann.client.state.viewerCount).toBe(2);
      expect(host.client.state.viewerCount).toBe(2);
      expect(ann.client.state.lockedInCount).toBe(0);
      expect(ann.client.state.settings.streamerMode).toBe(true);
    });

    it('refuses a streamerMode that is not true or false', async () => {
      await expect(
        colyseus.createRoom('game', {
          importId: IMPORT_ID,
          settings: { ...defaultGameSettings(), roundCount: 2, streamerMode: 'yes' },
        }),
      ).rejects.toMatchObject({ message: 'InvalidGameSettingsError' });
    });
  });

  describe('start', () => {
    it('is refused while no viewer is connected, and accepted once one is', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');

      host.client.send(GameClientMessage.Start);
      await settle();
      expect(room.state.phase).toBe(RoomPhase.Lobby);

      await join(room, 'Ann');
      host.client.send(GameClientMessage.Start);
      await waitFor(() => room.state.phase === RoomPhase.Round, 'the round');
    });
  });

  it('counts only connected viewers, so "N of M locked in" never waits on someone away', async () => {
    const room = await createRoom();
    await join(room, 'Streamer');
    const ann = await join(room, 'Ann');
    await join(room, 'Ben');
    expect(room.state.viewerCount).toBe(2);

    const token = await drop(room, ann);
    expect(room.state.viewerCount).toBe(1);

    await reconnect(token);
    await waitFor(() => room.state.viewerCount === 2, 'the returning viewer to be counted');
  });

  describe('kick', () => {
    it('removes the viewer at once with 4601, bars their address, and lets other addresses in', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer', '203.0.113.1');
      const ann = await join(room, 'Ann', '203.0.113.7');
      const annSessionId = ann.client.sessionId;
      const annToken = ann.client.reconnectionToken;

      host.client.send(GameClientMessage.Kick, { sessionId: annSessionId });

      await waitFor(() => ann.closeCodes.length > 0, 'the kicked viewer to be closed');
      expect(ann.closeCodes).toEqual([GameCloseCode.Kicked]);
      expect(room.state.players.has(annSessionId)).toBe(false);
      expect(room.state.viewerCount).toBe(0);
      await expect(colyseus.sdk.reconnect(annToken)).rejects.toBeDefined();

      const again = await join(room, 'Ann again', '203.0.113.7').then(
        () => null,
        (error: unknown) => error,
      );
      expect(again).toMatchObject({ code: BARRED, message: 'BarredFromRoomError' });
      expect(room.state.players.size).toBe(1);

      // Refused at matchmaking, before a seat is reserved: the room never sees the join.
      const onJoin = jest.spyOn(room, 'onJoin');
      await expect(join(room, 'Ann third', '203.0.113.7')).rejects.toMatchObject({
        message: 'BarredFromRoomError',
      });
      expect(onJoin).not.toHaveBeenCalled();
      onJoin.mockRestore();

      const ben = await join(room, 'Ben', '198.51.100.4');
      expect(room.state.players.has(ben.client.sessionId)).toBe(true);
    });

    it('bars the whole IPv6 /64 a kicked viewer came from', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer', '203.0.113.1');
      const ann = await join(room, 'Ann', '2001:db8:1:2::10');

      host.client.send(GameClientMessage.Kick, { sessionId: ann.client.sessionId });
      await waitFor(() => ann.closeCodes.length > 0, 'the kick');

      await expect(join(room, 'Neighbour', '2001:db8:1:2::99')).rejects.toMatchObject({
        message: 'BarredFromRoomError',
      });
    });

    it('cannot remove the host, and only the host can kick', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      const ben = await join(room, 'Ben');

      host.client.send(GameClientMessage.Kick, { sessionId: host.client.sessionId });
      ann.client.send(GameClientMessage.Kick, { sessionId: ben.client.sessionId });
      ann.client.send(GameClientMessage.Kick, { sessionId: host.client.sessionId });
      host.client.send(GameClientMessage.Kick, 'nonsense');
      host.client.send(GameClientMessage.Kick, { sessionId: 'nobody' });
      await settle();

      expect(room.state.players.size).toBe(3);
      expect(host.closeCodes).toEqual([]);
      expect(ben.closeCodes).toEqual([]);
    });

    it('stops a kicked viewer who had dropped from coming back, and frees the seat at once', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      const token = await drop(room, ann);

      host.client.send(GameClientMessage.Kick, { sessionId: ann.client.sessionId });
      await waitFor(() => !room.state.players.has(ann.client.sessionId), 'removal');

      // The held seat is given up with the kick, not at the end of the window.
      await expect(colyseus.sdk.reconnect(token)).rejects.toBeDefined();
      expect(room.state.players.has(ann.client.sessionId)).toBe(false);
      expect(room.state.viewerCount).toBe(0);
    });
  });

  describe('skip', () => {
    it('ends the running round as skipped, for everyone', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      await startAndLoad(host, [ann]);

      ann.client.send(GameClientMessage.Skip);
      await settle();
      expect(room.state.phase).toBe(RoomPhase.Round);

      host.client.send(GameClientMessage.Skip);

      const [annReveal] = await revealsOf(ann);
      const [hostReveal] = await revealsOf(host);
      expect(annReveal.skipped).toBe(true);
      expect(hostReveal.skipped).toBe(true);
      expect(hostReveal.own).toBeNull();
      expect(room.state.phase).toBe(RoomPhase.Reveal);
      expect(ofType(ann.received, GameServerMessage.RoundReveal)).toEqual([]);
    });
  });

  describe('messages', () => {
    it('sends no guess:locked, never shows the host a pick summary, and keeps counts in state', async () => {
      const room = await createRoom({ guessVisibility: GuessVisibility.Live });
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      const ben = await join(room, 'Ben');
      const cat = await join(room, 'Cat');
      await startAndLoad(host, [ann, ben, cat]);

      ann.client.send(GameClientMessage.Guess, { videoId: ANSWER.videoId });
      const [first] = await summariesOf(ann);
      expect(first).toEqual({
        lockedInCount: 1,
        viewerCount: 3,
        picks: [{ videoId: ANSWER.videoId, channelId: ANSWER.channelId, count: 1 }],
      });
      ben.client.send(GameClientMessage.Guess, { videoId: SECOND.videoId });
      await waitFor(() => host.client.state.lockedInCount === 2, 'the host to see two lock-ins');
      await waitForMessage(ann.received, GameServerMessage.PickSummary, 2);
      cat.client.send(GameClientMessage.Guess, { videoId: SECOND.videoId });
      await waitForMessage(host.received, GameServerMessage.ViewerReveal);
      await settle();

      expect(ofType(host.received, GameServerMessage.PickSummary)).toEqual([]);
      for (const connected of [host, ann, ben, cat]) {
        expect(ofType(connected.received, GameServerMessage.GuessLocked)).toEqual([]);
        expect(ofType(connected.received, GameServerMessage.RoundReveal)).toEqual([]);
      }
      const beforeReveal = host.received.filter(
        (message) => message.type !== GameServerMessage.ViewerReveal,
      );
      expect(JSON.stringify(beforeReveal)).not.toContain(ANSWER.videoId);
    });

    it('ends the game with a viewer:finished per client', async () => {
      const room = await createRoom({ roundCount: 1 });
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      await startAndLoad(host, [ann]);
      ann.client.send(GameClientMessage.Guess, { videoId: ANSWER.videoId });
      await waitForMessage(host.received, GameServerMessage.ViewerReveal);

      host.client.send(GameClientMessage.Next);

      const [annFinished] = await waitForMessage<ViewerFinishedPayload>(
        ann.received,
        GameServerMessage.ViewerFinished,
      );
      const [hostFinished] = await waitForMessage<ViewerFinishedPayload>(
        host.received,
        GameServerMessage.ViewerFinished,
      );
      expect(annFinished.leaderboard.own?.sessionId).toBe(ann.client.sessionId);
      expect(hostFinished.leaderboard.own).toBeNull();
      expect(ofType(ann.received, GameServerMessage.GameFinished)).toEqual([]);
    });
  });

  describe('the host leaving', () => {
    it('closes the room with 4602 at once when the host leaves on purpose', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');

      await host.client.leave(true);

      await waitFor(() => ann.closeCodes.length > 0, 'the room to close', 500);
      expect(ann.closeCodes).toEqual([GameCloseCode.ClosedByHost]);
    });

    it('closes the room with 4602 when a dropped host does not come back in time', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');

      await drop(room, host);
      expect(room.state.hostSessionId).toBe(host.client.sessionId);
      await settle();
      expect(ann.closeCodes).toEqual([]);

      await waitFor(() => ann.closeCodes.length > 0, 'the window to lapse', 4_000);
      expect(ann.closeCodes).toEqual([GameCloseCode.ClosedByHost]);
    });

    it('lets the round end and reveal while the host is away, and never makes a viewer host', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      const ben = await join(room, 'Ben');
      await startAndLoad(host, [ann, ben]);

      const token = await drop(room, host);
      ann.client.send(GameClientMessage.Guess, { videoId: ANSWER.videoId });
      ben.client.send(GameClientMessage.Guess, { videoId: SECOND.videoId });

      await waitForMessage(ann.received, GameServerMessage.ViewerReveal);
      expect(room.state.hostSessionId).toBe(host.client.sessionId);
      const back = await reconnect(token);
      const types = await waitForMessage(back.received, GameServerMessage.ViewerReveal).then(
        () => back.received.map((message) => message.type),
      );
      expect(types).toEqual([GameServerMessage.RoundStart, GameServerMessage.ViewerReveal]);
      await waitFor(() => back.client.state?.players?.size === 3, 'the host to see every row again');
    });
  });

  describe('reconnection', () => {
    it('gives a viewer back their own row and, locked in, the live summary', async () => {
      const room = await createRoom({ guessVisibility: GuessVisibility.Live });
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      const ben = await join(room, 'Ben');
      await startAndLoad(host, [ann, ben]);
      ann.client.send(GameClientMessage.Guess, { videoId: ANSWER.videoId });
      await waitForMessage(ann.received, GameServerMessage.PickSummary);

      const token = await drop(room, ann);
      const back = await reconnect(token);

      const [summary] = await summariesOf(back);
      expect(summary.lockedInCount).toBe(1);
      await waitFor(() => back.client.state?.players?.size === 1, 'the viewer’s own row');
      expect(clientSessionIds(back)).toEqual([ann.client.sessionId]);
      expect(back.client.state.players.get(ann.client.sessionId)?.hasLockedIn).toBe(true);
      expect(ofType(back.received, GameServerMessage.GuessLocked)).toEqual([]);
    });

    it('gives a viewer back their own reveal', async () => {
      const room = await createRoom();
      const host = await join(room, 'Streamer');
      const ann = await join(room, 'Ann');
      const ben = await join(room, 'Ben');
      await startAndLoad(host, [ann, ben]);
      ann.client.send(GameClientMessage.Guess, { videoId: ANSWER.videoId });
      ben.client.send(GameClientMessage.Guess, { videoId: SECOND.videoId });
      const [reveal] = await revealsOf(ben);

      const token = await drop(room, ben);
      const back = await reconnect(token);

      const [again] = await revealsOf(back);
      expect(again).toEqual(reveal);
      expect(again.leaderboard.own?.sessionId).toBe(ben.client.sessionId);
      await waitFor(() => back.client.state?.players?.size === 1, 'the viewer’s own row');
    });
  });

  describe('300 viewers', () => {
    it('plays a round through with a full room', async () => {
      const room = await createRoom({ roundCount: 1, speedBonusEnabled: false });
      const host = await join(room, 'Streamer');
      const viewers: Connected[] = [];
      for (let index = 0; index < 300; index += 1) {
        viewers.push(await join(room, `Viewer ${index}`));
      }
      await expect(join(room, 'One too many')).rejects.toThrow(/locked/i);
      expect(room.state.viewerCount).toBe(300);

      await startAndLoad(host, viewers);
      viewers.forEach((viewer, index) => {
        viewer.client.send(GameClientMessage.Guess, {
          videoId: index % 2 === 0 ? ANSWER.videoId : SECOND.videoId,
        });
      });

      for (const viewer of viewers) {
        await waitForMessage(viewer.received, GameServerMessage.ViewerReveal);
      }
      const [hostReveal] = await revealsOf(host);
      expect(hostReveal.leaderboard.top).toHaveLength(10);
      expect(hostReveal.leaderboard.total).toBe(300);
      expect(hostReveal.picks.lockedInCount).toBe(300);
      const [lastReveal] = await revealsOf(viewers[299]);
      expect(lastReveal.leaderboard.own?.sessionId).toBe(viewers[299].client.sessionId);
      expect(lastReveal.leaderboard.own?.rank).toBe(151);
      await waitFor(() => host.client.state?.players?.size === 301, 'the host to see every row');
      expect(clientSessionIds(viewers[0])).toEqual([viewers[0].client.sessionId]);
      expect(ofType(host.received, GameServerMessage.PickSummary)).toEqual([]);

      host.client.send(GameClientMessage.Next);
      await waitForMessage(viewers[150].received, GameServerMessage.ViewerFinished);
    }, 60_000);
  });
});

describe('GameRoom in a normal room', () => {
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
      TEST_PORT + 1,
    );
  });

  afterAll(async () => {
    await colyseus.shutdown();
  });

  beforeEach(async () => {
    await colyseus.cleanup();
  });

  async function createRoom(): Promise<Room<GameRoomState>> {
    const settings: GameSettings = { ...defaultGameSettings(), roundCount: 2 };
    return colyseus.createRoom<GameRoomState>('game', { importId: IMPORT_ID, settings });
  }

  async function join(room: Room<GameRoomState>, nickname: string): Promise<Connected> {
    return record((await colyseus.connectTo(room, { nickname })) as ClientRoom<GameRoomState>);
  }

  it('shows every player to every player, and drops whoever leaves', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    const third = await join(room, 'Third');
    await waitFor(() => host.client.state?.players?.size === 3, 'the host to see everyone');
    await waitFor(() => guest.client.state?.players?.size === 3, 'the guest to see everyone');
    await waitFor(() => third.client.state?.players?.size === 3, 'the third to see everyone');
    expect(room.maxClients).toBe(20);
    expect(room.state.players.get(host.client.sessionId)?.spectator).toBe(false);
    expect(guest.client.state.settings.streamerMode).toBe(false);

    await third.client.leave(true);

    await waitFor(() => guest.client.state?.players?.size === 2, 'the guest to see the leaver go');
    await waitFor(() => host.client.state?.players?.size === 2, 'the host to see the leaver go');
  });

  it('gives a player who reconnects every row again', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    const token = guest.client.reconnectionToken;
    await guest.client.leave(false);
    await waitFor(() => room.state.players.get(guest.client.sessionId)?.connected === false, 'drop');

    const back = record(await colyseus.sdk.reconnect<GameRoomState>(token));

    await waitFor(() => back.client.state?.players?.size === 2, 'every row');
    expect(host.closeCodes).toEqual([]);
  });

  it('ignores skip and kick', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    host.client.send(GameClientMessage.Kick, { sessionId: guest.client.sessionId });
    await settle();
    expect(room.state.players.size).toBe(2);
    expect(guest.closeCodes).toEqual([]);

    host.client.send(GameClientMessage.Start);
    await waitForMessage(host.received, GameServerMessage.RoundStart);
    host.client.send(GameClientMessage.Skip);
    await settle();

    expect(room.state.phase).toBe(RoomPhase.Round);
  });

  it('closes nobody when the host leaves; the role passes on', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');

    await host.client.leave(true);

    await waitFor(() => room.state.hostSessionId === guest.client.sessionId, 'succession');
    expect(guest.closeCodes).toEqual([]);
  });
});
