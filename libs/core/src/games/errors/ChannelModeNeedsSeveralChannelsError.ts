import { DomainError } from '../../shared/errors/DomainError';

/** Raised when guess-the-channel mode is chosen for a playlist with fewer than two distinct channels. */
export class ChannelModeNeedsSeveralChannelsError extends DomainError {
  public constructor() {
    super('Guess-the-channel mode needs a playlist with at least two channels.');
  }
}
