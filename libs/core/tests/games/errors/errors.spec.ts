import { DomainError } from '@tubeguessr/core/shared/errors';
import {
  ChannelModeNeedsSeveralChannelsError,
  InvalidGameSettingsError,
  NotEnoughVideosError,
} from '@tubeguessr/core/games/errors';

describe('games errors', () => {
  it.each([
    new InvalidGameSettingsError('roundCount', 'must be 1 to 20'),
    new NotEnoughVideosError(4, 5),
    new ChannelModeNeedsSeveralChannelsError(),
  ])('%s is a DomainError carrying its own name', (error) => {
    expect(error).toBeInstanceOf(DomainError);
    expect(error.name).toBe(error.constructor.name);
  });

  it('NotEnoughVideosError states both counts', () => {
    const error = new NotEnoughVideosError(4, 5);
    expect(error.message).toContain('4');
    expect(error.message).toContain('5');
  });
});
