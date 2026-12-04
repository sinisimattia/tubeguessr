import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import type { RevealRow, YouTubeIframeApi, YouTubePlayerOptions } from '~/types';
import RoundReveal from '../organisms/RoundReveal.vue';
import { mountOptions, stubAutoImports } from './harness';

type YouTubeWindow = Window & { YT?: YouTubeIframeApi };

const HIT = {
  basePoints: 5000, speedBonus: 250, total: 5250, channelCorrect: true, videoCorrect: true,
};
const ROWS: RevealRow[] = [
  { sessionId: 's-1', nickname: 'Ada', isSelf: true, pickLabel: 'Why is the sky blue?', score: HIT },
  {
    sessionId: 's-2',
    nickname: 'Grace',
    isSelf: false,
    pickLabel: null,
    score: { basePoints: 0, speedBonus: 0, total: 0, channelCorrect: false, videoCorrect: false },
  },
];

function mountReveal(props: Record<string, unknown> = {}) {
  return mount(RoundReveal, {
    props: {
      answer: makePlaylistVideoJSON({
        videoId: 'sky', title: 'Why is the sky blue?', channelTitle: 'Science Corner', madeForKids: false,
      }),
      rows: ROWS,
      isHost: false,
      isLastRound: false,
      ...props,
    },
    global: mountOptions(),
  });
}

describe('RoundReveal', () => {
  const made: YouTubePlayerOptions[] = [];

  beforeEach(() => {
    stubAutoImports();
    made.length = 0;
    (window as YouTubeWindow).YT = {
      Player: vi.fn(function player(_element: HTMLElement, options: YouTubePlayerOptions) {
        made.push(options);
        return { destroy: vi.fn() };
      }),
    } as unknown as YouTubeIframeApi;
  });

  afterEach(() => {
    delete (window as YouTubeWindow).YT;
    vi.unstubAllGlobals();
  });

  it('shows the title, the channel and each player\'s points', () => {
    const text = mountReveal().text();

    expect(text).toContain('Why is the sky blue?');
    expect(text).toContain('Science Corner');
    expect(text).toContain('Ada');
    expect(text).toContain('game.reveal.points|{"points":5250}');
    expect(text).toContain('game.reveal.noGuess');
  });

  it('plays the answer in the official player on the standard host', async () => {
    mountReveal();
    await flushPromises();

    expect(made[0]).toMatchObject({ videoId: 'sky', host: 'https://www.youtube.com' });
  });

  it('uses the privacy-enhanced host for a video made for kids', async () => {
    mountReveal({ answer: makePlaylistVideoJSON({ videoId: 'kids', madeForKids: true }) });
    await flushPromises();

    expect(made[0]).toMatchObject({ videoId: 'kids', host: 'https://www.youtube-nocookie.com' });
  });

  it('gives the host the next round, and no one else', async () => {
    expect(mountReveal().find('[data-next-round]').exists()).toBe(false);

    const wrapper = mountReveal({ isHost: true });
    await wrapper.find('[data-next-round]').trigger('click');

    expect(wrapper.text()).toContain('game.reveal.nextRound');
    expect(wrapper.emitted('next')).toHaveLength(1);
  });

  it('offers the host the results after the last round', () => {
    expect(mountReveal({ isHost: true, isLastRound: true }).text()).toContain('game.reveal.showResults');
  });

  it('says when the round was skipped', () => {
    expect(mountReveal().text()).not.toContain('game.reveal.skipped');
    expect(mountReveal({ skipped: true }).text()).toContain('game.reveal.skipped');
  });

  it('shows what it is handed in place of the rows', () => {
    const wrapper = mount(RoundReveal, {
      props: {
        answer: makePlaylistVideoJSON({ videoId: 'sky' }),
        rows: ROWS,
        isHost: false,
        isLastRound: false,
      },
      slots: { results: 'The top ten' },
      global: mountOptions(),
    });

    expect(wrapper.text()).toContain('The top ten');
    expect(wrapper.text()).not.toContain('Grace');
  });
});
