import { canPlayGuessTheChannel } from '@tubeguessr/core/games/policies';

describe('canPlayGuessTheChannel', () => {
  it.each([0, 1])('is false for %i channel(s): there is nothing to tell apart', (channelCount) => {
    expect(canPlayGuessTheChannel({ channelCount })).toBe(false);
  });

  it.each([2, 3, 50])('is true for %i channels', (channelCount) => {
    expect(canPlayGuessTheChannel({ channelCount })).toBe(true);
  });
});
