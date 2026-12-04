import { applyFirstLockInCountdown } from '@tubeguessr/core/games/policies';

describe('applyFirstLockInCountdown', () => {
  it('shortens the remaining time to the countdown when more remains', () => {
    expect(applyFirstLockInCountdown(40_000, 15_000)).toBe(15_000);
  });

  it('leaves less time alone when less than the countdown remains', () => {
    expect(applyFirstLockInCountdown(8_000, 15_000)).toBe(8_000);
  });
});
