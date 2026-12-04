import type { GameMode } from '../enums/GameMode';
import type { GuessVisibility } from '../enums/GuessVisibility';

/**
 * What the host chooses before a game starts.
 *
 * The playlist is not a setting: it is the import the room was created from. Bounds are
 * enforced by `validateGameSettings`; defaults come from `defaultGameSettings`.
 */
export interface GameSettings {
  /** What is guessed. */
  mode: GameMode;
  /** Rounds in the game: an integer from 1 to 20. */
  roundCount: number;
  /** Length of each round's timer, in seconds: an integer from 10 to 120. */
  roundTimerSeconds: number;
  /** When guesses become visible to other players. */
  guessVisibility: GuessVisibility;
  /** Whether the first lock-in shortens everyone else's remaining time. */
  firstLockInCountdownEnabled: boolean;
  /**
   * What remains for the other players after the first lock-in, or less if they already
   * have less: an integer from 5 to 60.
   */
  firstLockInCountdownSeconds: number;
  /** Whether correct answers earn a speed bonus. */
  speedBonusEnabled: boolean;
  /**
   * Whether the room is a streamer room: the host presents and watches, up to 300 viewers
   * play, and every viewer is shown only their own result and a top list.
   */
  streamerMode: boolean;
}
