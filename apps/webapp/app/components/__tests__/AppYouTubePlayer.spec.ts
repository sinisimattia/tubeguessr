import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { YouTubeIframeApi, YouTubePlayerOptions } from '~/types';
import { YouTubePlayerHost } from '~/types';
import AppYouTubePlayer from '../atoms/AppYouTubePlayer.vue';
import { stubAutoImports } from './harness';

type YouTubeWindow = Window & { YT?: YouTubeIframeApi };

describe('AppYouTubePlayer', () => {
  const made: YouTubePlayerOptions[] = [];
  const destroy = vi.fn();

  beforeEach(() => {
    stubAutoImports();
    made.length = 0;
    destroy.mockReset();
    (window as YouTubeWindow).YT = {
      Player: vi.fn(function player(_element: HTMLElement, options: YouTubePlayerOptions) {
        made.push(options);
        return { destroy };
      }),
    } as unknown as YouTubeIframeApi;
  });

  afterEach(() => {
    delete (window as YouTubeWindow).YT;
    vi.unstubAllGlobals();
  });

  it('makes the official player on the host it is given', async () => {
    mount(AppYouTubePlayer, { props: { videoId: 'abc', host: YouTubePlayerHost.PrivacyEnhanced } });
    await flushPromises();

    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ videoId: 'abc', host: 'https://www.youtube-nocookie.com' });
  });

  it('defaults to the standard host', async () => {
    mount(AppYouTubePlayer, { props: { videoId: 'abc' } });
    await flushPromises();

    expect(made[0]?.host).toBe(YouTubePlayerHost.Standard);
  });

  it('puts nothing over the player', async () => {
    const wrapper = mount(AppYouTubePlayer, { props: { videoId: 'abc' } });
    await flushPromises();

    // The mount point is the frame's only child: no overlay, no sibling layered on top.
    expect(wrapper.element.children).toHaveLength(1);
  });

  it('destroys the player when it goes away', async () => {
    const wrapper = mount(AppYouTubePlayer, { props: { videoId: 'abc' } });
    await flushPromises();

    wrapper.unmount();

    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
