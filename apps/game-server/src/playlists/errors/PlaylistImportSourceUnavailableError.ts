import { DomainError } from '@tubeguessr/core/shared/errors';

/** Raised when the backend cannot be reached, or answers a playlist import request with something unexpected. */
export class PlaylistImportSourceUnavailableError extends DomainError {
  /** @param reason - what went wrong, for the log */
  public constructor(public readonly reason: string) {
    super(`The playlist import source is unavailable: ${reason}.`);
  }
}
