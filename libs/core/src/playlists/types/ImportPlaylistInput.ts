/** What a caller supplies to import a playlist. */
export interface ImportPlaylistInput {
  /** A YouTube playlist URL (`youtube.com` or `youtu.be` with a `list=` parameter) or a bare playlist ID. */
  playlistLink: string;
}
