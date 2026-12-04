import { GameMode, GuessVisibility } from '@tubeguessr/core/games/enums';
import { InvalidGameSettingsError } from '@tubeguessr/core/games/errors';
import type { GameSettings } from '@tubeguessr/core/games/types';

const BOOLEAN_SETTINGS = ['firstLockInCountdownEnabled', 'speedBonusEnabled'] as const;

/**
 * Checks that something a client sent has the shape of `GameSettings`.
 *
 * This is the shape only: that the enums hold known values and the flags are booleans.
 * The bounds, and the fit with the playlist, are core's `validateGameSettings`. The
 * numbers are left to it too, as it rejects anything that is not an integer in range.
 *
 * @param raw - what the client sent as settings
 * @returns the same value, now known to be `GameSettings`-shaped
 * @throws {InvalidGameSettingsError} when `raw` is not an object, or an enum or flag is wrong
 */
export function assertGameSettingsShape(raw: unknown): GameSettings {
  if (typeof raw !== 'object' || raw === null) {
    throw new InvalidGameSettingsError('settings', 'must be an object');
  }
  const candidate = raw as Record<string, unknown>;
  if (!Object.values(GameMode).includes(candidate.mode as GameMode)) {
    throw new InvalidGameSettingsError('mode', 'must be a known game mode');
  }
  if (!Object.values(GuessVisibility).includes(candidate.guessVisibility as GuessVisibility)) {
    throw new InvalidGameSettingsError('guessVisibility', 'must be a known guess visibility');
  }
  for (const field of BOOLEAN_SETTINGS) {
    if (typeof candidate[field] !== 'boolean') {
      throw new InvalidGameSettingsError(field, 'must be true or false');
    }
  }
  return candidate as unknown as GameSettings;
}
