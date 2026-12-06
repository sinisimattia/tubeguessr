import { GameServerMessage, GuessRejectionReason } from '@tubeguessr/core/games/enums';
import { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import { defaultGameSettings, scoreRound } from '@tubeguessr/core/games/policies';
import type { GameSettings, RoundScore } from '@tubeguessr/core/games/types';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { GameRoomState } from '../../rooms/state/GameRoomState';
import { PlayerState } from '../../rooms/state/PlayerState';
import { RoundController } from '../RoundController';
import { ManualRoundClock } from '../testing/ManualRoundClock';
import { RecordingRoundMessenger } from '../testing/RecordingRoundMessenger';

const ROUND_TIMER_MS = 30_000;

const VIDEOS = [
  makePlaylistVideoJSON({
    videoId: 'video-1',
    title: 'First title',
    channelId: 'channel-1',
    thumbnailUrl: 'https://i.ytimg.com/vi/thumb-1/maxresdefault.jpg',
  }),
  makePlaylistVideoJSON({
    videoId: 'video-2',
    title: 'Second title',
    channelId: 'channel-1',
    thumbnailUrl: 'https://i.ytimg.com/vi/thumb-2/maxresdefault.jpg',
  }),
  makePlaylistVideoJSON({
    videoId: 'video-3',
    title: 'Third title',
    channelId: 'channel-2',
    thumbnailUrl: 'https://i.ytimg.com/vi/thumb-3/maxresdefault.jpg',
  }),
];

/** Always draws 0, so `pickRoundVideoIds` keeps the playlist order: video-1, then video-2. */
const FIRST_IN_ORDER = { next: () => 0 };

interface Harness {
  controller: RoundController;
  state: GameRoomState;
  clock: ManualRoundClock;
  messenger: RecordingRoundMessenger;
  settings: GameSettings;
}

function makeHarness(
  overrides: Partial<GameSettings> = {},
  sessionIds: readonly string[] = ['alice', 'bob'],
): Harness {
  const settings: GameSettings = {
    ...defaultGameSettings(),
    roundCount: 2,
    roundTimerSeconds: ROUND_TIMER_MS / 1000,
    speedBonusEnabled: true,
    ...overrides,
  };
  const state = new GameRoomState();
  sessionIds.forEach((sessionId, index) => addPlayer(state, sessionId, index));
  const clock = new ManualRoundClock();
  const messenger = new RecordingRoundMessenger();
  const controller = new RoundController({
    state,
    settings,
    videos: VIDEOS.map((video) => PlaylistVideo.fromJSON(video)),
    random: FIRST_IN_ORDER,
    clock,
    messenger,
  });
  return { controller, state, clock, messenger, settings };
}

function addPlayer(state: GameRoomState, sessionId: string, connectedAt: number): void {
  const player = new PlayerState();
  player.nickname = sessionId;
  player.connectedAt = connectedAt;
  state.players.set(sessionId, player);
}

/** A player acks the current round's thumbnail, as a client does. */
function ack(harness: Harness, sessionId: string): void {
  harness.controller.handleThumbnailLoaded(sessionId, { roundIndex: harness.state.roundIndex });
}

/** Starts the game and has every player ack the thumbnail, so the round timer is running. */
function startWithTimer(harness: Harness): number {
  harness.controller.start();
  for (const sessionId of harness.state.players.keys()) {
    ack(harness, sessionId);
  }
  return harness.clock.now();
}

function revealPayload(harness: Harness): {
  answer: Record<string, unknown>;
  scores: Record<string, RoundScore>;
  picks: Record<string, string | null>;
  channelPicks: Record<string, string | null>;
} {
  const reveals = harness.messenger.ofType(GameServerMessage.RoundReveal);
  expect(reveals).toHaveLength(1);
  return reveals[0] as ReturnType<typeof revealPayload>;
}

describe('RoundController', () => {
  describe('starting a round', () => {
    it('enters the first round and sends only the round number and the thumbnail', () => {
      const harness = makeHarness();

      harness.controller.start();

      expect(harness.state.phase).toBe(RoomPhase.Round);
      expect(harness.state.roundIndex).toBe(1);
      expect(harness.state.roundEndsAt).toBe(0);
      expect(harness.messenger.messages).toEqual([
        {
          recipient: null,
          type: GameServerMessage.RoundStart,
          payload: { roundIndex: 1, thumbnailUrl: VIDEOS[0].thumbnailUrl },
        },
      ]);
    });
  });

  describe('the thumbnail wait', () => {
    it('starts the timer once every player has loaded the thumbnail', () => {
      const harness = makeHarness();
      harness.controller.start();
      harness.clock.advance(2_000);

      ack(harness, 'alice');
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([]);

      ack(harness, 'bob');
      const roundEndsAt = harness.clock.now() + ROUND_TIMER_MS;
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([{ roundEndsAt }]);
      expect(harness.state.roundEndsAt).toBe(roundEndsAt);
    });

    it('starts the timer after 15 s when a player never loads the thumbnail', () => {
      const harness = makeHarness();
      const startedAt = harness.clock.now();
      harness.controller.start();
      ack(harness, 'alice');

      harness.clock.advance(14_999);
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([]);

      harness.clock.advance(1);
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([
        { roundEndsAt: startedAt + 15_000 + ROUND_TIMER_MS },
      ]);
    });

    it('does not start the timer twice when the last ack arrives after the cap', () => {
      const harness = makeHarness();
      harness.controller.start();
      ack(harness, 'alice');
      harness.clock.advance(15_000);

      ack(harness, 'bob');

      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toHaveLength(1);
    });

    it('ignores a late ack for the previous round during the next round\'s wait', () => {
      const harness = makeHarness();
      harness.controller.start();
      ack(harness, 'alice');
      harness.clock.advance(15_000);
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      harness.controller.handleGuess('bob', { videoId: 'video-1', channelId: '' });
      harness.controller.handleNext();
      expect(harness.state.roundIndex).toBe(2);
      harness.messenger.clear();

      // Bob's round-1 image finally loads, after round 2 has begun.
      harness.controller.handleThumbnailLoaded('bob', { roundIndex: 1 });
      ack(harness, 'alice');

      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([]);
      ack(harness, 'bob');
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toHaveLength(1);
    });

    it.each([
      ['nothing', undefined],
      ['null', null],
      ['a bare number', 1],
      ['a string round', { roundIndex: '1' }],
      ['an array', [1]],
    ])('ignores an ack carrying %s', (_label, payload) => {
      const harness = makeHarness({}, ['alice']);
      harness.controller.start();

      expect(() => harness.controller.handleThumbnailLoaded('alice', payload)).not.toThrow();

      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([]);
    });

    it('ignores acks from someone who is not a player', () => {
      const harness = makeHarness();
      harness.controller.start();

      ack(harness, 'alice');
      ack(harness, 'stranger');

      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([]);
    });
  });

  describe('guesses', () => {
    it('ignores a guess sent before the round timer starts', () => {
      const harness = makeHarness();
      harness.controller.start();

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(false);
    });

    it('locks in a guess and marks the player', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'video-2', channelId: '' });

      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(true);
      expect(harness.state.phase).toBe(RoomPhase.Round);
    });

    it('ignores a guess that arrives after the deadline, even before the end timer fires', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      harness.clock.advanceWithoutFiring(ROUND_TIMER_MS);
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(false);
    });

    it('ignores a guess once the round has ended', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      harness.clock.advance(ROUND_TIMER_MS);
      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      harness.messenger.clear();

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      expect(harness.messenger.messages).toEqual([]);
      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(false);
    });

    it('ignores a second guess: the first lock-in counts', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'video-2', channelId: '' });
      harness.messenger.clear();
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      expect(harness.messenger.messages).toEqual([]);

      harness.clock.advance(ROUND_TIMER_MS);
      const { scores, picks } = revealPayload(harness);
      expect(picks.alice).toBe('video-2');
      expect(scores.alice.videoCorrect).toBe(false);
    });

    it('rejects a video that is not in the playlist, and lets the player guess again', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'not-in-playlist', channelId: 'channel-1' });

      expect(harness.messenger.messages.at(-1)).toEqual({
        recipient: 'alice',
        type: GameServerMessage.GuessRejected,
        payload: { reason: GuessRejectionReason.UnknownVideo },
      });
      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(false);

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(true);
    });

    it('derives the channel from the playlist in regular mode, ignoring the one sent', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: 'channel-2' });
      harness.controller.handleGuess('bob', { videoId: 'video-2', channelId: 'channel-2' });

      const { scores, channelPicks } = revealPayload(harness);
      expect(scores.alice.videoCorrect).toBe(true);
      expect(scores.bob.channelCorrect).toBe(true);
      expect(scores.bob.basePoints).toBe(1000);
      expect(channelPicks.bob).toBe('channel-1');
    });

    it('rejects an unknown channel in guess-the-channel mode', () => {
      const harness = makeHarness({ mode: GameMode.GuessTheChannel });
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: null, channelId: 'channel-9' });

      expect(harness.messenger.messages.at(-1)).toEqual({
        recipient: 'alice',
        type: GameServerMessage.GuessRejected,
        payload: { reason: GuessRejectionReason.UnknownChannel },
      });
      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(false);
    });

    it('scores a known channel in guess-the-channel mode and ignores any video sent', () => {
      const harness = makeHarness({ mode: GameMode.GuessTheChannel, speedBonusEnabled: false });
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'video-3', channelId: 'channel-1' });
      harness.controller.handleGuess('bob', { videoId: 'video-1', channelId: 'channel-2' });

      const { scores, picks, channelPicks } = revealPayload(harness);
      expect(scores.alice.total).toBe(5000);
      expect(scores.bob.total).toBe(0);
      expect(picks).toEqual({ alice: null, bob: null });
      expect(channelPicks).toEqual({ alice: 'channel-1', bob: 'channel-2' });
    });

    it.each([
      ['nothing', undefined],
      ['null', null],
      ['a string', 'video-1'],
      ['an array', ['video-1']],
      ['a numeric video', { videoId: 1, channelId: 'channel-1' }],
      ['a missing video', { channelId: 'channel-1' }],
    ])('refuses %s as a regular-mode guess without crashing', (_label, payload) => {
      const harness = makeHarness();
      startWithTimer(harness);

      expect(() => harness.controller.handleGuess('alice', payload)).not.toThrow();

      expect(harness.messenger.messages.at(-1)).toEqual({
        recipient: 'alice',
        type: GameServerMessage.GuessRejected,
        payload: { reason: GuessRejectionReason.InvalidGuess },
      });
      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(false);
    });

    it('refuses a guess-the-channel guess whose channel is not text', () => {
      const harness = makeHarness({ mode: GameMode.GuessTheChannel });
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: null, channelId: { toString: 1 } });

      expect(harness.messenger.messages.at(-1)).toEqual({
        recipient: 'alice',
        type: GameServerMessage.GuessRejected,
        payload: { reason: GuessRejectionReason.InvalidGuess },
      });
    });

    it('ignores a guess from someone who is not a player', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      harness.messenger.clear();

      harness.controller.handleGuess('stranger', { videoId: 'video-1', channelId: '' });

      expect(harness.messenger.messages).toEqual([]);
      expect(harness.state.players.has('stranger')).toBe(false);
    });
  });

  describe('the first-lock-in countdown', () => {
    it('shortens the round to the countdown on the first lock-in, and tells everyone', () => {
      const harness = makeHarness(
        { firstLockInCountdownEnabled: true, firstLockInCountdownSeconds: 15 },
        ['alice', 'bob', 'carol'],
      );
      const timerStartedAt = startWithTimer(harness);
      harness.clock.advance(5_000);

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      const shortened = timerStartedAt + 5_000 + 15_000;
      expect(harness.state.roundEndsAt).toBe(shortened);
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer).at(-1)).toEqual({
        roundEndsAt: shortened,
      });

      harness.clock.advance(5_000);
      harness.controller.handleGuess('bob', { videoId: 'video-1', channelId: '' });
      expect(harness.state.roundEndsAt).toBe(shortened);

      harness.clock.advance(9_999);
      expect(harness.state.phase).toBe(RoomPhase.Round);
      harness.clock.advance(1);
      expect(harness.state.phase).toBe(RoomPhase.Reveal);
    });

    it('never lengthens the round when less than the countdown remains', () => {
      const harness = makeHarness({
        firstLockInCountdownEnabled: true,
        firstLockInCountdownSeconds: 15,
      });
      const timerStartedAt = startWithTimer(harness);
      harness.clock.advance(20_000);
      harness.messenger.clear();

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      expect(harness.state.roundEndsAt).toBe(timerStartedAt + ROUND_TIMER_MS);
      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toEqual([]);
      harness.clock.advance(10_000);
      expect(harness.state.phase).toBe(RoomPhase.Reveal);
    });

    it('goes straight to the reveal when the first lock-in is also the last one needed', () => {
      const harness = makeHarness(
        { firstLockInCountdownEnabled: true, firstLockInCountdownSeconds: 15 },
        ['alice'],
      );
      startWithTimer(harness);
      harness.messenger.clear();

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      expect(harness.messenger.messages.map((message) => message.type)).toEqual([
        GameServerMessage.RoundReveal,
      ]);
    });

    it('leaves the deadline alone when the countdown is off', () => {
      const harness = makeHarness({ firstLockInCountdownEnabled: false });
      const timerStartedAt = startWithTimer(harness);
      harness.clock.advance(5_000);

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      expect(harness.state.roundEndsAt).toBe(timerStartedAt + ROUND_TIMER_MS);
    });
  });

  describe('the reveal', () => {
    it('scores every player with core, on the full timer measured from the timer start', () => {
      const harness = makeHarness(
        { firstLockInCountdownEnabled: true, firstLockInCountdownSeconds: 5 },
        ['alice', 'bob', 'carol'],
      );
      harness.controller.start();
      // Four seconds of loading must not count against anyone.
      harness.clock.advance(4_000);
      for (const sessionId of ['alice', 'bob', 'carol']) {
        ack(harness, sessionId);
      }
      harness.clock.advance(3_000);
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      harness.clock.advance(1_000);
      harness.controller.handleGuess('bob', { videoId: 'video-2', channelId: '' });
      harness.clock.advance(10_000);

      const answer = { videoId: 'video-1', channelId: 'channel-1' };
      const { scores, picks } = revealPayload(harness);
      expect(scores.alice).toEqual(
        scoreRound({ ...answer, lockedInAfterMs: 3_000 }, answer, harness.settings, ROUND_TIMER_MS),
      );
      expect(scores.alice.speedBonus).toBe(450);
      expect(scores.bob).toEqual(
        scoreRound(
          { videoId: 'video-2', channelId: 'channel-1', lockedInAfterMs: 4_000 },
          answer,
          harness.settings,
          ROUND_TIMER_MS,
        ),
      );
      expect(scores.carol).toEqual(scoreRound(null, answer, harness.settings, ROUND_TIMER_MS));
      expect(picks).toEqual({ alice: 'video-1', bob: 'video-2', carol: null });
    });

    it('ends the round as soon as every player has locked in, with the full answer', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      expect(harness.state.phase).toBe(RoomPhase.Round);
      harness.controller.handleGuess('bob', { videoId: 'video-3', channelId: '' });

      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      expect(harness.state.roundEndsAt).toBe(0);
      const { answer, scores } = revealPayload(harness);
      expect(answer).toEqual(VIDEOS[0]);
      expect(harness.state.players.get('alice')?.score).toBe(scores.alice.total);
      expect(harness.state.players.get('bob')?.score).toBe(0);
      expect(harness.clock.pendingCount).toBe(0);
    });

    it('adds each round to the running totals and clears lock-ins for the next round', () => {
      const harness = makeHarness({ speedBonusEnabled: false });
      startWithTimer(harness);
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      harness.controller.handleGuess('bob', { videoId: 'video-2', channelId: '' });

      harness.controller.handleNext();

      expect(harness.state.phase).toBe(RoomPhase.Round);
      expect(harness.state.roundIndex).toBe(2);
      expect(harness.state.players.get('alice')?.hasLockedIn).toBe(false);
      expect(harness.messenger.ofType(GameServerMessage.RoundStart).at(-1)).toEqual({
        roundIndex: 2,
        thumbnailUrl: VIDEOS[1].thumbnailUrl,
      });
      for (const sessionId of ['alice', 'bob']) {
        ack(harness, sessionId);
      }
      harness.controller.handleGuess('alice', { videoId: 'video-2', channelId: '' });
      harness.controller.handleGuess('bob', { videoId: 'video-2', channelId: '' });

      expect(harness.state.players.get('alice')?.score).toBe(10_000);
      expect(harness.state.players.get('bob')?.score).toBe(6_000);
    });
  });

  describe('live visibility', () => {
    it('shows a pick only to players who have locked in, and only who to the rest', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.Live }, ['alice', 'bob', 'carol']);
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'video-2', channelId: '' });

      const alicePick = { sessionId: 'alice', videoId: 'video-2', channelId: 'channel-1' };
      expect(harness.messenger.receivedBy('alice', GameServerMessage.GuessLocked)).toEqual([alicePick]);
      expect(harness.messenger.receivedBy('bob', GameServerMessage.GuessLocked)).toEqual([
        { sessionId: 'alice' },
      ]);
      expect(harness.messenger.receivedBy('carol', GameServerMessage.GuessLocked)).toEqual([
        { sessionId: 'alice' },
      ]);
      harness.messenger.clear();

      harness.controller.handleGuess('bob', { videoId: 'video-3', channelId: '' });

      const bobPick = { sessionId: 'bob', videoId: 'video-3', channelId: 'channel-2' };
      expect(harness.messenger.receivedBy('alice', GameServerMessage.GuessLocked)).toEqual([bobPick]);
      expect(harness.messenger.receivedBy('bob', GameServerMessage.GuessLocked)).toEqual(
        expect.arrayContaining([bobPick, alicePick]),
      );
      expect(harness.messenger.receivedBy('carol', GameServerMessage.GuessLocked)).toEqual([
        { sessionId: 'bob' },
      ]);
    });

    it('sends no lock-in messages when guesses show at the end of the round', () => {
      const harness = makeHarness({ guessVisibility: GuessVisibility.EndOfRound });
      startWithTimer(harness);

      harness.controller.handleGuess('alice', { videoId: 'video-2', channelId: '' });

      expect(harness.messenger.ofType(GameServerMessage.GuessLocked)).toEqual([]);
    });
  });

  describe('next and the end of the game', () => {
    it('ignores next outside the reveal', () => {
      const harness = makeHarness();
      startWithTimer(harness);

      harness.controller.handleNext();

      expect(harness.state.phase).toBe(RoomPhase.Round);
      expect(harness.state.roundIndex).toBe(1);
    });

    it('finishes after the last reveal with standings sorted by score', () => {
      const harness = makeHarness({ speedBonusEnabled: false }, ['alice', 'bob', 'carol']);
      startWithTimer(harness);
      harness.controller.handleGuess('alice', { videoId: 'video-2', channelId: '' });
      harness.controller.handleGuess('bob', { videoId: 'video-1', channelId: '' });
      harness.controller.handleGuess('carol', { videoId: 'video-3', channelId: '' });
      harness.controller.handleNext();
      for (const sessionId of ['alice', 'bob', 'carol']) {
        ack(harness, sessionId);
      }
      harness.controller.handleGuess('alice', { videoId: 'video-3', channelId: '' });
      harness.controller.handleGuess('bob', { videoId: 'video-2', channelId: '' });
      harness.controller.handleGuess('carol', { videoId: 'video-3', channelId: '' });
      expect(harness.state.phase).toBe(RoomPhase.Reveal);

      harness.controller.handleNext();

      expect(harness.state.phase).toBe(RoomPhase.Finished);
      expect(harness.messenger.ofType(GameServerMessage.GameFinished)).toEqual([
        {
          standings: [
            { sessionId: 'bob', nickname: 'bob', score: 10_000, rank: 1 },
            { sessionId: 'alice', nickname: 'alice', score: 1_000, rank: 2 },
            { sessionId: 'carol', nickname: 'carol', score: 0, rank: 3 },
          ],
        },
      ]);

      harness.controller.handleNext();
      expect(harness.messenger.ofType(GameServerMessage.GameFinished)).toHaveLength(1);
    });

    it('gives tied players the same rank, listing the one who joined first first', () => {
      const harness = makeHarness({ roundCount: 1 }, ['alice', 'bob', 'carol']);
      startWithTimer(harness);
      harness.controller.handleGuess('alice', { videoId: 'video-3', channelId: '' });
      harness.controller.handleGuess('bob', { videoId: 'video-3', channelId: '' });
      harness.controller.handleGuess('carol', { videoId: 'video-3', channelId: '' });

      harness.controller.handleNext();

      expect(harness.messenger.ofType(GameServerMessage.GameFinished)).toEqual([
        {
          standings: [
            { sessionId: 'alice', nickname: 'alice', score: 0, rank: 1 },
            { sessionId: 'bob', nickname: 'bob', score: 0, rank: 1 },
            { sessionId: 'carol', nickname: 'carol', score: 0, rank: 1 },
          ],
        },
      ]);
    });
  });

  describe('videos an earlier game played', () => {
    it('picks the unplayed videos before the played ones', () => {
      const state = new GameRoomState();
      addPlayer(state, 'alice', 0);
      const controller = new RoundController({
        state,
        settings: { ...defaultGameSettings(), roundCount: 2 },
        videos: VIDEOS.map((video) => PlaylistVideo.fromJSON(video)),
        random: FIRST_IN_ORDER,
        clock: new ManualRoundClock(),
        messenger: new RecordingRoundMessenger(),
        playedVideoIds: new Set(['video-1', 'video-2']),
      });

      expect(controller.videoIds).toEqual(['video-3', 'video-1']);
    });
  });

  describe('stopping', () => {
    it('clears its timers and ignores everything once stopped', () => {
      const harness = makeHarness(
        { firstLockInCountdownEnabled: true, firstLockInCountdownSeconds: 5 },
        ['alice', 'bob'],
      );
      startWithTimer(harness);
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      harness.messenger.clear();

      harness.controller.stop();
      harness.state.players.delete('bob');
      harness.controller.handlePlayerLeft('bob');
      harness.controller.handleGuess('bob', { videoId: 'video-1', channelId: '' });
      harness.controller.handleNext();
      harness.clock.advance(10 * 60_000);

      expect(harness.clock.pendingCount).toBe(0);
      expect(harness.messenger.messages).toEqual([]);
      expect(harness.state.phase).toBe(RoomPhase.Round);
    });
  });

  describe('players coming and going', () => {
    it('stops waiting on a player who leaves before locking in', () => {
      const harness = makeHarness();
      startWithTimer(harness);
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });

      harness.state.players.delete('bob');
      harness.controller.handlePlayerLeft('bob');

      expect(harness.state.phase).toBe(RoomPhase.Reveal);
      expect(Object.keys(revealPayload(harness).scores)).toEqual(['alice']);
    });

    it('stops waiting on a player who leaves before loading the thumbnail', () => {
      const harness = makeHarness();
      harness.controller.start();
      ack(harness, 'alice');

      harness.state.players.delete('bob');
      harness.controller.handlePlayerLeft('bob');

      expect(harness.messenger.ofType(GameServerMessage.RoundTimer)).toHaveLength(1);
    });

    it('drops the guess of a player who leaves after locking in', () => {
      const harness = makeHarness({}, ['alice', 'bob', 'carol']);
      startWithTimer(harness);
      harness.controller.handleGuess('bob', { videoId: 'video-1', channelId: '' });

      harness.state.players.delete('bob');
      harness.controller.handlePlayerLeft('bob');
      harness.controller.handleGuess('alice', { videoId: 'video-1', channelId: '' });
      expect(harness.state.phase).toBe(RoomPhase.Round);
      harness.controller.handleGuess('carol', { videoId: 'video-1', channelId: '' });

      expect(Object.keys(revealPayload(harness).picks).sort()).toEqual(['alice', 'carol']);
    });

    it('neither starts the timer nor ends the round when the last player leaves', () => {
      const harness = makeHarness({}, ['alice']);
      harness.controller.start();
      harness.messenger.clear();

      harness.state.players.delete('alice');
      harness.controller.handlePlayerLeft('alice');

      expect(harness.messenger.messages).toEqual([]);
      expect(harness.state.roundEndsAt).toBe(0);
    });

    it('does not end a running round when the last player leaves', () => {
      const harness = makeHarness({}, ['alice']);
      startWithTimer(harness);
      harness.messenger.clear();

      harness.state.players.delete('alice');
      harness.controller.handlePlayerLeft('alice');

      expect(harness.messenger.messages).toEqual([]);
      expect(harness.state.phase).toBe(RoomPhase.Round);
    });

    it('brings a player who joins mid-round into the round', () => {
      const harness = makeHarness();
      const timerStartedAt = startWithTimer(harness);
      harness.messenger.clear();

      addPlayer(harness.state, 'dave', 10);
      harness.controller.handlePlayerJoined('dave');

      expect(harness.messenger.messages).toEqual([
        {
          recipient: 'dave',
          type: GameServerMessage.RoundStart,
          payload: { roundIndex: 1, thumbnailUrl: VIDEOS[0].thumbnailUrl },
        },
        {
          recipient: 'dave',
          type: GameServerMessage.RoundTimer,
          payload: { roundEndsAt: timerStartedAt + ROUND_TIMER_MS },
        },
      ]);
    });
  });
});
