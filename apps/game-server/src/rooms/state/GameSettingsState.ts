import { Schema, type } from '@colyseus/schema';
import { GameMode, GuessVisibility } from '@tubeguessr/core/games/enums';

/**
 * A read-only copy of the room's `GameSettings`, for clients to display.
 *
 * Clients never write it: the room sets it once, from settings it has validated.
 */
export class GameSettingsState extends Schema {
  /** What is guessed. */
  @type('string') mode: GameMode = GameMode.Regular;
  /** Rounds in the game. */
  @type('number') roundCount = 0;
  /** Length of each round's timer, in seconds. */
  @type('number') roundTimerSeconds = 0;
  /** When guesses become visible to other players. */
  @type('string') guessVisibility: GuessVisibility = GuessVisibility.EndOfRound;
  /** Whether the first lock-in shortens everyone else's remaining time. */
  @type('boolean') firstLockInCountdownEnabled = false;
  /** What remains for the others after the first lock-in. */
  @type('number') firstLockInCountdownSeconds = 0;
  /** Whether correct answers earn a speed bonus. */
  @type('boolean') speedBonusEnabled = false;
  /** Whether this is a streamer room: the host watches and runs the game for an audience. */
  @type('boolean') streamerMode = false;
}
