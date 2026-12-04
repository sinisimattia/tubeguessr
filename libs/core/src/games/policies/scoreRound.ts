import { assertNever } from '../../shared/policies/assertNever';
import { GameMode } from '../enums/GameMode';
import type { GameSettings } from '../types/GameSettings';
import type { RoundAnswer } from '../types/RoundAnswer';
import type { RoundGuess } from '../types/RoundGuess';
import type { RoundScore } from '../types/RoundScore';
import { computeSpeedBonus } from './computeSpeedBonus';

const NO_POINTS: RoundScore = {
  basePoints: 0,
  speedBonus: 0,
  total: 0,
  channelCorrect: false,
  videoCorrect: false,
};

/**
 * Scores one guess against its round's answer.
 *
 * Regular mode: a wrong channel is worth 0, the right channel with the wrong video 1000,
 * and the right video 5000. Guess-the-channel mode: the right channel is 5000 and a
 * wrong one 0. A fully correct answer also earns the speed bonus when the setting is on;
 * "right channel, wrong video" never does. A missing guess scores zero.
 *
 * @param guess - the locked-in guess, or `null` if the player never locked in
 * @param answer - what the round's video is
 * @param settings - the game's settings
 * @param roundDurationMs - the full round timer in milliseconds, as `computeSpeedBonus` takes it
 * @returns the points breakdown
 */
export function scoreRound(
  guess: RoundGuess | null,
  answer: RoundAnswer,
  settings: GameSettings,
  roundDurationMs: number,
): RoundScore {
  if (guess === null) return { ...NO_POINTS };

  const channelCorrect = guess.channelId === answer.channelId;
  if (!channelCorrect) return { ...NO_POINTS };

  switch (settings.mode) {
    case GameMode.Regular: {
      const videoCorrect = guess.videoId === answer.videoId;
      if (!videoCorrect) {
        return { basePoints: 1000, speedBonus: 0, total: 1000, channelCorrect, videoCorrect };
      }
      return correct(5000, guess, settings, roundDurationMs, channelCorrect, videoCorrect);
    }
    case GameMode.GuessTheChannel:
      return correct(5000, guess, settings, roundDurationMs, channelCorrect, false);
    default:
      return assertNever(settings.mode);
  }
}

function correct(
  basePoints: number,
  guess: RoundGuess,
  settings: GameSettings,
  roundDurationMs: number,
  channelCorrect: boolean,
  videoCorrect: boolean,
): RoundScore {
  const speedBonus = settings.speedBonusEnabled
    ? computeSpeedBonus(guess.lockedInAfterMs, roundDurationMs)
    : 0;
  return { basePoints, speedBonus, total: basePoints + speedBonus, channelCorrect, videoCorrect };
}
