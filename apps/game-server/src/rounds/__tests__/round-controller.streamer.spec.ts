import { GameServerMessage, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type {
  GameSettings,
  PickSummaryPayload,
  ViewerFinishedPayload,
  ViewerRevealPayload,
} from '@tubeguessr/core/games/types';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { GameRoomState } from '../../rooms/state/GameRoomState';
import { PlayerState } from '../../rooms/state/PlayerState';
import { RoundController } from '../RoundController';
import { ManualRoundClock } from '../testing/ManualRoundClock';
import { RecordingRoundMessenger } from '../testing/RecordingRoundMessenger';

const ROUND_TIMER_MS = 30_000;
const STREAMER_THUMBNAIL_CAP_MS = 5_000;

const VIDEOS = [
  makePlaylistVideoJSON({ videoId: 'video-1', channelId: 'channel-1' }),
  makePlaylistVideoJSON({ videoId: 'video-2', channelId: 'channel-1' }),
  makePlaylistVideoJSON({ videoId: 'video-3', channelId: 'channel-2' }),
];

/** Always draws 0, so the rounds play video-1, then video-2. */
const FIRST_IN_ORDER = { next: () => 0 };

const HOST = 'host';

interface Harness {
  controller: RoundController;
  state: GameRoomState;
  clock: ManualRoundClock;
  messenger: RecordingRoundMessenger;
}

/** A streamer room: the spectating host, then the viewers in join order. */
function makeHarness(
  overrides: Partial<GameSettings> = {},
  viewers: readonly string[] = ['ann', 'ben', 'cat'],
): Harness {
  const settings: GameSettings = {
    ...defaultGameSettings(),
    roundCount: 2,
    roundTimerSeconds: ROUND_TIMER_MS / 1000,
    speedBonusEnabled: false,
    streamerMode: true,
    ...overrides,
  };
  const state = new GameRoomState();
  addPlayer(state, HOST, 0, true);
  viewers.forEach((sessionId, index) => addPlayer(state, sessionId, index + 1, false));
  const clock = new ManualRoundClock();
  const messenger = new RecordingRoundMessenger();
  const controller = new RoundController({
    state,
    settings,
    videos: VIDEOS.map((video) => PlaylistVideo.fromJSON(video)),
    random: FIRST_IN_ORDER,
    clock,
    messenger,
    thumbnailLoadCapMs: STREAMER_THUMBNAIL_CAP_MS,
  });
  return { controller, state, clock, messenger };
}

function addPlayer(
  state: GameRoomState,
  sessionId: string,
  connectedAt: number,
  spectator: boolean,
): void {
  const player = new PlayerState();
  player.nickname = sessionId;
  player.connectedAt = connectedAt;
  player.spectator = spectator;
  state.players.set(sessionId, player);
}

function viewersOf(harness: Harness): string[] {
  return [...harness.state.players.entries()]
    .filter(([, player]) => !player.spectator)
    .map(([sessionId]) => sessionId);
}

/** Starts the game and has every viewer ack the thumbnail; the host never does. */
function startWithTimer(harness: Harness): void {
  harness.controller.start();
  for (const sessionId of viewersOf(harness)) {
    harness.controller.handleThumbnailLoaded(sessionId, { roundIndex: harness.state.roundIndex });
  }
}

function guess(harness: Harness, sessionId: string, videoId: string): void {
  harness.controller.handleGuess(sessionId, { videoId });
}

function sentTo<T>(harness: Harness, sessionId: string, type: GameServerMessage): T[] {
  return harness.messenger.receivedBy(sessionId, type) as T[];
}

describe('RoundController in a streamer room', () => {
  describe('the host as a spectator', () => {
    it('does not wait on the host’s thumbnail', () => {
      const harness = makeHarness();

      startWithTimer(harness);

      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toHaveLength(1);
    });

    it('waits at most the cap it was given for slow thumbnails', () => {
      const harness = makeHarness();
      harness.controller.start();

      harness.clock.advance(STREAMER_THUMBNAIL_CAP_MS - 1);
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([]);

      harness.clock.advance(1);
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toHaveLength(1);
    });

    it('ignores a guess from the host', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      guess(harness, HOST, 'video-1');

      expect(harness.state.players.get(HOST)?.hasLockedIn).toBe(false);
      expect(harness.state.lockedInCount).toBe(0);
    });

    it('ends the round once every connected viewer has locked in, without the host', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      for (const viewer of viewersOf(harness)) {
        guess(harness, viewer, 'video-1');
      }

      expect(harness.state.phase).toBe(RoomPhase.Reveal);
    });

    it('ends the round on its timer and reveals while the host is away', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      (harness.state.players.get(HOST) as PlayerState).connected = false;
      harness.controller.handlePlayerDisconnected();
      guess(harness, 'ann', 'video-1');

      harness.clock.advance(ROUND_TIMER_MS);

      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      expect(sentTo(harness, 'ann', GameServerMessage.ViewerReveal)).toHaveLength(1);
    });

    it('never scores the host or ranks them', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      harness.clock.advance(ROUND_TIMER_MS);

      const [reveal] = sentTo<ViewerRevealPayload>(harness, HOST, GameServerMessage.ViewerReveal);
      expect(reveal.own).toBeNull();
      expect(reveal.leaderboard.own).toBeNull();
      expect(reveal.leaderboard.total).toBe(3);
      expect(reveal.leaderboard.top.map((row) => row.sessionId)).not.toContain(HOST);
      expect(harness.state.players.get(HOST)?.score).toBe(0);
    });
  });

  describe('lock-ins', () => {
    it.each([GuessVisibility.Live, GuessVisibility.EndOfRound])(
      'sends no guess:locked in %s visibility, and counts lock-ins in the state',
      (guessVisibility) => {
        const harness = makeHarness({ guessVisibility });
        startWithTimer(harness);

        guess(harness, 'ann', 'video-1');
        guess(harness, 'ben', 'video-2');

        expect(harness.messenger.ofType(GameServerMessage.GuessLocked)).toEqual([]);
        expect(harness.state.lockedInCount).toBe(2);
      },
    );

    it('resets the locked-in count at the next round', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      harness.clock.advance(ROUND_TIMER_MS);

      harness.controller.handleNext();

      expect(harness.state.lockedInCount).toBe(0);
    });

    it('sends each locked-in viewer at most one pick summary per second', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.Live });
      startWithTimer(harness);

      guess(harness, 'ann', 'video-1');
      expect(sentTo(harness, 'ann', GameServerMessage.PickSummary)).toHaveLength(1);

      // Ben locks in inside Ann's window: nobody is sent anything until it closes, and then
      // both are, once, with both picks.
      harness.clock.advance(100);
      guess(harness, 'ben', 'video-2');
      expect(sentTo(harness, 'ann', GameServerMessage.PickSummary)).toHaveLength(1);
      expect(sentTo(harness, 'ben', GameServerMessage.PickSummary)).toHaveLength(0);

      harness.clock.advance(900);
      const annSummaries = sentTo<PickSummaryPayload>(harness, 'ann', GameServerMessage.PickSummary);
      const benSummaries = sentTo<PickSummaryPayload>(harness, 'ben', GameServerMessage.PickSummary);
      expect(annSummaries).toHaveLength(2);
      expect(benSummaries).toHaveLength(1);
      expect(benSummaries[0].lockedInCount).toBe(2);
    });

    it('in End of round visibility, sends no pick summary at all', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.EndOfRound });
      startWithTimer(harness);

      guess(harness, 'ann', 'video-1');
      guess(harness, 'ben', 'video-2');
      harness.clock.advance(5_000);

      expect(harness.messenger.ofType(GameServerMessage.PickSummary)).toEqual([]);
    });
  });

  describe('the live pick summary', () => {
    it('goes to a viewer as they lock in, and never to anyone who has not', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.Live });
      startWithTimer(harness);

      guess(harness, 'ann', 'video-1');

      expect(sentTo<PickSummaryPayload>(harness, 'ann', GameServerMessage.PickSummary)).toEqual([
        {
          lockedInCount: 1,
          viewerCount: 3,
          picks: [{ videoId: 'video-1', channelId: 'channel-1', count: 1 }],
        },
      ]);
      expect(sentTo(harness, 'ben', GameServerMessage.PickSummary)).toEqual([]);
      expect(sentTo(harness, HOST, GameServerMessage.PickSummary)).toEqual([]);
      const broadcasts = harness.messenger.messages.filter(
        (message) => message.type === GameServerMessage.PickSummary && message.recipient === null,
      );
      expect(broadcasts).toEqual([]);
    });

    it('updates locked-in viewers at most once a second', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.Live }, ['ann', 'ben', 'cat', 'dan']);
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      harness.clock.advance(100);
      guess(harness, 'ben', 'video-2');
      harness.clock.advance(100);
      guess(harness, 'cat', 'video-2');

      // Ann had one summary when she locked in; the burst after it waits for the second.
      expect(sentTo(harness, 'ann', GameServerMessage.PickSummary)).toHaveLength(1);

      harness.clock.advance(800);

      const annSummaries = sentTo<PickSummaryPayload>(harness, 'ann', GameServerMessage.PickSummary);
      expect(annSummaries).toHaveLength(2);
      expect(annSummaries[1]).toEqual({
        lockedInCount: 3,
        viewerCount: 4,
        picks: [
          { videoId: 'video-2', channelId: 'channel-1', count: 2 },
          { videoId: 'video-1', channelId: 'channel-1', count: 1 },
        ],
      });
      expect(sentTo(harness, 'dan', GameServerMessage.PickSummary)).toEqual([]);
      expect(sentTo(harness, HOST, GameServerMessage.PickSummary)).toEqual([]);

      harness.clock.advance(5_000);
      expect(sentTo(harness, 'ann', GameServerMessage.PickSummary)).toHaveLength(2);
    });

    it('stops once the round ends', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.Live });
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      harness.clock.advance(100);
      guess(harness, 'ben', 'video-1');
      guess(harness, 'cat', 'video-1');
      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      const before = harness.messenger.ofType(GameServerMessage.PickSummary).length;

      harness.clock.advance(2_000);

      expect(harness.messenger.ofType(GameServerMessage.PickSummary)).toHaveLength(before);
    });
  });

  describe('the reveal', () => {
    it('sends each player their own viewer:reveal and no round:reveal', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      guess(harness, 'ben', 'video-2');
      harness.clock.advance(ROUND_TIMER_MS);

      expect(harness.messenger.ofType(GameServerMessage.RoundReveal)).toEqual([]);
      const ann = sentTo<ViewerRevealPayload>(harness, 'ann', GameServerMessage.ViewerReveal);
      expect(ann).toHaveLength(1);
      expect(ann[0].answer.videoId).toBe('video-1');
      expect(ann[0].skipped).toBe(false);
      expect(ann[0].own).toEqual({
        score: expect.objectContaining({ total: 5000, videoCorrect: true }),
        videoId: 'video-1',
        channelId: 'channel-1',
      });
      expect(ann[0].leaderboard.own).toEqual({ sessionId: 'ann', nickname: 'ann', score: 5000, rank: 1 });
      expect(ann[0].picks.lockedInCount).toBe(2);
      const cat = sentTo<ViewerRevealPayload>(harness, 'cat', GameServerMessage.ViewerReveal);
      expect(cat[0].own).toEqual({
        score: expect.objectContaining({ total: 0 }),
        videoId: null,
        channelId: null,
      });
      expect(cat[0].leaderboard.own?.rank).toBe(3);
      expect(sentTo(harness, HOST, GameServerMessage.ViewerReveal)).toHaveLength(1);
    });

    it('ranks ties together, then by join time', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      guess(harness, 'cat', 'video-1');
      guess(harness, 'ann', 'video-1');
      harness.clock.advance(ROUND_TIMER_MS);

      const [reveal] = sentTo<ViewerRevealPayload>(harness, HOST, GameServerMessage.ViewerReveal);
      expect(reveal.leaderboard.top.map((row) => [row.sessionId, row.rank])).toEqual([
        ['ann', 1],
        ['cat', 1],
        ['ben', 3],
      ]);
    });

    it('cuts the top list at ten rows and gives a viewer outside it their own row', () => {
      const viewers = Array.from({ length: 12 }, (_, index) => `viewer-${index}`);
      const harness = makeHarness({}, viewers);
      startWithTimer(harness);
      guess(harness, 'viewer-0', 'video-1');
      harness.clock.advance(ROUND_TIMER_MS);

      const [last] = sentTo<ViewerRevealPayload>(harness, 'viewer-11', GameServerMessage.ViewerReveal);
      expect(last.leaderboard.top).toHaveLength(10);
      expect(last.leaderboard.total).toBe(12);
      expect(last.leaderboard.own).toEqual({
        sessionId: 'viewer-11',
        nickname: 'viewer-11',
        score: 0,
        rank: 2,
      });
    });
  });

  describe('skip', () => {
    it('ends the round at once as skipped, scoring nobody', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');

      harness.controller.skip();

      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      expect(harness.state.players.get('ann')?.score).toBe(0);
      const [reveal] = sentTo<ViewerRevealPayload>(harness, 'ann', GameServerMessage.ViewerReveal);
      expect(reveal.skipped).toBe(true);
      expect(reveal.own?.score.total).toBe(0);
      expect(reveal.answer.videoId).toBe('video-1');
    });

    it('works during the thumbnail wait, and the skipped round counts as one of the game’s', () => {
      const harness = makeHarness({ roundCount: 1 });
      harness.controller.start();

      harness.controller.skip();
      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      expect(harness.clock.pendingCount).toBe(0);

      harness.controller.handleNext();
      expect(harness.state.phase).toBe(RoomPhase.Finished);
    });

    it('does nothing outside a round', () => {
      const harness = makeHarness();

      harness.controller.skip();
      expect(harness.state.phase).toBe(RoomPhase.Lobby);

      startWithTimer(harness);
      harness.clock.advance(ROUND_TIMER_MS);
      harness.controller.skip();
      expect(harness.messenger.ofType(GameServerMessage.ViewerReveal)).toHaveLength(4);
    });

    it('does nothing in a normal room', () => {
      const harness = makeHarness({ streamerMode: false });
      startWithTimer(harness);

      harness.controller.skip();

      expect(harness.state.phase).toBe(RoomPhase.Round);
    });
  });

  describe('the end of the game', () => {
    it('sends each player their own viewer:finished and no game:finished', () => {
      const harness = makeHarness({ roundCount: 1 });
      startWithTimer(harness);
      guess(harness, 'ben', 'video-1');
      harness.clock.advance(ROUND_TIMER_MS);

      harness.controller.handleNext();

      expect(harness.messenger.ofType(GameServerMessage.GameFinished)).toEqual([]);
      const [ben] = sentTo<ViewerFinishedPayload>(harness, 'ben', GameServerMessage.ViewerFinished);
      expect(ben.leaderboard.own).toEqual({ sessionId: 'ben', nickname: 'ben', score: 5000, rank: 1 });
      const [host] = sentTo<ViewerFinishedPayload>(harness, HOST, GameServerMessage.ViewerFinished);
      expect(host.leaderboard.own).toBeNull();
      expect(host.leaderboard.total).toBe(3);
    });
  });

  describe('catching up after a reconnection', () => {
    it('in a round, gives a locked-in viewer the current summary in Live visibility', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.Live });
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      guess(harness, 'ben', 'video-2');
      harness.messenger.clear();

      harness.controller.handlePlayerReconnected('ann');
      harness.controller.handlePlayerReconnected(HOST);
      harness.controller.handlePlayerReconnected('cat');

      expect(sentTo(harness, 'ann', GameServerMessage.RoundStart)).toHaveLength(1);
      expect(sentTo(harness, 'ann', GameServerMessage.RoundTimer)).toHaveLength(1);
      expect(sentTo<PickSummaryPayload>(harness, 'ann', GameServerMessage.PickSummary)).toEqual([
        expect.objectContaining({ lockedInCount: 2 }),
      ]);
      expect(sentTo(harness, HOST, GameServerMessage.PickSummary)).toEqual([]);
      expect(sentTo(harness, HOST, GameServerMessage.RoundStart)).toHaveLength(1);
      expect(sentTo(harness, 'cat', GameServerMessage.PickSummary)).toEqual([]);
      expect(harness.messenger.ofType(GameServerMessage.GuessLocked)).toEqual([]);
    });

    it('in End of round visibility, gives a locked-in viewer no picks', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.EndOfRound });
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      harness.messenger.clear();

      harness.controller.handlePlayerReconnected('ann');

      expect(harness.messenger.ofType(GameServerMessage.PickSummary)).toEqual([]);
      expect(harness.messenger.ofType(GameServerMessage.GuessLocked)).toEqual([]);
    });

    it('at a reveal, gives each their own reveal again, after the round it reveals', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      guess(harness, 'ann', 'video-1');
      harness.clock.advance(ROUND_TIMER_MS);
      const [first] = sentTo<ViewerRevealPayload>(harness, 'ann', GameServerMessage.ViewerReveal);
      const [hostFirst] = sentTo(harness, HOST, GameServerMessage.ViewerReveal);
      harness.messenger.clear();

      harness.controller.handlePlayerReconnected('ann');
      harness.controller.handlePlayerReconnected(HOST);

      expect(harness.messenger.messages.filter((message) => message.recipient === 'ann').map((m) => m.type))
        .toEqual([GameServerMessage.RoundStart, GameServerMessage.ViewerReveal]);
      expect(sentTo(harness, 'ann', GameServerMessage.ViewerReveal)).toEqual([first]);
      expect(sentTo(harness, HOST, GameServerMessage.ViewerReveal)).toEqual([hostFirst]);
      expect(harness.messenger.ofType(GameServerMessage.RoundReveal)).toEqual([]);
    });

    it('after the game, gives each their own final standing again', () => {
      const harness = makeHarness({ roundCount: 1 });
      startWithTimer(harness);
      guess(harness, 'ben', 'video-1');
      harness.clock.advance(ROUND_TIMER_MS);
      harness.controller.handleNext();
      const [first] = sentTo(harness, 'cat', GameServerMessage.ViewerFinished);
      harness.messenger.clear();

      harness.controller.handlePlayerReconnected('cat');

      expect(harness.messenger.messages).toEqual([
        { recipient: 'cat', type: GameServerMessage.ViewerFinished, payload: first },
      ]);
    });
  });

  describe('300 viewers', () => {
    it('plays a round through with every message bounded in size', () => {
      const viewers = Array.from({ length: 300 }, (_, index) => `viewer-${index}`);
      const harness = makeHarness({ guessVisibility: GuessVisibility.Live }, viewers);
      startWithTimer(harness);

      viewers.forEach((viewer, index) => {
        harness.clock.advanceWithoutFiring(1);
        guess(harness, viewer, index % 3 === 0 ? 'video-1' : 'video-2');
      });

      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      const reveals = harness.messenger
        .ofType(GameServerMessage.ViewerReveal) as ViewerRevealPayload[];
      expect(reveals).toHaveLength(301);
      for (const reveal of reveals) {
        expect(reveal.leaderboard.top.length).toBeLessThanOrEqual(10);
        expect(reveal.picks.picks.length).toBeLessThanOrEqual(5);
        expect(reveal.leaderboard.total).toBe(300);
      }
      expect(harness.messenger.ofType(GameServerMessage.GuessLocked)).toEqual([]);
    });
  });
});
