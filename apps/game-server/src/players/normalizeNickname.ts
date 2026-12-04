import { InvalidNicknameError } from './errors/InvalidNicknameError';

/** The most characters (code points) a nickname may have, a collision suffix included. */
const MAXIMUM_NICKNAME_LENGTH = 24;

/** Control, format and default-ignorable characters: they draw nothing, so they only disguise a name. */
const INVISIBLE_CHARACTERS = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

function cleanUp(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(INVISIBLE_CHARACTERS, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

function truncate(text: string, maximumLength: number): string {
  return Array.from(text).slice(0, maximumLength).join('').trim();
}

/**
 * Turns what a player typed into the nickname the room will show.
 *
 * The text is put in NFC form, stripped of control, format and other invisible
 * characters, has runs of whitespace collapsed to one space, is trimmed and is cut to 24
 * characters, counted as code points so an emoji is never split. When another player
 * already has the nickname, compared without regard to case, a number is added: `Sam 2`,
 * then `Sam 3`. The suffix counts toward the 24 characters.
 *
 * @param raw - the nickname as the player typed it
 * @param taken - the nicknames the room already shows
 * @returns a nickname no one else in the room has
 * @throws {InvalidNicknameError} when nothing visible is left of `raw`
 */
export function normalizeNickname(raw: string, taken: readonly string[]): string {
  const cleaned = cleanUp(raw);
  if (cleaned.length === 0) {
    throw new InvalidNicknameError();
  }
  const base = truncate(cleaned, MAXIMUM_NICKNAME_LENGTH);
  const takenKeys = new Set(taken.map((nickname) => cleanUp(nickname).toLowerCase()));
  if (!takenKeys.has(base.toLowerCase())) {
    return base;
  }
  for (let suffixNumber = 2; ; suffixNumber += 1) {
    const suffix = ` ${suffixNumber}`;
    const candidate = `${truncate(cleaned, MAXIMUM_NICKNAME_LENGTH - suffix.length)}${suffix}`;
    if (!takenKeys.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
}
