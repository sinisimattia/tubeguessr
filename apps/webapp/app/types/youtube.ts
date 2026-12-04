/**
 * The part of YouTube's IFrame Player API this webapp uses: making a player and destroying
 * it. YouTube publishes the API as a script with no package, so its shape is written down
 * here, narrowed to what is called.
 *
 * Reference: https://developers.google.com/youtube/iframe_api_reference
 */

/**
 * Where the official player is loaded from.
 *
 * The privacy-enhanced host sets no tracking cookies until the person plays the video;
 * YouTube's rules require it for videos marked "made for kids" (RFC-0001 §3).
 */
export enum YouTubePlayerHost {
  /** The standard host. */
  Standard = 'https://www.youtube.com',
  /** The privacy-enhanced host. */
  PrivacyEnhanced = 'https://www.youtube-nocookie.com',
}

/** What a player is made with. */
export interface YouTubePlayerOptions {
  /** The video to load. */
  videoId: string;
  /** Where the player is loaded from. */
  host: YouTubePlayerHost;
  /** The player's width: a CSS length or pixels. */
  width: string | number;
  /** The player's height: a CSS length or pixels. */
  height: string | number;
  /** Player parameters, passed to YouTube untouched. */
  playerVars?: Record<string, string | number>;
}

/** A player the API made. */
export interface YouTubePlayer {
  /** Removes the player's iframe and stops it. */
  destroy: () => void;
}

/** The API's global, `window.YT`, once its script has run. */
export interface YouTubeIframeApi {
  /** Replaces `element` with an iframe holding the official player. */
  Player: new (element: HTMLElement, options: YouTubePlayerOptions) => YouTubePlayer;
}
