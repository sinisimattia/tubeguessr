import { DomainError } from '../../shared/errors/DomainError';

/**
 * Raised when the deployment has imported as many playlists in the last 24 hours as it
 * allows, across every caller.
 *
 * Every import spends quota from one daily allowance the whole deployment shares. Once it
 * is spent, every import fails until the next day, for everyone. Refusing before that
 * point keeps the playlists already imported playable, since games only read the stored
 * copy. Nothing the caller sends changes the answer; trying again later does.
 */
export class PlaylistImportDailyLimitReachedError extends DomainError {
  /** @param limit - the number of imports allowed in 24 hours */
  public constructor(limit: number) {
    super(`The deployment has reached its limit of ${limit} playlist imports in 24 hours.`);
  }
}
