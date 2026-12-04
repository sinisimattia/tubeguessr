import { GameMode, GuessVisibility } from '@tubeguessr/core/games/enums';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';

describe('defaultGameSettings', () => {
  it('returns the documented defaults', () => {
    expect(defaultGameSettings()).toEqual({
      mode: GameMode.Regular,
      roundCount: 5,
      roundTimerSeconds: 30,
      guessVisibility: GuessVisibility.EndOfRound,
      firstLockInCountdownEnabled: false,
      firstLockInCountdownSeconds: 15,
      speedBonusEnabled: true,
      streamerMode: false,
    });
  });

  it('returns a fresh object each call, so a caller cannot mutate the next one', () => {
    const first = defaultGameSettings();
    first.roundCount = 20;
    expect(defaultGameSettings().roundCount).toBe(5);
  });
});
