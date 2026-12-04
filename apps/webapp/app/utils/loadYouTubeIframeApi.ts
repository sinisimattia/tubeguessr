import type { YouTubeIframeApi } from '~/types';

/** The API script's address, as YouTube documents it. */
const IFRAME_API_URL = 'https://www.youtube.com/iframe_api';

/** The globals the API script reads and writes. */
type YouTubeWindow = Window & { YT?: YouTubeIframeApi; onYouTubeIframeAPIReady?: () => void };

/** The one load in flight or done; the script is added to the page once. */
let loading: Promise<YouTubeIframeApi> | null = null;

/**
 * Loads YouTube's official IFrame Player API, once per page.
 *
 * The script comes from YouTube itself, as its documentation prescribes, and announces
 * itself by calling `window.onYouTubeIframeAPIReady`; a callback someone else set there
 * before is still called. Browser-only: call it from a mounted component.
 *
 * @returns the API, once it is ready
 * @throws {Error} (as a rejection) when the script cannot be loaded; the next call retries
 */
export function loadYouTubeIframeApi(): Promise<YouTubeIframeApi> {
  const youTubeWindow = window as YouTubeWindow;
  if (typeof youTubeWindow.YT?.Player === 'function') return Promise.resolve(youTubeWindow.YT);
  if (loading !== null) return loading;
  loading = new Promise<YouTubeIframeApi>((resolve, reject) => {
    const previous = youTubeWindow.onYouTubeIframeAPIReady;
    youTubeWindow.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (youTubeWindow.YT !== undefined) resolve(youTubeWindow.YT);
    };
    const script = document.createElement('script');
    script.src = IFRAME_API_URL;
    script.async = true;
    // A blocked or failed script must not leave every later caller waiting on this load:
    // the cache is dropped, so the next player tries again.
    script.onerror = () => {
      loading = null;
      youTubeWindow.onYouTubeIframeAPIReady = previous;
      script.remove();
      reject(new Error(`Could not load ${IFRAME_API_URL}`));
    };
    document.head.appendChild(script);
  });
  return loading;
}
