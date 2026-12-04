import { InvalidNicknameError } from '../errors/InvalidNicknameError';
import { normalizeNickname } from '../normalizeNickname';

describe('normalizeNickname', () => {
  it('trims surrounding whitespace', () => {
    expect(normalizeNickname('  Sam  ', [])).toBe('Sam');
  });

  it('rejects a blank nickname', () => {
    expect(() => normalizeNickname('   ', [])).toThrow(InvalidNicknameError);
    expect(() => normalizeNickname('', [])).toThrow(InvalidNicknameError);
  });

  it('truncates to 24 characters', () => {
    expect(normalizeNickname('a'.repeat(40), [])).toBe('a'.repeat(24));
  });

  it('suffixes a collision with 2, then 3', () => {
    expect(normalizeNickname('Sam', ['Sam'])).toBe('Sam 2');
    expect(normalizeNickname('Sam', ['Sam', 'Sam 2'])).toBe('Sam 3');
  });

  it('treats a collision as case-insensitive', () => {
    expect(normalizeNickname('sam', ['SAM'])).toBe('sam 2');
  });

  it('keeps a suffixed nickname within 24 characters', () => {
    const longNickname = 'a'.repeat(24);
    const result = normalizeNickname(longNickname, [longNickname]);
    expect(result).toBe(`${'a'.repeat(22)} 2`);
    expect(result).toHaveLength(24);
  });

  it('refuses a name that is only zero-width characters', () => {
    expect(() => normalizeNickname('\u200B\u200D\uFEFF', [])).toThrow(InvalidNicknameError);
  });

  it('treats a name with an invisible character as the same name', () => {
    expect(normalizeNickname('Sam\u200B', ['Sam'])).toBe('Sam 2');
  });

  it('removes control characters', () => {
    expect(normalizeNickname('Sa\u0000m\u0007', [])).toBe('Sam');
  });

  it('collapses inner whitespace runs to one space', () => {
    expect(normalizeNickname('Big   \t Sam', [])).toBe('Big Sam');
  });

  it('compares composed and decomposed forms as the same name', () => {
    expect(normalizeNickname('Cafe\u0301', ['Caf\u00E9'])).toBe('Caf\u00E9 2');
  });

  it('never splits an emoji at the 24 character boundary', () => {
    const result = normalizeNickname(`${'a'.repeat(23)}\u{1F600}\u{1F600}`, []);
    expect(Array.from(result)).toHaveLength(24);
    expect(result.endsWith('\u{1F600}')).toBe(true);
    expect(result).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });
});
