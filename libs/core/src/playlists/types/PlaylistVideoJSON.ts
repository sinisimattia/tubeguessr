/**
 * The wire shape of a {@link PlaylistVideo}: the same six facts, all of them
 * already JSON-native.
 */
export interface PlaylistVideoJSON {
  /** YouTube video ID. */
  videoId: string;
  /** Video title. Hidden from players until the reveal. */
  title: string;
  /** YouTube channel ID. */
  channelId: string;
  /** Channel name. Hidden from players until the reveal. */
  channelTitle: string;
  /** The largest official thumbnail, on YouTube's image servers. Never re-hosted. */
  thumbnailUrl: string;
  /** YouTube's "made for kids" flag; the reveal player uses the privacy-enhanced host when true. */
  madeForKids: boolean;
}
