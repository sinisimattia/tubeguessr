import { DomainError } from '../../shared/errors/DomainError';

/** Raised when a string is neither a YouTube playlist link nor a bare playlist ID. */
export class InvalidPlaylistLinkError extends DomainError {
  /** @param link - the text that could not be read as a playlist */
  public constructor(link: string) {
    super(`"${link}" is not a YouTube playlist link or playlist ID.`);
  }
}
