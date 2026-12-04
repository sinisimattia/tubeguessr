import { GameMode } from '../enums/GameMode';
import { ChannelModeNeedsSeveralChannelsError } from '../errors/ChannelModeNeedsSeveralChannelsError';
import { InvalidGameSettingsError } from '../errors/InvalidGameSettingsError';
import { NotEnoughVideosError } from '../errors/NotEnoughVideosError';
import type { GameSettings } from '../types/GameSettings';
import { canPlayGuessTheChannel } from './canPlayGuessTheChannel';

function assertIntegerWithin(field: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new InvalidGameSettingsError(field, `must be an integer from ${min} to ${max}`);
  }
}

/**
 * Checks game settings against their bounds and against the playlist they will be played on.
 *
 * Bounds are checked first: `roundCount` 1 to 20, `roundTimerSeconds` 10 to 120 and
 * `firstLockInCountdownSeconds` 5 to 60, all integers. Then the playlist: it needs at
 * least `roundCount` videos, and at least two channels in guess-the-channel mode.
 *
 * @param settings - the settings to check
 * @param playlist - how many videos and distinct channels the playlist has
 * @returns the same `settings` object, when valid
 * @throws {InvalidGameSettingsError} when a bound is broken
 * @throws {NotEnoughVideosError} when `playlist.videoCount` is below `roundCount`
 * @throws {ChannelModeNeedsSeveralChannelsError} when the mode is guess-the-channel and
 * `playlist.channelCount` is below 2
 */
export function validateGameSettings(
  settings: GameSettings,
  playlist: { videoCount: number; channelCount: number },
): GameSettings {
  assertIntegerWithin('roundCount', settings.roundCount, 1, 20);
  assertIntegerWithin('roundTimerSeconds', settings.roundTimerSeconds, 10, 120);
  assertIntegerWithin(
    'firstLockInCountdownSeconds',
    settings.firstLockInCountdownSeconds,
    5,
    60,
  );

  if (playlist.videoCount < settings.roundCount) {
    throw new NotEnoughVideosError(playlist.videoCount, settings.roundCount);
  }
  if (settings.mode === GameMode.GuessTheChannel && !canPlayGuessTheChannel(playlist)) {
    throw new ChannelModeNeedsSeveralChannelsError();
  }
  return settings;
}
