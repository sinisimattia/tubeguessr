import { DomainError } from '../../shared/errors/DomainError';

/**
 * Raised when no import answers to an id.
 *
 * An import past its `expiresAt` reads as not found too: the 30-day cap on caching
 * YouTube API data is part of the shape, so an expired import and a missing one are
 * the same answer.
 */
export class PlaylistImportNotFoundError extends DomainError {
  /** @param id - the identifier that matched no live import */
  public constructor(id: string) {
    super(`No playlist import with id "${id}".`);
  }
}
