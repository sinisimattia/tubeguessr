import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { GameServerRefusal } from '~/fetchers/GameServerRefusal';
import { useGame } from '~/composables/useGame';
import { useGameStore } from '~/stores/game';
import { stubNuxtAutoImports } from '~/test/stubNuxtAutoImports';
import { readRoomReconnection, saveRoomReconnection } from '~/utils/roomReconnection';
import { fakeGameRoom } from '~/test/fakeGameRoom';
import type { GameRoom } from '~/types';
import { GameClientMessage, GameRefusalReason, GameServerMessage } from '~/types';
import { RoomPhase } from '@tubeguessr/core/games/enums';

const fetchers = vi.hoisted(() => ({
  createGame: vi.fn(),
  joinGame: vi.fn(),
  reconnectGame: vi.fn(),
}));

// Only the two calls that open a connection are faked; listening and sending run for real
// against the fake room.
vi.mock('~/fetchers/game.fetchers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/fetchers/game.fetchers')>()),
  ...fetchers,
}));

const IMPORT_ID = 'import-1' as PlaylistImportId;
const GONE_IMPORT_ID = 'gone' as PlaylistImportId;

/** A room as far as the store and composable care. */
function fakeRoom(roomId: string): GameRoom {
  return fakeGameRoom(roomId).room;
}

describe('useGame', () => {
  beforeEach(() => {
    stubNuxtAutoImports();
    vi.stubGlobal('useRuntimeConfig', () => ({ public: { gameServerUrl: 'ws://game.test' } }));
    setActivePinia(createPinia());
    fetchers.createGame.mockReset();
    fetchers.joinGame.mockReset();
    fetchers.reconnectGame.mockReset();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts idle', () => {
    const { pending, refusal } = useGame();

    expect(pending.value).toBe(false);
    expect(refusal.value).toBeNull();
  });

  describe('reconnecting', () => {
    it('keeps what a reload needs to come back into the room it joined', async () => {
      const room = fakeRoom('room-1');
      fetchers.joinGame.mockResolvedValue(room);

      await useGame().join('room-1', 'Grace');

      expect(readRoomReconnection('room-1'))
        .toEqual({ token: room.reconnectionToken, nickname: 'Grace' });
    });

    it('resumes a room from before a reload on the configured server, pending meanwhile', async () => {
      const back = fakeRoom('room-1');
      let finish: (room: GameRoom) => void = () => undefined;
      fetchers.reconnectGame.mockReturnValue(new Promise<GameRoom>((resolve) => {
        finish = resolve;
      }));
      saveRoomReconnection('room-1', { token: 'room-1:saved', nickname: 'Grace' });
      const { resume, pending, isInRoom } = useGame();

      const resumed = resume('room-1');
      expect(pending.value).toBe(true);
      finish(back);

      await expect(resumed).resolves.toBe(true);
      expect(fetchers.reconnectGame).toHaveBeenCalledWith('ws://game.test', 'room-1:saved');
      expect(pending.value).toBe(false);
      expect(isInRoom('room-1')).toBe(true);
    });

    it('says when the connection is being recovered', async () => {
      const fake = fakeGameRoom('room-1');
      fetchers.joinGame.mockResolvedValue(fake.room);
      fetchers.reconnectGame.mockReturnValue(new Promise(() => undefined));
      const { join, reconnecting } = useGame();
      await join('room-1', 'Grace');
      expect(reconnecting.value).toBe(false);

      fake.drop();

      expect(reconnecting.value).toBe(true);
      await vi.waitFor(() => expect(fetchers.reconnectGame)
        .toHaveBeenCalledWith('ws://game.test', fake.room.reconnectionToken));
    });
  });

  describe('create', () => {
    it('asks the configured game server for the room and returns its id', async () => {
      fetchers.createGame.mockResolvedValue(fakeRoom('room-1'));
      const settings = defaultGameSettings();
      const { create } = useGame();

      const roomId = await create(IMPORT_ID, settings, 'Ada');

      expect(roomId).toBe('room-1');
      expect(fetchers.createGame).toHaveBeenCalledWith('ws://game.test', IMPORT_ID, settings, 'Ada');
    });

    it('hands the room to the store, so the room page can use the open connection', async () => {
      const room = fakeRoom('room-1');
      fetchers.createGame.mockResolvedValue(room);
      const { create } = useGame();

      await create(IMPORT_ID, defaultGameSettings(), 'Ada');

      expect(useGameStore().room).toBe(room);
      expect(useGameStore().nickname).toBe('Ada');
    });

    it('is pending while the server answers', async () => {
      fetchers.createGame.mockResolvedValue(fakeRoom('room-1'));
      const { create, pending } = useGame();

      const settled = create(IMPORT_ID, defaultGameSettings(), 'Ada');
      expect(pending.value).toBe(true);
      await settled;

      expect(pending.value).toBe(false);
    });

    it('returns null and exposes the reason when the server refuses', async () => {
      fetchers.createGame.mockRejectedValue(
        new GameServerRefusal(GameRefusalReason.ImportNotFound),
      );
      const { create, refusal, pending } = useGame();

      const roomId = await create(GONE_IMPORT_ID, defaultGameSettings(), 'Ada');

      expect(roomId).toBeNull();
      expect(refusal.value).toBe(GameRefusalReason.ImportNotFound);
      expect(pending.value).toBe(false);
      expect(useGameStore().room).toBeNull();
    });

    it('reads anything that is not a refusal as unexpected', async () => {
      fetchers.createGame.mockRejectedValue(new Error('boom'));
      const { create, refusal } = useGame();

      expect(await create(IMPORT_ID, defaultGameSettings(), 'Ada')).toBeNull();
      expect(refusal.value).toBe(GameRefusalReason.Unexpected);
    });

    it('clears an earlier refusal when it tries again', async () => {
      fetchers.createGame.mockRejectedValueOnce(
        new GameServerRefusal(GameRefusalReason.Unavailable),
      );
      fetchers.createGame.mockResolvedValueOnce(fakeRoom('room-1'));
      const { create, refusal } = useGame();

      await create(IMPORT_ID, defaultGameSettings(), 'Ada');
      expect(refusal.value).toBe(GameRefusalReason.Unavailable);
      await create(IMPORT_ID, defaultGameSettings(), 'Ada');

      expect(refusal.value).toBeNull();
    });
  });

  it('ignores a second create while one is in flight, so only one room is opened', async () => {
    fetchers.createGame.mockResolvedValue(fakeRoom('room-1'));
    const { create } = useGame();

    const first = create(IMPORT_ID, defaultGameSettings(), 'Ada');
    const second = create(IMPORT_ID, defaultGameSettings(), 'Ada');

    expect(await second).toBeNull();
    expect(await first).toBe('room-1');
    expect(fetchers.createGame).toHaveBeenCalledTimes(1);
  });

  it('ignores a join while a create is in flight', async () => {
    fetchers.createGame.mockResolvedValue(fakeRoom('room-1'));
    const { create, join } = useGame();

    const first = create(IMPORT_ID, defaultGameSettings(), 'Ada');
    expect(await join('room-9', 'Ada')).toBeNull();
    await first;

    expect(fetchers.joinGame).not.toHaveBeenCalled();
  });

  it('accepts a new attempt once the first has settled', async () => {
    fetchers.createGame.mockResolvedValue(fakeRoom('room-1'));
    const { create } = useGame();

    await create(IMPORT_ID, defaultGameSettings(), 'Ada');
    await create(IMPORT_ID, defaultGameSettings(), 'Ada');

    expect(fetchers.createGame).toHaveBeenCalledTimes(2);
  });

  describe('join', () => {
    it('joins by id, stores the room and returns the id', async () => {
      const room = fakeRoom('room-9');
      fetchers.joinGame.mockResolvedValue(room);
      const { join } = useGame();

      const roomId = await join('room-9', 'Grace');

      expect(roomId).toBe('room-9');
      expect(fetchers.joinGame).toHaveBeenCalledWith('ws://game.test', 'room-9', 'Grace');
      expect(useGameStore().room).toBe(room);
    });

    it('returns null and exposes the reason when the server refuses', async () => {
      fetchers.joinGame.mockRejectedValue(new GameServerRefusal(GameRefusalReason.InvalidNickname));
      const { join, refusal } = useGame();

      expect(await join('room-9', ' ')).toBeNull();
      expect(refusal.value).toBe(GameRefusalReason.InvalidNickname);
    });
  });

  describe('in the room', () => {
    it('knows whether it already holds a given room', () => {
      const { isInRoom } = useGame();
      useGameStore().adoptRoom(fakeRoom('room-1'), 'Ada');

      expect(isInRoom('room-1')).toBe(true);
      expect(isInRoom('room-2')).toBe(false);
    });

    it('shows what the store applied from the room', () => {
      const fake = fakeGameRoom('room-1', 'session-self');
      useGameStore().adoptRoom(fake.room, 'Ada');
      const game = useGame();

      fake.changeState(() => undefined);
      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: 'u' });
      fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: 99 });

      expect(game.phase.value).toBe(RoomPhase.Round);
      expect(game.round.value).toEqual({ roundIndex: 1, thumbnailUrl: 'u' });
      expect(game.roundEndsAt.value).toBe(99);
      expect(game.isHost.value).toBe(true);
      expect(game.sessionId.value).toBe('session-self');
      expect(game.players.value.map((player) => player.nickname)).toEqual(['Ada']);
      expect(game.importId.value).toBe('import-1');
    });

    it('sends the four player verbs through the held room', () => {
      const fake = fakeGameRoom('room-1');
      useGameStore().adoptRoom(fake.room, 'Ada');
      const game = useGame();

      game.startGame();
      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: 'u' });
      game.acknowledgeThumbnail(1);
      game.lockIn({ videoId: 'v', channelId: 'c' });
      game.nextRound();

      expect(fake.sent.map((sent) => sent.type)).toEqual([
        GameClientMessage.Start,
        GameClientMessage.ThumbnailLoaded,
        GameClientMessage.Guess,
        GameClientMessage.Next,
      ]);
    });

    it('shows a streamer room\'s counts, summary, reveal and end, and how it ended', () => {
      const fake = fakeGameRoom('room-1', 'session-self');
      useGameStore().adoptRoom(fake.room, 'Ada');
      const game = useGame();
      const leaderboard = {
        top: [{ sessionId: 'session-self', nickname: 'Ada', score: 10, rank: 1 }],
        own: { sessionId: 'session-self', nickname: 'Ada', score: 10, rank: 1 },
        total: 1,
      };
      const picks = { lockedInCount: 1, viewerCount: 3, picks: [] };

      fake.changeState((state) => {
        state.hostSessionId = 'session-host';
        state.settings.streamerMode = true;
        state.viewerCount = 3;
        state.lockedInCount = 1;
      });
      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: 'u' });
      fake.deliver(GameServerMessage.PickSummary, picks);

      expect(game.isStreamerRoom.value).toBe(true);
      expect(game.viewerCount.value).toBe(3);
      expect(game.lockedInCount.value).toBe(1);
      expect(game.pickSummary.value).toEqual(picks);

      fake.deliver(GameServerMessage.ViewerReveal, {
        answer: { videoId: 'a' }, skipped: true, leaderboard, own: null, picks,
      });
      expect(game.viewerReveal.value?.skipped).toBe(true);

      fake.deliver(GameServerMessage.ViewerFinished, { leaderboard });
      expect(game.viewerStandings.value).toEqual(leaderboard);
      expect(game.endedReason.value).toBeNull();
    });

    it('sends the host\'s two streamer verbs through the held room', () => {
      const fake = fakeGameRoom('room-1');
      useGameStore().adoptRoom(fake.room, 'Ada');
      const game = useGame();

      game.skipRound();
      game.kickPlayer('session-other');

      expect(fake.sent).toEqual([
        { type: GameClientMessage.Skip, message: undefined },
        { type: GameClientMessage.Kick, message: { sessionId: 'session-other' } },
      ]);
    });

    it('leaves the room and forgets it', async () => {
      const fake = fakeGameRoom('room-1');
      useGameStore().adoptRoom(fake.room, 'Ada');
      const { leaveRoom, isInRoom } = useGame();

      await leaveRoom();

      expect(fake.leave).toHaveBeenCalledTimes(1);
      expect(isInRoom('room-1')).toBe(false);
    });
  });
});
