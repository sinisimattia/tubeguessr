/** How many viewers picked one answer. */
export interface PickShare {
  /** The picked video, or `null` when the pick is a channel (guess-the-channel mode). */
  videoId: string | null;
  /** The picked video's channel, or the picked channel. */
  channelId: string;
  /** How many locked-in viewers picked it. */
  count: number;
}
