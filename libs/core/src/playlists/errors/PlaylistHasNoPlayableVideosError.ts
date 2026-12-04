import { DomainError } from '../../shared/errors/DomainError';

/**
 * Raised when a playlist would import with no videos left: every item private,
 * deleted or not embeddable, or the playlist empty to begin with.
 */
export class PlaylistHasNoPlayableVideosError extends DomainError {
  /** @param sourcePlaylistId - the YouTube playlist that yielded nothing playable */
  public constructor(sourcePlaylistId: string) {
    super(`Playlist "${sourcePlaylistId}" has no playable videos.`);
  }
}
