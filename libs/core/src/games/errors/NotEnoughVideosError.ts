import { DomainError } from '../../shared/errors/DomainError';

/** Raised when a playlist has fewer videos than the game has rounds. */
export class NotEnoughVideosError extends DomainError {
  /**
   * @param available - videos the playlist has
   * @param required - videos the game needs, one per round
   */
  public constructor(
    public readonly available: number,
    public readonly required: number,
  ) {
    super(`The playlist has ${available} videos but the game needs ${required}.`);
  }
}
