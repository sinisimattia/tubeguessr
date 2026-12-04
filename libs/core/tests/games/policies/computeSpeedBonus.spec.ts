import { computeSpeedBonus } from '@tubeguessr/core/games/policies';

describe('computeSpeedBonus', () => {
  it('is the full 500 for an instant lock-in', () => {
    expect(computeSpeedBonus(0, 30_000)).toBe(500);
  });

  it('is 0 at the deadline', () => {
    expect(computeSpeedBonus(30_000, 30_000)).toBe(0);
  });

  it('is 0 after the deadline rather than negative', () => {
    expect(computeSpeedBonus(45_000, 30_000)).toBe(0);
  });

  it('is clamped to 500 for a negative lock-in time', () => {
    expect(computeSpeedBonus(-1_000, 30_000)).toBe(500);
  });

  it('is 0 when the round has no positive duration', () => {
    expect(computeSpeedBonus(0, 0)).toBe(0);
  });

  it('scales linearly and rounds to an integer', () => {
    expect(computeSpeedBonus(15_000, 30_000)).toBe(250);
    expect(computeSpeedBonus(1_000, 30_000)).toBe(483);
  });
});
