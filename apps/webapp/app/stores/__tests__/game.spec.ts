import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { GameCloseCode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { GUESS_ANSWER_TIMEOUT_MILLISECONDS, useGameStore } from '~/stores/game';
import { GameServerRefusal } from '~/fetchers/GameServerRefusal';
import { readRoomReconnection, saveRoomReconnection } from '~/utils/roomReconnection';
import { fakeGameRoom } from '~/test/fakeGameRoom';
import type { FakeGameRoom } from '~/test/fakeGameRoom';
import {
  GameClientMessage,
  GameRefusalReason,
  GameServerMessage,
  GuessRejectionReason,
  RoomEndReason,
} from '~/types';
import type {
  Leaderboard,
  PickSummaryPayload,
  RoundRevealPayload,
  ViewerRevealPayload,
} from '~/types';

const fetchers = vi.hoisted(() => ({ reconnectGame: vi.fn() }));

// Only reconnecting is faked; listening and sending run for real against the fake room.
vi.mock('~/fetchers/game.fetchers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/fetchers/game.fetchers')>()),
  ...fetchers,
}));

const SERVER_URL = 'ws://game.test';

/** Lets the store's reaction to a dropped connection run. */
function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

const SELF = 'session-self';
const OTHER = 'session-other';

/** A room the store has adopted, with a second player already in it. */
function adoptedRoom(): FakeGameRoom {
  const fake = fakeGameRoom('room-1', SELF);
  useGameStore().adoptRoom(fake.room, 'Ada');
  fake.changeState((state) => {
    state.players.set(OTHER, { nickname: 'Grace', score: 0, hasLockedIn: false, connectedAt: 2 });
  });
  return fake;
}

/** Plays the server's part up to a running round. */
function startRound(fake: FakeGameRoom, roundIndex = 1): void {
  fake.deliver(GameServerMessage.RoundStart, {
    roundIndex,
    thumbnailUrl: `https://i.ytimg.com/vi/x${roundIndex}/maxresdefault.jpg`,
  });
  fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: 1_000_000 });
}

/** The second player, as the store lists them. */
function otherPlayer() {
  return useGameStore().players.find((player) => player.sessionId === OTHER);
}

function revealMessage(): RoundRevealPayload {
  const score = {
    basePoints: 5000, speedBonus: 250, total: 5250, channelCorrect: true, videoCorrect: true,
  };
  const miss = {
    basePoints: 0, speedBonus: 0, total: 0, channelCorrect: false, videoCorrect: false,
  };
  return {
    answer: makePlaylistVideoJSON({ videoId: 'answer', channelId: 'channel-1' }),
    scores: { [SELF]: score, [OTHER]: miss },
    picks: { [SELF]: 'answer', [OTHER]: null },
    channelPicks: { [SELF]: 'channel-1', [OTHER]: null },
  };
}

describe('game store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    sessionStorage.clear();
    fetchers.reconnectGame.mockReset();
  });

  describe('reconnecting', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const unavailable = () => new GameServerRefusal(GameRefusalReason.Unavailable);

    it('keeps what this tab needs to come back, and forgets it on leaving', async () => {
      const store = useGameStore();
      const { room } = fakeGameRoom('room-1', SELF);

      store.adoptRoom(room, 'Ada', SERVER_URL);
      expect(readRoomReconnection('room-1'))
        .toEqual({ token: room.reconnectionToken, nickname: 'Ada' });

      await store.leave();
      expect(readRoomReconnection('room-1')).toBeNull();
    });

    it('comes back into the room as the same player when the connection drops', async () => {
      const store = useGameStore();
      const dropped = fakeGameRoom('room-1', SELF);
      const back = fakeGameRoom('room-1', SELF);
      fetchers.reconnectGame.mockResolvedValue(back.room);
      store.adoptRoom(dropped.room, 'Ada', SERVER_URL);

      dropped.drop();
      expect(store.reconnecting).toBe(true);
      expect(store.connectionLost).toBe(false);
      await vi.waitFor(() => expect(store.room).toBe(back.room));

      expect(fetchers.reconnectGame)
        .toHaveBeenCalledWith(SERVER_URL, dropped.room.reconnectionToken);
      expect(store.reconnecting).toBe(false);
      expect(store.connectionLost).toBe(false);
      expect(store.nickname).toBe('Ada');
      expect(back.registeredTypes().sort()).toEqual(Object.values(GameServerMessage).sort());
    });

    it('keeps trying for a while, then gives up and forgets the room', async () => {
      vi.useFakeTimers();
      const store = useGameStore();
      const dropped = fakeGameRoom('room-1', SELF);
      fetchers.reconnectGame.mockRejectedValue(unavailable());
      store.adoptRoom(dropped.room, 'Ada', SERVER_URL);

      dropped.drop();
      await vi.advanceTimersByTimeAsync(20_000);

      expect(fetchers.reconnectGame.mock.calls.length).toBeGreaterThan(1);
      expect(store.reconnecting).toBe(false);
      expect(store.connectionLost).toBe(true);
      expect(readRoomReconnection('room-1')).toBeNull();
    });

    it('does not try to get back into a room the server closed on purpose', async () => {
      const store = useGameStore();
      const closed = fakeGameRoom('room-1', SELF);
      store.adoptRoom(closed.room, 'Ada', SERVER_URL);

      closed.drop(4000);
      await vi.waitFor(() => expect(store.connectionLost).toBe(true));

      expect(fetchers.reconnectGame).not.toHaveBeenCalled();
      expect(store.reconnecting).toBe(false);
      expect(readRoomReconnection('room-1')).toBeNull();
    });

    it('gives up on an attempt that never answers, and still reports the loss in time', async () => {
      vi.useFakeTimers();
      const store = useGameStore();
      const dropped = fakeGameRoom('room-1', SELF);
      fetchers.reconnectGame.mockReturnValue(new Promise(() => undefined));
      store.adoptRoom(dropped.room, 'Ada', SERVER_URL);

      dropped.drop();
      await vi.advanceTimersByTimeAsync(20_000);

      expect(store.reconnecting).toBe(false);
      expect(store.connectionLost).toBe(true);
    });

    it('stops trying once the player leaves', async () => {
      vi.useFakeTimers();
      const store = useGameStore();
      const dropped = fakeGameRoom('room-1', SELF);
      fetchers.reconnectGame.mockRejectedValue(unavailable());
      store.adoptRoom(dropped.room, 'Ada', SERVER_URL);

      dropped.drop();
      await vi.advanceTimersByTimeAsync(0);
      await store.leave();
      const attempts = fetchers.reconnectGame.mock.calls.length;
      await vi.advanceTimersByTimeAsync(20_000);

      expect(fetchers.reconnectGame.mock.calls.length).toBe(attempts);
      expect(store.reconnecting).toBe(false);
      expect(store.connectionLost).toBe(false);
    });

    it('resumes a room this tab was in before a reload', async () => {
      const store = useGameStore();
      const back = fakeGameRoom('room-1', SELF);
      fetchers.reconnectGame.mockResolvedValue(back.room);
      saveRoomReconnection('room-1', { token: 'room-1:saved', nickname: 'Ada' });

      await expect(store.resume('room-1', SERVER_URL)).resolves.toBe(true);

      expect(fetchers.reconnectGame).toHaveBeenCalledWith(SERVER_URL, 'room-1:saved');
      expect(store.room).toBe(back.room);
      expect(store.nickname).toBe('Ada');
    });

    it('resumes nothing when this tab kept nothing for the room', async () => {
      await expect(useGameStore().resume('room-1', SERVER_URL)).resolves.toBe(false);

      expect(fetchers.reconnectGame).not.toHaveBeenCalled();
    });

    it('tries resuming more than once before giving up', async () => {
      vi.useFakeTimers();
      const back = fakeGameRoom('room-1', SELF);
      fetchers.reconnectGame
        .mockRejectedValueOnce(unavailable())
        .mockResolvedValueOnce(back.room);
      saveRoomReconnection('room-1', { token: 'room-1:saved', nickname: 'Ada' });

      const resumed = useGameStore().resume('room-1', SERVER_URL);
      await vi.advanceTimersByTimeAsync(5_000);

      await expect(resumed).resolves.toBe(true);
      expect(fetchers.reconnectGame).toHaveBeenCalledTimes(2);
    });

    it('forgets a room it can no longer resume', async () => {
      vi.useFakeTimers();
      fetchers.reconnectGame.mockRejectedValue(unavailable());
      saveRoomReconnection('room-1', { token: 'room-1:saved', nickname: 'Ada' });

      const resumed = useGameStore().resume('room-1', SERVER_URL);
      await vi.advanceTimersByTimeAsync(5_000);
      await expect(resumed).resolves.toBe(false);

      expect(useGameStore().room).toBeNull();
      expect(readRoomReconnection('room-1')).toBeNull();
    });
  });

  describe('holding the room', () => {
    it('starts with no room', () => {
      const store = useGameStore();

      expect(store.room).toBeNull();
      expect(store.roomId).toBeNull();
      expect(store.nickname).toBeNull();
      expect(store.sessionId).toBeNull();
      expect(store.phase).toBe(RoomPhase.Lobby);
    });

    it('holds the room it was handed, with the nickname it was joined under', () => {
      const store = useGameStore();
      const { room } = fakeGameRoom('room-1', SELF);

      store.adoptRoom(room, 'Ada');

      expect(store.room).toBe(room);
      expect(store.roomId).toBe('room-1');
      expect(store.sessionId).toBe(SELF);
      expect(store.nickname).toBe('Ada');
    });

    it('listens for every server message the moment it takes the room', () => {
      const fake = fakeGameRoom();

      useGameStore().adoptRoom(fake.room, 'Ada');

      expect(fake.registeredTypes().sort()).toEqual(Object.values(GameServerMessage).sort());
    });

    it('leaves the room it held before taking another', () => {
      const store = useGameStore();
      const first = fakeGameRoom('room-1');
      const second = fakeGameRoom('room-2');
      store.adoptRoom(first.room, 'Ada');

      store.adoptRoom(second.room, 'Ada');

      expect(first.leave).toHaveBeenCalledTimes(1);
      expect(second.leave).not.toHaveBeenCalled();
      expect(store.roomId).toBe('room-2');
      expect(store.connectionLost).toBe(false);
    });

    it('does not leave a room it is handed again', () => {
      const store = useGameStore();
      const { room, leave } = fakeGameRoom('room-1');
      store.adoptRoom(room, 'Ada');

      store.adoptRoom(room, 'Ada');

      expect(leave).not.toHaveBeenCalled();
    });

    it('leaves and forgets on request, without reading its own goodbye as a lost connection', async () => {
      const store = useGameStore();
      const fake = adoptedRoom();
      startRound(fake);

      await store.leave();

      expect(fake.leave).toHaveBeenCalledTimes(1);
      expect(store.room).toBeNull();
      expect(store.roomId).toBeNull();
      expect(store.nickname).toBeNull();
      expect(store.round).toBeNull();
      expect(store.players).toEqual([]);
      expect(store.connectionLost).toBe(false);
    });

    it('leaving with no room is a no-op', async () => {
      await expect(useGameStore().leave()).resolves.toBeUndefined();
    });

    it('notices when the server drops the connection', () => {
      const fake = adoptedRoom();

      fake.drop();

      expect(useGameStore().connectionLost).toBe(true);
    });
  });

  describe('reading the state', () => {
    it('reads the players, the host, the settings and the import out of the state', () => {
      adoptedRoom();
      const store = useGameStore();

      expect(store.players.map((player) => player.nickname)).toEqual(['Ada', 'Grace']);
      expect(store.hostSessionId).toBe(SELF);
      expect(store.isHost).toBe(true);
      expect(store.settings?.roundCount).toBe(3);
      expect(store.importId).toBe('import-1');
    });

    it('lists the players oldest first, whatever order the state keeps them in', () => {
      const fake = adoptedRoom();

      fake.changeState((state) => {
        state.players.set('session-early', { nickname: 'Early', score: 0, hasLockedIn: false, connectedAt: 0 });
      });

      expect(useGameStore().players.map((player) => player.nickname)).toEqual(['Early', 'Ada', 'Grace']);
    });

    it('takes the phase from the state until a message says otherwise', () => {
      const fake = adoptedRoom();

      fake.changeState((state) => {
        state.phase = RoomPhase.Reveal;
      });

      expect(useGameStore().phase).toBe(RoomPhase.Reveal);
    });
  });

  describe('applying messages', () => {
    it('applies round:start before the state patch arrives', () => {
      const fake = adoptedRoom();
      const store = useGameStore();

      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: 'https://i.ytimg.com/vi/a/0.jpg' });

      expect(store.phase).toBe(RoomPhase.Round);
      expect(store.round).toEqual({ roundIndex: 1, thumbnailUrl: 'https://i.ytimg.com/vi/a/0.jpg' });
      expect(store.roundEndsAt).toBe(0);
    });

    it('keeps the message phase when a later patch carries the same round', () => {
      const fake = adoptedRoom();
      startRound(fake);

      fake.changeState((state) => {
        state.phase = RoomPhase.Round;
        state.roundIndex = 1;
      });

      expect(useGameStore().phase).toBe(RoomPhase.Round);
    });

    it('applies round:timer, including a countdown that shortens it', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake);
      expect(store.roundEndsAt).toBe(1_000_000);

      fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: 900_000 });

      expect(store.roundEndsAt).toBe(900_000);
    });

    it('applies guess:locked, with and without a pick', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake);

      fake.deliver(GameServerMessage.GuessLocked, { sessionId: OTHER });
      expect(store.lockedPicks).toEqual({ [OTHER]: null });
      expect(store.players.find((player) => player.sessionId === OTHER)?.hasLockedIn).toBe(true);

      fake.deliver(GameServerMessage.GuessLocked, { sessionId: OTHER, videoId: 'v-1', channelId: 'c-1' });
      expect(store.lockedPicks).toEqual({ [OTHER]: { videoId: 'v-1', channelId: 'c-1' } });
    });

    it('does not trust a lock-in the state still carries from the previous round', () => {
      const fake = adoptedRoom();
      startRound(fake, 1);
      fake.changeState((state) => {
        state.phase = RoomPhase.Round;
        state.roundIndex = 1;
        state.players.set(OTHER, { nickname: 'Grace', score: 0, hasLockedIn: true, connectedAt: 2 });
      });
      expect(otherPlayer()?.hasLockedIn).toBe(true);

      // Round 2 begins; the patch resetting hasLockedIn has not arrived yet.
      startRound(fake, 2);

      expect(otherPlayer()?.hasLockedIn).toBe(false);
    });

    it('applies round:reveal and forgets the round\'s live picks', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake);
      fake.deliver(GameServerMessage.GuessLocked, { sessionId: OTHER });

      fake.deliver(GameServerMessage.RoundReveal, revealMessage());

      expect(store.phase).toBe(RoomPhase.Reveal);
      expect(store.reveal).toEqual(revealMessage());
      expect(store.roundEndsAt).toBe(0);
    });

    it('applies game:finished', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      const standings = [
        { sessionId: SELF, nickname: 'Ada', score: 5250, rank: 1 },
        { sessionId: OTHER, nickname: 'Grace', score: 0, rank: 2 },
      ];

      fake.deliver(GameServerMessage.GameFinished, { standings });

      expect(store.phase).toBe(RoomPhase.Finished);
      expect(store.standings).toEqual(standings);
    });

    it('reads standings from the state for a player who arrives after the game finished', () => {
      const fake = adoptedRoom();

      fake.changeState((state) => {
        state.phase = RoomPhase.Finished;
        state.players.set(OTHER, { nickname: 'Grace', score: 900, hasLockedIn: false, connectedAt: 2 });
      });

      expect(useGameStore().standings).toEqual([
        { sessionId: OTHER, nickname: 'Grace', score: 900, rank: 1 },
        { sessionId: SELF, nickname: 'Ada', score: 0, rank: 2 },
      ]);
    });

    it('ranks tied players alike when it reads the standings from the state', () => {
      const fake = adoptedRoom();

      fake.changeState((state) => {
        state.phase = RoomPhase.Finished;
        state.players.set(OTHER, { nickname: 'Grace', score: 0, hasLockedIn: false, connectedAt: 2 });
      });

      expect(useGameStore().standings?.map((standing) => standing.rank)).toEqual([1, 1]);
    });

    it('goes back to the lobby on game:restarted, forgetting the game that ended', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake, 1);
      store.acknowledgeThumbnail(1);
      fake.deliver(GameServerMessage.RoundReveal, revealMessage());
      fake.deliver(GameServerMessage.GameFinished, {
        standings: [{ sessionId: SELF, nickname: 'Ada', score: 5250, rank: 1 }],
      });

      fake.deliver(GameServerMessage.GameRestarted, undefined);

      expect(store.phase).toBe(RoomPhase.Lobby);
      expect(store.standings).toBeNull();
      expect(store.reveal).toBeNull();
      expect(store.round).toBeNull();
      expect(store.viewerStandings).toBeNull();

      // The new game's first round is round 1 again: its thumbnail must be acknowledged.
      startRound(fake, 1);
      store.acknowledgeThumbnail(1);
      expect(fake.sent.filter((sent) => sent.type === GameClientMessage.ThumbnailLoaded))
        .toHaveLength(2);
    });

    it('starts each round clean', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake, 1);
      store.guess({ videoId: 'v-1', channelId: 'c-1' });
      fake.deliver(GameServerMessage.GuessRejected, { reason: GuessRejectionReason.UnknownVideo });
      fake.deliver(GameServerMessage.RoundReveal, revealMessage());

      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 2, thumbnailUrl: 'https://i.ytimg.com/vi/b/0.jpg' });

      expect(store.reveal).toBeNull();
      expect(store.lockedPicks).toEqual({});
      expect(store.guessRejection).toBeNull();
      expect(store.awaitingLockIn).toBe(false);
    });
  });

  describe('sending', () => {
    it('asks the room to start', () => {
      const fake = adoptedRoom();

      useGameStore().start();

      expect(fake.sent).toEqual([{ type: GameClientMessage.Start, message: undefined }]);
    });

    it('acknowledges the current round\'s thumbnail once, tagged with its round', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake, 2);

      store.acknowledgeThumbnail(2);
      store.acknowledgeThumbnail(2);

      expect(fake.sent).toEqual([
        { type: GameClientMessage.ThumbnailLoaded, message: { roundIndex: 2 } },
      ]);
    });

    it('does not acknowledge a thumbnail for a round that is over', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake, 2);

      store.acknowledgeThumbnail(1);

      expect(fake.sent).toEqual([]);
    });

    it('sends a guess and waits for the lock-in', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake);

      store.guess({ videoId: 'v-1', channelId: 'c-1' });

      expect(fake.sent).toEqual([{ type: GameClientMessage.Guess, message: { videoId: 'v-1', channelId: 'c-1' } }]);
      expect(store.awaitingLockIn).toBe(true);
      expect(store.hasLockedIn).toBe(false);

      fake.changeState((state) => {
        state.phase = RoomPhase.Round;
        state.roundIndex = 1;
        state.players.set(SELF, { nickname: 'Ada', score: 0, hasLockedIn: true, connectedAt: 1 });
      });

      expect(store.hasLockedIn).toBe(true);
      expect(store.awaitingLockIn).toBe(false);
    });

    it('stops waiting for a lock-in the server never confirms, so the player can try again', () => {
      vi.useFakeTimers();
      try {
        const fake = adoptedRoom();
        const store = useGameStore();
        startRound(fake);
        store.guess({ videoId: 'v-1', channelId: 'c-1' });
        expect(store.awaitingLockIn).toBe(true);

        // A guess at the deadline edge is ignored by the server without a word.
        vi.advanceTimersByTime(GUESS_ANSWER_TIMEOUT_MILLISECONDS);

        expect(store.awaitingLockIn).toBe(false);
        store.guess({ videoId: 'v-2', channelId: 'c-1' });
        expect(fake.sent).toHaveLength(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not send a second guess while the first is out', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake);

      store.guess({ videoId: 'v-1', channelId: 'c-1' });
      store.guess({ videoId: 'v-2', channelId: 'c-1' });

      expect(fake.sent).toHaveLength(1);
    });

    it('lets the player guess again after a rejection, and says why', () => {
      const fake = adoptedRoom();
      const store = useGameStore();
      startRound(fake);
      store.guess({ videoId: 'v-1', channelId: 'c-1' });

      fake.deliver(GameServerMessage.GuessRejected, { reason: GuessRejectionReason.UnknownVideo });

      expect(store.guessRejection).toBe(GuessRejectionReason.UnknownVideo);
      expect(store.awaitingLockIn).toBe(false);
      store.guess({ videoId: 'v-2', channelId: 'c-1' });
      expect(fake.sent).toHaveLength(2);
      expect(store.guessRejection).toBeNull();
    });

    it('asks for the next round', () => {
      const fake = adoptedRoom();

      useGameStore().next();

      expect(fake.sent).toEqual([{ type: GameClientMessage.Next, message: undefined }]);
    });

    it('asks to play again', () => {
      const fake = adoptedRoom();

      useGameStore().playAgain();

      expect(fake.sent).toEqual([{ type: GameClientMessage.PlayAgain, message: undefined }]);
    });

    it('sends nothing without a room', () => {
      const store = useGameStore();

      expect(() => {
        store.start();
        store.next();
        store.playAgain();
        store.guess({ videoId: null, channelId: 'c-1' });
        store.acknowledgeThumbnail(1);
      }).not.toThrow();
    });
  });

  it('reads the visibility setting the room mirrors', () => {
    const fake = adoptedRoom();

    fake.changeState((state) => {
      state.settings.guessVisibility = GuessVisibility.Live;
    });

    expect(useGameStore().settings?.guessVisibility).toBe(GuessVisibility.Live);
  });
  describe('streamer rooms', () => {
    const HOST = 'session-host';

    /** A streamer room this tab joined as a viewer: its state holds only its own entry. */
    function viewerRoom(): FakeGameRoom {
      const fake = fakeGameRoom('room-1', SELF);
      useGameStore().adoptRoom(fake.room, 'Ada', SERVER_URL);
      fake.changeState((state) => {
        state.hostSessionId = HOST;
        state.settings.streamerMode = true;
        state.viewerCount = 2;
        state.lockedInCount = 0;
      });
      return fake;
    }

    function summary(lockedInCount = 1): PickSummaryPayload {
      return {
        lockedInCount,
        viewerCount: 2,
        picks: [{ videoId: 'v-1', channelId: 'c-1', count: lockedInCount }],
      };
    }

    function leaderboard(): Leaderboard {
      return {
        top: [{ sessionId: OTHER, nickname: 'Grace', score: 5000, rank: 1 }],
        own: { sessionId: SELF, nickname: 'Ada', score: 0, rank: 2 },
        total: 2,
      };
    }

    function viewerReveal(skipped = false): ViewerRevealPayload {
      return {
        answer: makePlaylistVideoJSON({ videoId: 'answer', channelId: 'channel-1' }),
        skipped,
        leaderboard: leaderboard(),
        own: null,
        picks: summary(),
      };
    }

    it('reads a normal room as one', () => {
      adoptedRoom();
      const store = useGameStore();

      expect(store.isStreamerRoom).toBe(false);
      expect(store.viewerCount).toBe(0);
      expect(store.lockedInCount).toBe(0);
    });

    it('reads the setting, the viewer count and the locked-in count out of the state', () => {
      const fake = viewerRoom();
      const store = useGameStore();

      fake.changeState((state) => {
        state.lockedInCount = 1;
      });

      expect(store.isStreamerRoom).toBe(true);
      expect(store.isHost).toBe(false);
      expect(store.viewerCount).toBe(2);
      expect(store.lockedInCount).toBe(1);
      expect(store.players.map((player) => player.nickname)).toEqual(['Ada']);
    });

    it('knows the host seat is a spectator', () => {
      const fake = fakeGameRoom('room-1', HOST);
      useGameStore().adoptRoom(fake.room, 'Streamer');
      fake.changeState((state) => {
        state.hostSessionId = HOST;
        state.players.set(HOST, { nickname: 'Streamer', score: 0, hasLockedIn: false, connectedAt: 1, spectator: true });
        state.players.set(SELF, { nickname: 'Ada', score: 0, hasLockedIn: false, connectedAt: 2 });
      });
      const store = useGameStore();

      expect(store.isStreamerRoom).toBe(true);
      expect(store.isHost).toBe(true);
      expect(store.players.map((player) => player.spectator)).toEqual([true, false]);
    });

    it('applies pick:summary, and forgets it when the next round starts', () => {
      const fake = viewerRoom();
      const store = useGameStore();
      startRound(fake, 1);

      fake.deliver(GameServerMessage.PickSummary, summary());
      expect(store.pickSummary).toEqual(summary());

      startRound(fake, 2);
      expect(store.pickSummary).toBeNull();
    });

    it('applies viewer:reveal as the round\'s reveal', () => {
      const fake = viewerRoom();
      const store = useGameStore();
      startRound(fake);
      store.guess({ videoId: 'v-1', channelId: 'c-1' });
      fake.deliver(GameServerMessage.PickSummary, summary());

      fake.deliver(GameServerMessage.ViewerReveal, viewerReveal());

      expect(store.phase).toBe(RoomPhase.Reveal);
      expect(store.viewerReveal).toEqual(viewerReveal());
      expect(store.reveal).toBeNull();
      expect(store.pickSummary).toBeNull();
      expect(store.roundEndsAt).toBe(0);
      expect(store.awaitingLockIn).toBe(false);
    });

    it('keeps a skipped round\'s reveal marked as skipped', () => {
      const fake = viewerRoom();
      startRound(fake);

      fake.deliver(GameServerMessage.ViewerReveal, viewerReveal(true));

      expect(useGameStore().viewerReveal?.skipped).toBe(true);
    });

    it('applies viewer:finished as the final leaderboard', () => {
      const fake = viewerRoom();
      const store = useGameStore();
      fake.deliver(GameServerMessage.ViewerReveal, viewerReveal());

      fake.deliver(GameServerMessage.ViewerFinished, { leaderboard: leaderboard() });

      expect(store.phase).toBe(RoomPhase.Finished);
      expect(store.viewerStandings).toEqual(leaderboard());
      expect(store.viewerReveal).toBeNull();
    });

    it('starts the next round without the last reveal', () => {
      const fake = viewerRoom();
      const store = useGameStore();
      fake.deliver(GameServerMessage.ViewerReveal, viewerReveal());

      startRound(fake, 2);

      expect(store.viewerReveal).toBeNull();
      expect(store.phase).toBe(RoomPhase.Round);
    });

    it('asks the room to skip the round', () => {
      const fake = viewerRoom();

      useGameStore().skipRound();

      expect(fake.sent).toEqual([{ type: GameClientMessage.Skip, message: undefined }]);
    });

    it('asks the room to remove a viewer', () => {
      const fake = viewerRoom();

      useGameStore().kickPlayer(OTHER);

      expect(fake.sent).toEqual([{ type: GameClientMessage.Kick, message: { sessionId: OTHER } }]);
    });

    it('sends neither verb without a room', () => {
      const store = useGameStore();

      expect(() => {
        store.skipRound();
        store.kickPlayer(OTHER);
      }).not.toThrow();
    });

    it('does not try to get back in after being removed by the host, and says so', async () => {
      const fake = viewerRoom();
      const store = useGameStore();

      fake.drop(GameCloseCode.Kicked);
      await flushMicrotasks();

      expect(fetchers.reconnectGame).not.toHaveBeenCalled();
      expect(store.reconnecting).toBe(false);
      expect(store.endedReason).toBe(RoomEndReason.Kicked);
      expect(readRoomReconnection('room-1')).toBeNull();
    });

    it('does not try to get back in after the streamer closed the room, and says so', async () => {
      const fake = viewerRoom();
      const store = useGameStore();

      fake.drop(GameCloseCode.ClosedByHost);
      await flushMicrotasks();

      expect(fetchers.reconnectGame).not.toHaveBeenCalled();
      expect(store.reconnecting).toBe(false);
      expect(store.endedReason).toBe(RoomEndReason.ClosedByHost);
      expect(readRoomReconnection('room-1')).toBeNull();
    });

    it('forgets everything streamer-specific on leaving', async () => {
      const fake = viewerRoom();
      const store = useGameStore();
      startRound(fake);
      fake.deliver(GameServerMessage.PickSummary, summary());
      fake.deliver(GameServerMessage.ViewerFinished, { leaderboard: leaderboard() });
      fake.drop(GameCloseCode.Kicked);

      await store.leave();

      expect(store.pickSummary).toBeNull();
      expect(store.viewerStandings).toBeNull();
      expect(store.viewerReveal).toBeNull();
      expect(store.endedReason).toBeNull();
      expect(store.isStreamerRoom).toBe(false);
    });
  });
});
