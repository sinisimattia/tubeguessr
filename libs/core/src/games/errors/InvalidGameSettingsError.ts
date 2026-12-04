import { DomainError } from '../../shared/errors/DomainError';

/** Raised when a game setting is outside its allowed bounds or is not an integer where one is required. */
export class InvalidGameSettingsError extends DomainError {
  /**
   * @param field - the name of the offending setting
   * @param requirement - what the setting must satisfy, in words
   */
  public constructor(
    public readonly field: string,
    requirement: string,
  ) {
    super(`Invalid game setting "${field}": ${requirement}.`);
  }
}
