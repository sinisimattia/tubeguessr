import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { fakeGameRoom } from '~/test/fakeGameRoom';
import { GameClientMessage, GameRefusalReason, GameServerMessage } from '~/types';
import type { GameRoomListener } from '~/types';

const IMPORT_ID = 'import-1' as PlaylistImportId;
const GONE_IMPORT_ID = 'gone' as PlaylistImportId;

/** What the fake `Client` was asked, and what it answers. */
const calls = vi.hoisted(() => ({
  constructed: [] as string[],
  create: [] as { roomName: string; options: unknown }[],
  joinById: [] as { roomId: string; options: unknown }[],
  reconnect: [] as string[],
  failure: null as Error | null,
}));

vi.mock('colyseus.js', () => {
  class Client {
    public constructor(url: string) {
      calls.constructed.push(url);
    }

    public create(roomName: string, options: unknown): Promise<{ roomId: string }> {
      calls.create.push({ roomName, options });
      return calls.failure === null ? Promise.resolve({ roomId: 'room-1' }) : Promise.reject(calls.failure);
    }

    public reconnect(token: string): Promise<{ roomId: string }> {
      calls.reconnect.push(token);
      return calls.failure === null
        ? Promise.resolve({ roomId: token.split(':')[0] ?? '' })
        : Promise.reject(calls.failure);
    }

    public joinById(roomId: string, options: unknown): Promise<{ roomId: string }> {
      calls.joinById.push({ roomId, options });
      return calls.failure === null ? Promise.resolve({ roomId }) : Promise.reject(calls.failure);
    }
  }
  class MatchMakeError extends Error {
    public constructor(message: string, public readonly code: number) {
      super(message);
    }
  }
  class ServerError extends Error {
    public constructor(public readonly code: number, message: string) {
      super(message);
    }
  }
  return { Client, MatchMakeError, ServerError };
});

// Imported after the mock is registered, which `vi.mock` hoisting guarantees.
const { MatchMakeError, ServerError } = await import('colyseus.js');
const {
  acknowledgeThumbnail,
  createGame,
  joinGame,
  kickPlayer,
  listenToRoom,
  reconnectGame,
  requestNextRound,
  requestPlayAgain,
  sendGuess,
  skipRound,
  startGame,
} = await import('../game.fetchers');
const { GameServerRefusal } = await import('../GameServerRefusal');

describe('game fetchers', () => {
  beforeEach(() => {
    calls.constructed.length = 0;
    calls.create.length = 0;
    calls.joinById.length = 0;
    calls.reconnect.length = 0;
    calls.failure = null;
  });

  describe('createGame', () => {
    it('creates the `game` room with the import, the settings and the nickname', async () => {
      const settings = {
        ...defaultGameSettings(),
        mode: GameMode.GuessTheChannel,
        guessVisibility: GuessVisibility.Live,
      };

      const room = await createGame('ws://game.test', IMPORT_ID, settings, 'Ada');

      expect(room.roomId).toBe('room-1');
      expect(calls.constructed).toEqual(['ws://game.test']);
      expect(calls.create).toEqual([
        { roomName: 'game', options: { importId: IMPORT_ID, settings, nickname: 'Ada' } },
      ]);
    });

    it('turns a matchmaker refusal into a GameServerRefusal carrying the reason', async () => {
      calls.failure = new MatchMakeError('PlaylistImportNotFoundError', 4404);

      await expect(createGame('ws://game.test', GONE_IMPORT_ID, defaultGameSettings(), 'Ada'))
        .rejects.toMatchObject({ reason: GameRefusalReason.ImportNotFound });
      await expect(createGame('ws://game.test', GONE_IMPORT_ID, defaultGameSettings(), 'Ada'))
        .rejects.toBeInstanceOf(GameServerRefusal);
    });

    it('turns a refusal raised while joining the new room the same way', async () => {
      calls.failure = new ServerError(4422, 'InvalidNicknameError');

      await expect(createGame('ws://game.test', IMPORT_ID, defaultGameSettings(), ' '))
        .rejects.toMatchObject({ reason: GameRefusalReason.InvalidNickname });
    });

    it('reads a failure with no code as a server that could not be reached', async () => {
      calls.failure = new TypeError('Failed to fetch');

      await expect(createGame('ws://game.test', IMPORT_ID, defaultGameSettings(), 'Ada'))
        .rejects.toMatchObject({ reason: GameRefusalReason.Unavailable });
    });
  });

  describe('joinGame', () => {
    it('joins the room by id with the nickname', async () => {
      const room = await joinGame('ws://game.test', 'room-9', 'Grace');

      expect(room.roomId).toBe('room-9');
      expect(calls.joinById).toEqual([{ roomId: 'room-9', options: { nickname: 'Grace' } }]);
    });

    it('turns a refusal into a GameServerRefusal', async () => {
      calls.failure = new ServerError(4422, 'InvalidNicknameError');

      await expect(joinGame('ws://game.test', 'room-9', ''))
        .rejects.toMatchObject({ reason: GameRefusalReason.InvalidNickname });
    });
  });

  describe('reconnectGame', () => {
    it('reconnects with the token, on the configured server', async () => {
      const room = await reconnectGame('ws://game.test', 'room-9:token');

      expect(room.roomId).toBe('room-9');
      expect(calls.constructed).toEqual(['ws://game.test']);
      expect(calls.reconnect).toEqual(['room-9:token']);
    });

    it('turns any failure into a GameServerRefusal', async () => {
      calls.failure = new Error('room "room-9" not found');

      await expect(reconnectGame('ws://game.test', 'room-9:token'))
        .rejects.toMatchObject({ reason: GameRefusalReason.Unavailable });
    });
  });

  describe('listenToRoom', () => {
    function recordingListener(): { listener: GameRoomListener; heard: [string, unknown][] } {
      const heard: [string, unknown][] = [];
      const record = (name: string) => (value?: unknown) => {
        heard.push([name, value]);
      };
      return {
        heard,
        listener: {
          snapshot: record('snapshot'),
          roundStart: record('roundStart'),
          roundTimer: record('roundTimer'),
          guessLocked: record('guessLocked'),
          guessRejected: record('guessRejected'),
          roundReveal: record('roundReveal'),
          gameFinished: record('gameFinished'),
          pickSummary: record('pickSummary'),
          viewerReveal: record('viewerReveal'),
          viewerFinished: record('viewerFinished'),
          gameRestarted: record('gameRestarted'),
          left: record('left'),
        },
      };
    }

    it('passes each server message to its own handler', () => {
      const fake = fakeGameRoom();
      const { listener, heard } = recordingListener();
      listenToRoom(fake.room, listener);

      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: 'u' });
      fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: 5 });
      fake.deliver(GameServerMessage.GuessLocked, { sessionId: 's' });
      fake.deliver(GameServerMessage.GuessRejected, { reason: 'unknown_video' });
      fake.deliver(GameServerMessage.GameFinished, { standings: [] });
      fake.deliver(GameServerMessage.GameRestarted, undefined);

      expect(heard).toEqual([
        ['roundStart', { roundIndex: 1, thumbnailUrl: 'u' }],
        ['roundTimer', { roundEndsAt: 5 }],
        ['guessLocked', { sessionId: 's' }],
        ['guessRejected', { reason: 'unknown_video' }],
        ['gameFinished', { standings: [] }],
        ['gameRestarted', undefined],
      ]);
    });

    it('reads the live state into plain data, players oldest first', () => {
      const fake = fakeGameRoom('room-1', 'session-self');
      const { listener, heard } = recordingListener();
      listenToRoom(fake.room, listener);

      fake.changeState((state) => {
        state.phase = RoomPhase.Round;
        state.roundIndex = 2;
        state.roundEndsAt = 42;
        state.players.set('session-early', {
          nickname: 'Early', score: 10, hasLockedIn: true, connectedAt: 0,
        });
      });

      expect(heard).toEqual([['snapshot', {
        phase: RoomPhase.Round,
        hostSessionId: 'session-self',
        roundIndex: 2,
        roundEndsAt: 42,
        importId: 'import-1',
        settings: {
          mode: 'regular',
          roundCount: 3,
          roundTimerSeconds: 30,
          guessVisibility: 'end_of_round',
          streamerMode: false,
        },
        players: [
          {
            sessionId: 'session-early', nickname: 'Early', score: 10, hasLockedIn: true, connectedAt: 0, spectator: false,
          },
          {
            sessionId: 'session-self', nickname: 'Ada', score: 0, hasLockedIn: false, connectedAt: 1, spectator: false,
          },
        ],
        viewerCount: 0,
        lockedInCount: 0,
      }]]);
    });

    it('reads a streamer room\'s setting, spectating seat and counts', () => {
      const fake = fakeGameRoom('room-1', 'session-self');
      const { listener, heard } = recordingListener();
      listenToRoom(fake.room, listener);

      fake.changeState((state) => {
        state.settings.streamerMode = true;
        state.players.set('session-self', {
          nickname: 'Ada', score: 0, hasLockedIn: false, connectedAt: 1, spectator: true,
        });
        state.viewerCount = 250;
        state.lockedInCount = 40;
      });

      expect(heard[0]?.[1]).toMatchObject({
        settings: { streamerMode: true },
        players: [{ sessionId: 'session-self', spectator: true }],
        viewerCount: 250,
        lockedInCount: 40,
      });
    });

    it('passes each streamer-room message to its own handler', () => {
      const fake = fakeGameRoom();
      const { listener, heard } = recordingListener();
      listenToRoom(fake.room, listener);
      const leaderboard = { top: [], own: null, total: 0 };

      fake.deliver(GameServerMessage.PickSummary, { lockedInCount: 1, viewerCount: 2, picks: [] });
      fake.deliver(GameServerMessage.ViewerReveal, { skipped: true, leaderboard });
      fake.deliver(GameServerMessage.ViewerFinished, { leaderboard });

      expect(heard).toEqual([
        ['pickSummary', { lockedInCount: 1, viewerCount: 2, picks: [] }],
        ['viewerReveal', { skipped: true, leaderboard }],
        ['viewerFinished', { leaderboard }],
      ]);
    });

    it('reads an empty import id as none', () => {
      const fake = fakeGameRoom();
      const { listener, heard } = recordingListener();
      listenToRoom(fake.room, listener);

      fake.changeState((state) => {
        state.importId = '';
      });

      expect(heard[0]?.[1]).toMatchObject({ importId: null });
    });

    it('reports the connection closing', () => {
      const fake = fakeGameRoom();
      const { listener, heard } = recordingListener();
      listenToRoom(fake.room, listener);

      fake.drop();

      expect(heard).toEqual([['left', 1006]]);
    });
  });

  describe('sending', () => {
    it('sends each client message under its name with its payload', () => {
      const fake = fakeGameRoom();

      startGame(fake.room);
      acknowledgeThumbnail(fake.room, 3);
      sendGuess(fake.room, { videoId: null, channelId: 'channel-1' });
      requestNextRound(fake.room);
      requestPlayAgain(fake.room);

      expect(fake.sent).toEqual([
        { type: GameClientMessage.Start, message: undefined },
        { type: GameClientMessage.ThumbnailLoaded, message: { roundIndex: 3 } },
        { type: GameClientMessage.Guess, message: { videoId: null, channelId: 'channel-1' } },
        { type: GameClientMessage.Next, message: undefined },
        { type: GameClientMessage.PlayAgain, message: undefined },
      ]);
    });

    it('sends only the two guess fields, whatever else the pick object carries', () => {
      const fake = fakeGameRoom();
      const pick = { videoId: 'v', channelId: 'c', title: 'leak' };

      sendGuess(fake.room, pick);

      expect(fake.sent[0]?.message).toEqual({ videoId: 'v', channelId: 'c' });
    });

    it('sends the streamer host\'s skip and kick', () => {
      const fake = fakeGameRoom();

      skipRound(fake.room);
      kickPlayer(fake.room, 'session-other');

      expect(fake.sent).toEqual([
        { type: GameClientMessage.Skip, message: undefined },
        { type: GameClientMessage.Kick, message: { sessionId: 'session-other' } },
      ]);
    });
  });
});
