import { DomainError } from '@tubeguessr/core/shared/errors';

/** Raised when a nickname is empty once its surrounding whitespace is removed, or is not text. */
export class InvalidNicknameError extends DomainError {
  /** Takes no arguments: the only way a nickname is invalid is that nothing is left of it. */
  public constructor() {
    super('A nickname needs at least one character that is not whitespace.');
  }
}
