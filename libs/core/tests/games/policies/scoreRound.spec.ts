import { GameMode } from '@tubeguessr/core/games/enums';
import { defaultGameSettings, scoreRound } from '@tubeguessr/core/games/policies';
import type { GameSettings, RoundAnswer } from '@tubeguessr/core/games/types';

const answer: RoundAnswer = { videoId: 'video1', channelId: 'channel1' };
const settings: GameSettings = defaultGameSettings();
const ROUND_MS = 30_000;

describe('scoreRound, Regular mode with the speed bonus on', () => {
  it('scores zero when nothing was locked in', () => {
    expect(scoreRound(null, answer, settings, ROUND_MS)).toEqual({
      basePoints: 0,
      speedBonus: 0,
      total: 0,
      channelCorrect: false,
      videoCorrect: false,
    });
  });

  it('scores zero for the wrong channel', () => {
    expect(
      scoreRound(
        { videoId: 'other', channelId: 'wrongChannel', lockedInAfterMs: 1_000 },
        answer,
        settings,
        ROUND_MS,
      ).total,
    ).toBe(0);
  });

  it('scores 1000 and no bonus for the right channel and wrong video', () => {
    expect(
      scoreRound(
        { videoId: 'other', channelId: answer.channelId, lockedInAfterMs: 1_000 },
        answer,
        settings,
        ROUND_MS,
      ),
    ).toEqual({
      basePoints: 1000,
      speedBonus: 0,
      total: 1000,
      channelCorrect: true,
      videoCorrect: false,
    });
  });

  it('scores 5000 plus the speed bonus for the right video', () => {
    expect(
      scoreRound(
        { videoId: answer.videoId, channelId: answer.channelId, lockedInAfterMs: 15_000 },
        answer,
        settings,
        ROUND_MS,
      ),
    ).toEqual({
      basePoints: 5000,
      speedBonus: 250,
      total: 5250,
      channelCorrect: true,
      videoCorrect: true,
    });
  });

  it('makes an instant right answer worth 5500', () => {
    expect(
      scoreRound(
        { videoId: answer.videoId, channelId: answer.channelId, lockedInAfterMs: 0 },
        answer,
        settings,
        ROUND_MS,
      ).total,
    ).toBe(5500);
  });
});

describe('scoreRound with the speed bonus off', () => {
  it('scores a flat 5000 for the right video', () => {
    expect(
      scoreRound(
        { videoId: answer.videoId, channelId: answer.channelId, lockedInAfterMs: 0 },
        answer,
        { ...settings, speedBonusEnabled: false },
        ROUND_MS,
      ),
    ).toEqual({
      basePoints: 5000,
      speedBonus: 0,
      total: 5000,
      channelCorrect: true,
      videoCorrect: true,
    });
  });
});

describe('scoreRound, GuessTheChannel mode', () => {
  const channelSettings: GameSettings = { ...settings, mode: GameMode.GuessTheChannel };

  it('scores 5000 plus the bonus for the right channel', () => {
    expect(
      scoreRound(
        { videoId: null, channelId: answer.channelId, lockedInAfterMs: 15_000 },
        answer,
        channelSettings,
        ROUND_MS,
      ),
    ).toEqual({
      basePoints: 5000,
      speedBonus: 250,
      total: 5250,
      channelCorrect: true,
      videoCorrect: false,
    });
  });

  it('scores a flat 5000 with the bonus off', () => {
    expect(
      scoreRound(
        { videoId: null, channelId: answer.channelId, lockedInAfterMs: 0 },
        answer,
        { ...channelSettings, speedBonusEnabled: false },
        ROUND_MS,
      ).total,
    ).toBe(5000);
  });

  it('scores zero for the wrong channel', () => {
    expect(
      scoreRound(
        { videoId: null, channelId: 'wrongChannel', lockedInAfterMs: 0 },
        answer,
        channelSettings,
        ROUND_MS,
      ).total,
    ).toBe(0);
  });

  it('scores zero when nothing was locked in', () => {
    expect(scoreRound(null, answer, channelSettings, ROUND_MS).total).toBe(0);
  });

  it('rejects a mode it does not know', () => {
    expect(() =>
      scoreRound(
        { videoId: null, channelId: answer.channelId, lockedInAfterMs: 0 },
        answer,
        { ...settings, mode: 'mystery' as GameMode },
        ROUND_MS,
      ),
    ).toThrow(/Unhandled/);
  });
});
