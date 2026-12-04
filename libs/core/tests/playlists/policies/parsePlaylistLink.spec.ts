import { parsePlaylistLink } from '@tubeguessr/core/playlists/policies';
import { InvalidPlaylistLinkError } from '@tubeguessr/core/playlists/errors';

describe('parsePlaylistLink', () => {
  it.each([
    ['a playlist page', 'https://www.youtube.com/playlist?list=PLabc123DEF_-x'],
    ['a short link', 'https://youtu.be/xyz?list=PLabc123DEF_-x'],
    ['a watch link', 'https://www.youtube.com/watch?v=abc&list=PLabc123DEF_-x&index=2'],
    ['a mobile host', 'https://m.youtube.com/playlist?list=PLabc123DEF_-x'],
    ['a bare id', 'PLabc123DEF_-x'],
    ['a bare id with surrounding whitespace', '  PLabc123DEF_-x \n'],
  ])('extracts the id from %s', (_name, link) => {
    expect(parsePlaylistLink(link)).toBe('PLabc123DEF_-x');
  });

  it.each([
    ['a foreign host', 'https://example.com/?list=PLabc'],
    ['a look-alike host', 'https://notyoutube.com/playlist?list=PLabc123DEF_-x'],
    ['the empty string', ''],
    ['whitespace only', '   '],
    ['a youtube link with no list', 'https://www.youtube.com/watch?v=abc'],
    ['a youtube link with an empty list', 'https://www.youtube.com/playlist?list='],
    ['a bare id that is too short', 'PLabc'],
    ['a bare id that is too long', 'P'.repeat(65)],
    ['a bare id with illegal characters', 'PLabc123 DEF!x'],
    ['text with no scheme', 'www.youtube.com/playlist?list=PLabc123DEF_-x'],
    ['a list id with illegal characters', 'https://www.youtube.com/playlist?list=PL%20abc'],
  ])('rejects %s', (_name, link) => {
    expect(() => parsePlaylistLink(link)).toThrow(InvalidPlaylistLinkError);
  });
});
