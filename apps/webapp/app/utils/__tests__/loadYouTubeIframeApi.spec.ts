import { afterEach, describe, expect, it, vi } from 'vitest';
import type { YouTubeIframeApi } from '~/types';

/** The global the API script sets, as this spec plays its part. */
type YouTubeWindow = Window & { YT?: YouTubeIframeApi; onYouTubeIframeAPIReady?: () => void };

describe('loadYouTubeIframeApi', () => {
  afterEach(() => {
    const youTubeWindow = window as YouTubeWindow;
    delete youTubeWindow.YT;
    delete youTubeWindow.onYouTubeIframeAPIReady;
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('adds YouTube\'s own script once and resolves when the API says it is ready', async () => {
    // Recorded rather than inserted: the test DOM refuses to fetch scripts, and says so loudly.
    const appended: Node[] = [];
    vi.spyOn(document.head, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      appended.push(node);
      return node;
    });
    const { loadYouTubeIframeApi } = await import('../loadYouTubeIframeApi');

    const first = loadYouTubeIframeApi();
    const second = loadYouTubeIframeApi();
    expect(appended).toHaveLength(1);
    expect((appended[0] as HTMLScriptElement).src).toBe('https://www.youtube.com/iframe_api');

    const api = { Player: vi.fn() } as unknown as YouTubeIframeApi;
    (window as YouTubeWindow).YT = api;
    (window as YouTubeWindow).onYouTubeIframeAPIReady?.();

    await expect(first).resolves.toBe(api);
    await expect(second).resolves.toBe(api);
  });

  it('uses an API that is already there', async () => {
    const api = { Player: vi.fn() } as unknown as YouTubeIframeApi;
    (window as YouTubeWindow).YT = api;
    const { loadYouTubeIframeApi } = await import('../loadYouTubeIframeApi');

    await expect(loadYouTubeIframeApi()).resolves.toBe(api);
    expect(document.querySelectorAll('script')).toHaveLength(0);
  });
});
