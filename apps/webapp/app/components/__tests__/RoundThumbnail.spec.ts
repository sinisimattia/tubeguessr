import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import RoundThumbnail from '../organisms/RoundThumbnail.vue';
import { mountOptions, stubAutoImports } from './harness';

const THUMBNAIL_URL = 'https://i.ytimg.com/vi/secretVideoId/maxresdefault.jpg';

/** An `Image` that loads, or fails, as soon as it is given a source. */
function stubImage(outcome: 'load' | 'error'): string[] {
  const requested: string[] = [];
  class LoadingImage {
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    public naturalWidth = 1280;
    public naturalHeight = 720;
    public set src(value: string) {
      requested.push(value);
      queueMicrotask(() => (outcome === 'load' ? this.onload?.() : this.onerror?.()));
    }
  }
  vi.stubGlobal('Image', LoadingImage);
  return requested;
}

function mountThumbnail(props: Record<string, unknown> = {}) {
  return mount(RoundThumbnail, {
    props: {
      roundIndex: 2, roundCount: 5, thumbnailUrl: THUMBNAIL_URL, secondsLeft: null, ...props,
    },
    global: mountOptions(),
  });
}

describe('RoundThumbnail', () => {
  let drawImage: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    stubAutoImports();
    drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('emits loaded, with its round, once the thumbnail is drawn', async () => {
    const requested = stubImage('load');
    const wrapper = mountThumbnail();
    await flushPromises();

    expect(requested).toEqual([THUMBNAIL_URL]);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted('loaded')).toEqual([[2]]);
  });

  it('draws on a canvas and never puts the address in the page', async () => {
    stubImage('load');
    const wrapper = mountThumbnail();
    await flushPromises();

    expect(wrapper.find('canvas').exists()).toBe(true);
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.html()).not.toContain('secretVideoId');
  });

  it('credits YouTube', () => {
    stubImage('load');

    expect(mountThumbnail().text()).toContain('game.round.thumbnailCredit');
  });

  it('says when the thumbnail could not load, and does not claim it did', async () => {
    stubImage('error');
    const wrapper = mountThumbnail();
    await flushPromises();

    expect(wrapper.emitted('loaded')).toBeUndefined();
    expect(wrapper.text()).toContain('game.round.thumbnailFailed');
  });

  it('shows the round and the time left', () => {
    stubImage('load');

    const text = mountThumbnail({ secondsLeft: 12 }).text();

    expect(text).toContain('game.round.progress|{"roundIndex":2,"roundCount":5}');
    expect(text).toContain('game.round.secondsLeft|{"seconds":12}');
  });

  it('says it is waiting for everyone while the timer has not started', () => {
    stubImage('load');

    expect(mountThumbnail().text()).toContain('game.round.waitingForPlayers');
  });
});
