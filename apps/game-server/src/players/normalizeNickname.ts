import { InvalidNicknameError } from './errors/InvalidNicknameError';

/** The most characters a nickname may have, a collision suffix included. */
const MAXIMUM_NICKNAME_LENGTH = 24;

/**
 * Turns what a player typed into the nickname the room will show.
 *
 * The text is trimmed and cut to 24 characters. When another player already has the
 * nickname, compared without regard to case, a number is added: `Sam 2`, then `Sam 3`.
 * The suffix counts toward the 24 characters, so a nickname never exceeds them.
 *
 * @param raw - the nickname as the player typed it
 * @param taken - the nicknames the room already shows
 * @returns a nickname no one else in the room has
 * @throws {InvalidNicknameError} when `raw` is empty after trimming
 */
export function normalizeNickname(raw: string, taken: readonly string[]): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new InvalidNicknameError();
  }
  const base = trimmed.slice(0, MAXIMUM_NICKNAME_LENGTH);
  const takenLowerCase = new Set(taken.map((nickname) => nickname.toLowerCase()));
  if (!takenLowerCase.has(base.toLowerCase())) {
    return base;
  }
  for (let suffixNumber = 2; ; suffixNumber += 1) {
    const suffix = ` ${suffixNumber}`;
    const candidate = `${base.slice(0, MAXIMUM_NICKNAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
    if (!takenLowerCase.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
}
