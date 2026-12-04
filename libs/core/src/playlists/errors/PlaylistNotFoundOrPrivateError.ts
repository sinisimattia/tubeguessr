import { DomainError } from '../../shared/errors/DomainError';

/**
 * Raised when YouTube has no playlist this deployment may read under an id: it does not
 * exist, or it is private (including the account-bound `WL` and `LL` lists).
 *
 * One error for both because YouTube answers both the same way, and a caller can do
 * nothing different for either: the remedy is to make the playlist public or unlisted.
 */
export class PlaylistNotFoundOrPrivateError extends DomainError {
  /** @param sourcePlaylistId - the YouTube playlist that could not be read */
  public constructor(sourcePlaylistId: string) {
    super(`Playlist "${sourcePlaylistId}" does not exist or is private.`);
  }
}
