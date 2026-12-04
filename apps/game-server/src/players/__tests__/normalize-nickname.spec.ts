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
});
