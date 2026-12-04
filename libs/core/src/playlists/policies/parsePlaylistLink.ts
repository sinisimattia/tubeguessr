import { InvalidPlaylistLinkError } from '../errors/InvalidPlaylistLinkError';

const BARE_ID = /^[A-Za-z0-9_-]{10,64}$/;
const LIST_ID = /^[A-Za-z0-9_-]+$/;

function isYouTubeHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'youtu.be'
    || host === 'youtube.com'
    || host.endsWith('.youtube.com')
  );
}

/**
 * Reads the playlist ID out of whatever a person pasted.
 *
 * Accepts any URL on `youtube.com` (and its subdomains) or `youtu.be` that
 * carries a `list=` parameter, or a bare ID of 10 to 64 letters, digits, `_` or `-`.
 * Surrounding whitespace is ignored.
 *
 * @param link - a YouTube URL or a bare playlist ID
 * @returns the playlist ID
 * @throws {InvalidPlaylistLinkError} when it is neither
 */
export function parsePlaylistLink(link: string): string {
  const text = link.trim();
  if (BARE_ID.test(text)) return text;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new InvalidPlaylistLinkError(link);
  }
  if (!isYouTubeHost(url.hostname)) throw new InvalidPlaylistLinkError(link);
  const listId = url.searchParams.get('list');
  if (listId === null || !LIST_ID.test(listId)) throw new InvalidPlaylistLinkError(link);
  return listId;
}
