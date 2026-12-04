import { GameMode } from '../enums/GameMode';
import { GuessVisibility } from '../enums/GuessVisibility';
import type { GameSettings } from '../types/GameSettings';

/**
 * The settings a new room starts with.
 *
 * @returns a fresh object on every call, so a caller can edit it freely
 */
export function defaultGameSettings(): GameSettings {
  return {
    mode: GameMode.Regular,
    roundCount: 5,
    roundTimerSeconds: 30,
    guessVisibility: GuessVisibility.EndOfRound,
    firstLockInCountdownEnabled: false,
    firstLockInCountdownSeconds: 15,
    speedBonusEnabled: true,
    streamerMode: false,
  };
}
