import {
  ChannelModeNeedsSeveralChannelsError,
  InvalidGameSettingsError,
  NotEnoughVideosError,
} from '@tubeguessr/core/games/errors';
import { GameMode } from '@tubeguessr/core/games/enums';
import {
  defaultGameSettings,
  validateGameSettings,
} from '@tubeguessr/core/games/policies';
import type { GameSettings } from '@tubeguessr/core/games/types';

const PLAYLIST = { videoCount: 30, channelCount: 5 };

function with_(overrides: Partial<GameSettings>): GameSettings {
  return { ...defaultGameSettings(), ...overrides };
}

describe('validateGameSettings', () => {
  it('returns the same settings when the defaults are valid', () => {
    const settings = defaultGameSettings();
    expect(validateGameSettings(settings, PLAYLIST)).toBe(settings);
  });

  it.each([
    ['roundCount', 0],
    ['roundCount', 21],
    ['roundCount', 2.5],
    ['roundTimerSeconds', 9],
    ['roundTimerSeconds', 121],
    ['roundTimerSeconds', 30.5],
    ['firstLockInCountdownSeconds', 4],
    ['firstLockInCountdownSeconds', 61],
    ['firstLockInCountdownSeconds', 10.5],
  ] as const)('rejects %s = %s with InvalidGameSettingsError', (field, value) => {
    expect(() => validateGameSettings(with_({ [field]: value }), PLAYLIST)).toThrow(
      InvalidGameSettingsError,
    );
  });

  it.each([
    ['roundCount', 1],
    ['roundCount', 20],
    ['roundTimerSeconds', 10],
    ['roundTimerSeconds', 120],
    ['firstLockInCountdownSeconds', 5],
    ['firstLockInCountdownSeconds', 60],
  ] as const)('accepts the bound %s = %s', (field, value) => {
    expect(() => validateGameSettings(with_({ [field]: value }), PLAYLIST)).not.toThrow();
  });

  it('names the offending field in the message', () => {
    expect(() => validateGameSettings(with_({ roundCount: 0 }), PLAYLIST)).toThrow(
      /roundCount/,
    );
  });

  it('throws NotEnoughVideosError when the playlist has fewer videos than rounds', () => {
    expect(() =>
      validateGameSettings(defaultGameSettings(), { videoCount: 4, channelCount: 3 }),
    ).toThrow(NotEnoughVideosError);
  });

  it('accepts a playlist with exactly roundCount videos', () => {
    expect(() =>
      validateGameSettings(defaultGameSettings(), { videoCount: 5, channelCount: 3 }),
    ).not.toThrow();
  });

  it('throws ChannelModeNeedsSeveralChannelsError for GuessTheChannel on one channel', () => {
    expect(() =>
      validateGameSettings(with_({ mode: GameMode.GuessTheChannel }), {
        videoCount: 30,
        channelCount: 1,
      }),
    ).toThrow(ChannelModeNeedsSeveralChannelsError);
  });

  it('accepts GuessTheChannel on two channels, and Regular on one', () => {
    expect(() =>
      validateGameSettings(with_({ mode: GameMode.GuessTheChannel }), {
        videoCount: 30,
        channelCount: 2,
      }),
    ).not.toThrow();
    expect(() =>
      validateGameSettings(defaultGameSettings(), { videoCount: 30, channelCount: 1 }),
    ).not.toThrow();
  });

  it('reports a broken bound before a playlist problem', () => {
    expect(() =>
      validateGameSettings(with_({ roundCount: 0 }), { videoCount: 0, channelCount: 0 }),
    ).toThrow(InvalidGameSettingsError);
  });
});
