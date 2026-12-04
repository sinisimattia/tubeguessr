import type { PlaylistVideoJSON } from '../types/PlaylistVideoJSON';

/**
 * One playable video of an imported playlist.
 *
 * Only playable videos are ever stored, so there is no state for "unavailable".
 * `title` and `channelTitle` are hidden from players until the reveal; hiding them
 * is the game server's job, not this entity's.
 */
export class PlaylistVideo {
  /** YouTube video ID. */
  readonly videoId: string;
  /** Video title. Hidden until the reveal. */
  readonly title: string;
  /** YouTube channel ID. */
  readonly channelId: string;
  /** Channel name. Hidden until the reveal. */
  readonly channelTitle: string;
  /** The largest official thumbnail, on YouTube's image servers. */
  readonly thumbnailUrl: string;
  /** YouTube's "made for kids" flag. */
  readonly madeForKids: boolean;

  /** @param props - the six facts that make up a video */
  constructor(props: PlaylistVideoJSON) {
    this.videoId = props.videoId;
    this.title = props.title;
    this.channelId = props.channelId;
    this.channelTitle = props.channelTitle;
    this.thumbnailUrl = props.thumbnailUrl;
    this.madeForKids = props.madeForKids;
  }

  /** The wire shape. */
  toJSON(): PlaylistVideoJSON {
    return {
      videoId: this.videoId,
      title: this.title,
      channelId: this.channelId,
      channelTitle: this.channelTitle,
      thumbnailUrl: this.thumbnailUrl,
      madeForKids: this.madeForKids,
    };
  }

  /**
   * Rebuilds a video from its wire shape.
   *
   * @param json - a video as it crosses a serialization boundary
   * @returns the same video as a real entity
   */
  static fromJSON(json: PlaylistVideoJSON): PlaylistVideo {
    return new PlaylistVideo(json);
  }
}
