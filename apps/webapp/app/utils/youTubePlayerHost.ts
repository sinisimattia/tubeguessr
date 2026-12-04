import { YouTubePlayerHost } from '~/types';

/**
 * Where the official player should load a video from.
 *
 * YouTube's rules ask for tracking to be off for videos marked "made for kids"
 * (RFC-0001 §3), which is what the privacy-enhanced host does.
 *
 * @param madeForKids - YouTube's "made for kids" flag for the video
 * @returns the host to load the player from
 */
export function youTubePlayerHost(madeForKids: boolean): YouTubePlayerHost {
  return madeForKids ? YouTubePlayerHost.PrivacyEnhanced : YouTubePlayerHost.Standard;
}
