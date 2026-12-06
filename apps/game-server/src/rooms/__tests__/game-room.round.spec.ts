import { GameServerMessage, GuessRejectionReason } from '@tubeguessr/core/games/enums';
import { ColyseusTestServer, boot } from '@colyseus/testing';
import type { Room } from '@colyseus/core';
import { GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type { GameSettings } from '@tubeguessr/core/games/types';
import { makePlaylistImportJSON, makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import type { Room as ClientRoom } from 'colyseus.js';
import { createGameServerConfiguration } from '../../app.config';
import { InMemoryPlaylistImportSource } from '../../playlists/testing/InMemoryPlaylistImportSource';
import type { GameRoomState } from '../state/GameRoomState';

const IMPORT_ID = 'import-rounds' as PlaylistImportId;

/** Not the default 2568, which the lobby spec boots on: jest runs the two in parallel. */
const TEST_PORT = 2569;

/**
 * The answer of round 1, given the random source below. Its thumbnail URL deliberately
 * does not contain its id, so a byte search for the id means something: the real URL
 * would contain it, which spec §5.6 accepts.
 */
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
const DECOY = makePlaylistVideoJSON({
  videoId: 'decoy-video-id',
  title: 'Decoy title',
  channelId: 'other-channel-id',
  thumbnailUrl: 'https://i.ytimg.com/vi/thumbnail-three/maxresdefault.jpg',
});

interface ReceivedMessage {
  type: string;
  payload: unknown;
}

/** Records every round message a client receives, so tests can wait for one. */
function recordMessages(client: ClientRoom): ReceivedMessage[] {
  const received: ReceivedMessage[] = [];
  for (const type of Object.values(GameServerMessage)) {
    client.onMessage(type, (payload: unknown) => received.push({ type, payload }));
  }
  return received;
}

async function waitFor(condition: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 3_000;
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

describe('GameRoom rounds', () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    const playlistImportSource = new InMemoryPlaylistImportSource([
      makePlaylistImportJSON({ id: IMPORT_ID, videos: [ANSWER, SECOND, DECOY] }),
    ]);
    // Always 0: rounds keep the playlist order, so round 1 is ANSWER and round 2 is SECOND.
    const firstInOrder = { next: () => 0 };
    colyseus = await boot(
      createGameServerConfiguration(playlistImportSource, firstInOrder),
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

  async function startAndLoad(
    room: Room<GameRoomState>,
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
    expect(room.state.phase).toBe(RoomPhase.Round);
  }

  it('plays a round: start, thumbnail wait, guesses, reveal', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');

    host.client.send('start');
    const [roundStart] = await waitForMessage(guest.received, GameServerMessage.RoundStart);
    expect(roundStart).toEqual({ roundIndex: 1, thumbnailUrl: ANSWER.thumbnailUrl });
    expect(room.state.phase).toBe(RoomPhase.Round);
    expect(room.state.roundEndsAt).toBe(0);

    host.client.send('thumbnail:loaded', { roundIndex: 1 });
    guest.client.send('thumbnail:loaded', { roundIndex: 1 });
    const [timer] = await waitForMessage(guest.received, GameServerMessage.RoundTimer);
    expect((timer as { roundEndsAt: number }).roundEndsAt).toBe(room.state.roundEndsAt);
    expect(room.state.roundEndsAt).toBeGreaterThan(Date.now());

    host.client.send('guess', { videoId: ANSWER.videoId, channelId: 'ignored' });
    guest.client.send('guess', { videoId: DECOY.videoId, channelId: ANSWER.channelId });
    const [reveal] = await waitForMessage(guest.received, GameServerMessage.RoundReveal);

    const { answer, scores, picks } = reveal as {
      answer: unknown;
      scores: Record<string, { total: number; channelCorrect: boolean }>;
      picks: Record<string, string | null>;
    };
    expect(answer).toEqual(ANSWER);
    expect(scores[host.client.sessionId].total).toBeGreaterThanOrEqual(5000);
    expect(scores[guest.client.sessionId]).toMatchObject({ total: 0, channelCorrect: false });
    expect(picks).toEqual({
      [host.client.sessionId]: ANSWER.videoId,
      [guest.client.sessionId]: DECOY.videoId,
    });
    expect(room.state.phase).toBe(RoomPhase.Reveal);
    expect(room.state.players.get(host.client.sessionId)?.score).toBe(
      scores[host.client.sessionId].total,
    );
  });

  it('rejects an unknown video to the sender only, and survives malformed guesses', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad(room, [host, guest]);

    host.client.send('guess', null);
    host.client.send('guess', 'answer-video-id');
    host.client.send('guess', { videoId: { toString: 'answer-video-id' } });
    host.client.send('guess', { videoId: 'not-in-the-playlist' });
    const rejections = await waitForMessage(host.received, GameServerMessage.GuessRejected, 4);

    expect(rejections).toEqual([
      { reason: GuessRejectionReason.InvalidGuess },
      { reason: GuessRejectionReason.InvalidGuess },
      { reason: GuessRejectionReason.InvalidGuess },
      { reason: GuessRejectionReason.UnknownVideo },
    ]);
    const guestRejections = guest.received.filter(
      (message) => message.type === GameServerMessage.GuessRejected,
    );
    expect(guestRejections).toEqual([]);
    expect(room.state.players.get(host.client.sessionId)?.hasLockedIn).toBe(false);

    host.client.send('guess', { videoId: ANSWER.videoId });
    await waitFor(() => room.state.players.get(host.client.sessionId)?.hasLockedIn === true, 'lock-in');
  });

  it('lets only the host move on, and finishes with sorted standings', async () => {
    const room = await createRoom({ speedBonusEnabled: false });
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad(room, [host, guest]);
    host.client.send('guess', { videoId: DECOY.videoId });
    guest.client.send('guess', { videoId: ANSWER.videoId });
    await waitForMessage(host.received, GameServerMessage.RoundReveal);

    guest.client.send('next');
    await room.waitForNextMessage();
    expect(room.state.phase).toBe(RoomPhase.Reveal);

    host.client.send('next');
    const roundStarts = await waitForMessage(guest.received, GameServerMessage.RoundStart, 2);
    expect(roundStarts[1]).toEqual({ roundIndex: 2, thumbnailUrl: SECOND.thumbnailUrl });
    host.client.send('thumbnail:loaded', { roundIndex: 2 });
    guest.client.send('thumbnail:loaded', { roundIndex: 2 });
    await waitForMessage(guest.received, GameServerMessage.RoundTimer, 2);
    host.client.send('guess', { videoId: DECOY.videoId });
    guest.client.send('guess', { videoId: SECOND.videoId });
    await waitForMessage(host.received, GameServerMessage.RoundReveal, 2);

    host.client.send('next');
    const [finished] = await waitForMessage(guest.received, GameServerMessage.GameFinished);

    expect(finished).toEqual({
      standings: [
        { sessionId: guest.client.sessionId, nickname: 'Guest', score: 10_000, rank: 1 },
        { sessionId: host.client.sessionId, nickname: 'Host', score: 1_000, rank: 2 },
      ],
    });
    expect(room.state.phase).toBe(RoomPhase.Finished);
  });

  it('plays again in the same room: back to the lobby, scores reset, unplayed videos first', async () => {
    const room = await createRoom({ roundCount: 1, speedBonusEnabled: false });
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad(room, [host, guest]);
    host.client.send('guess', { videoId: ANSWER.videoId });
    guest.client.send('guess', { videoId: ANSWER.videoId });
    await waitForMessage(guest.received, GameServerMessage.RoundReveal);
    host.client.send('next');
    await waitForMessage(guest.received, GameServerMessage.GameFinished);

    guest.client.send('play-again');
    await room.waitForNextMessage();
    expect(room.state.phase).toBe(RoomPhase.Finished);

    host.client.send('play-again');
    await waitForMessage(guest.received, GameServerMessage.GameRestarted);
    await waitFor(() => room.state.phase === RoomPhase.Lobby, 'the lobby');
    expect(room.state.roundIndex).toBe(0);
    expect(room.state.lockedInCount).toBe(0);
    for (const player of room.state.players.values()) {
      expect(player.score).toBe(0);
      expect(player.hasLockedIn).toBe(false);
    }
    expect(room.state.hostSessionId).toBe(host.client.sessionId);
    expect(room.state.players.size).toBe(2);

    host.client.send('start');
    const roundStarts = await waitForMessage(guest.received, GameServerMessage.RoundStart, 2);
    expect(roundStarts[1]).toEqual({ roundIndex: 1, thumbnailUrl: SECOND.thumbnailUrl });
  });

  it('ignores play-again before the game is over', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad(room, [host, guest]);

    host.client.send('play-again');
    await room.waitForNextMessage();

    expect(room.state.phase).toBe(RoomPhase.Round);
    expect(room.state.roundIndex).toBe(1);
    const restarted = guest.received.filter(
      (message) => message.type === GameServerMessage.GameRestarted,
    );
    expect(restarted).toEqual([]);
  });

  it('ends the round when the only player still guessing leaves', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad(room, [host, guest]);

    host.client.send('guess', { videoId: ANSWER.videoId });
    await waitFor(() => room.state.players.get(host.client.sessionId)?.hasLockedIn === true, 'lock-in');
    await guest.client.leave();

    const [reveal] = await waitForMessage(host.received, GameServerMessage.RoundReveal);
    expect(Object.keys((reveal as { scores: object }).scores)).toEqual([host.client.sessionId]);
  });

  it('passes host mid-round, and the new host moves the game on', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad(room, [host, guest]);

    await host.client.leave();
    await waitFor(() => room.state.hostSessionId === guest.client.sessionId, 'host migration');
    guest.client.send('guess', { videoId: ANSWER.videoId });
    await waitForMessage(guest.received, GameServerMessage.RoundReveal);

    guest.client.send('next');
    const roundStarts = await waitForMessage(guest.received, GameServerMessage.RoundStart, 2);
    expect((roundStarts[1] as { roundIndex: number }).roundIndex).toBe(2);
  });

  it('never lets a player who has not locked in see the answer before the reveal', async () => {
    const room = await createRoom({ guessVisibility: GuessVisibility.Live });
    const host = await join(room, 'Host');
    const guesser = await join(room, 'Guesser');
    const observer = await join(room, 'Observer');

    // Every frame the observer's socket receives, raw: messages and state patches alike.
    const frames: Buffer[] = [];
    let capturing = true;
    const socket = (observer.client.connection.transport as unknown as {
      ws: { addEventListener(type: 'message', listener: (event: { data: ArrayBuffer }) => void): void };
    }).ws;
    socket.addEventListener('message', (event) => {
      if (capturing) {
        frames.push(Buffer.from(event.data));
      }
    });
    const stateSnapshots: string[] = [];
    observer.client.onStateChange((state) => {
      if (capturing) {
        stateSnapshots.push(JSON.stringify(state.toJSON()));
      }
    });

    await startAndLoad(room, [host, guesser, observer]);
    host.client.send('guess', { videoId: ANSWER.videoId });
    guesser.client.send('guess', { videoId: ANSWER.videoId });
    await waitForMessage(observer.received, GameServerMessage.GuessLocked, 2);
    await waitForMessage(guesser.received, GameServerMessage.GuessLocked, 2);
    await room.waitForNextPatch();
    await new Promise((resolve) => setTimeout(resolve, 100));
    capturing = false;
    const observedMessages = [...observer.received];

    observer.client.send('guess', { videoId: DECOY.videoId });
    const [reveal] = await waitForMessage(observer.received, GameServerMessage.RoundReveal);

    // The round really did carry the secret, and other players really did pick it.
    expect((reveal as { answer: unknown }).answer).toEqual(ANSWER);
    expect(guesser.received).toContainEqual({
      type: GameServerMessage.GuessLocked,
      payload: {
        sessionId: host.client.sessionId,
        videoId: ANSWER.videoId,
        channelId: ANSWER.channelId,
      },
    });
    // The capture saw the round: its thumbnail, its lock-ins and its state.
    const everything = Buffer.concat(frames);
    expect(everything.includes(ANSWER.thumbnailUrl)).toBe(true);
    expect(observedMessages.map((message) => message.type)).toEqual([
      GameServerMessage.RoundStart,
      GameServerMessage.RoundTimer,
      GameServerMessage.GuessLocked,
      GameServerMessage.GuessLocked,
    ]);
    expect(stateSnapshots.some((snapshot) => snapshot.includes('"phase":"round"'))).toBe(true);

    for (const secret of [ANSWER.videoId, ANSWER.title, ANSWER.channelId, ANSWER.channelTitle]) {
      const inFrames = everything.includes(secret);
      expect({ secret, inFrames }).toEqual({ secret, inFrames: false });
      for (const message of observedMessages) {
        expect(JSON.stringify(message.payload)).not.toContain(secret);
      }
      for (const snapshot of stateSnapshots) {
        expect(snapshot).not.toContain(secret);
      }
    }
  });

  function activeTimers(room: Room<GameRoomState>): number {
    return room.clock.delayed.filter((delayed) => delayed.active).length;
  }

  /** Disposes the room, then drives its clock ten minutes on: nothing may fire or be sent. */
  async function expectNothingAfterDispose(room: Room<GameRoomState>): Promise<void> {
    const broadcast = jest.spyOn(room, 'broadcast');
    const phase = room.state.phase;
    const roundEndsAt = room.state.roundEndsAt;

    await room.disconnect();

    expect(activeTimers(room)).toBe(0);
    const later = Date.now() + 10 * 60_000;
    // The clock reads the time through `now`; pretend ten minutes passed, then tick it.
    (room.clock as unknown as { now: () => number }).now = () => later;
    room.clock.tick();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(broadcast).not.toHaveBeenCalled();
    expect(room.state.phase).toBe(phase);
    expect(room.state.roundEndsAt).toBe(roundEndsAt);
  }

  it('fires nothing after disposal during the thumbnail wait', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    host.client.send('start');
    await waitForMessage(host.received, GameServerMessage.RoundStart);
    // The thumbnail wait is pending on the room's own clock, not on a raw setTimeout.
    expect(activeTimers(room)).toBeGreaterThan(0);

    await expectNothingAfterDispose(room);
  });

  it('fires nothing after disposal while the round timer runs', async () => {
    const room = await createRoom();
    const host = await join(room, 'Host');
    await startAndLoad(room, [host]);
    expect(room.state.roundEndsAt).toBeGreaterThan(0);
    expect(activeTimers(room)).toBeGreaterThan(0);

    await expectNothingAfterDispose(room);
  });

  it('fires nothing after disposal while a countdown-shortened timer runs', async () => {
    const room = await createRoom({
      roundTimerSeconds: 60,
      firstLockInCountdownEnabled: true,
      firstLockInCountdownSeconds: 5,
    });
    const host = await join(room, 'Host');
    const guest = await join(room, 'Guest');
    await startAndLoad(room, [host, guest]);
    const fullDeadline = room.state.roundEndsAt;
    host.client.send('guess', { videoId: ANSWER.videoId });
    await waitForMessage(guest.received, GameServerMessage.RoundTimer, 2);
    expect(room.state.roundEndsAt).toBeLessThan(fullDeadline);
    expect(activeTimers(room)).toBeGreaterThan(0);

    await expectNothingAfterDispose(room);
  });
});
