import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { GameMode } from '@tubeguessr/core/games/enums';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { GuessRejectionReason } from '~/types';
import VideoSearch from '../organisms/VideoSearch.vue';
import { mountOptions, stubAutoImports } from './harness';

const VIDEOS = [
  { videoId: 'sky', title: 'Why is the sky blue?', channelId: 'c-science', channelTitle: 'Science Corner' },
  { videoId: 'sea', title: 'Why is the sea salty?', channelId: 'c-ocean', channelTitle: 'Ocean Facts' },
  { videoId: 'cake', title: 'Lemon cake in ten minutes', channelId: 'c-kitchen', channelTitle: 'Kitchen Weekly' },
].map((fields) => PlaylistVideo.fromJSON(makePlaylistVideoJSON(fields)));

function mountSearch(props: Record<string, unknown> = {}) {
  return mount(VideoSearch, {
    props: { videos: VIDEOS, mode: GameMode.Regular, ...props },
    global: mountOptions(),
  });
}

describe('VideoSearch', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('matches a title', async () => {
    const wrapper = mountSearch();

    await wrapper.find('#video-search').setValue('sky blue');

    expect(wrapper.text()).toContain('Why is the sky blue?');
    expect(wrapper.text()).not.toContain('Why is the sea salty?');
  });

  it('matches a channel name', async () => {
    const wrapper = mountSearch();

    await wrapper.find('#video-search').setValue('kitchen');

    expect(wrapper.text()).toContain('Lemon cake in ten minutes');
    expect(wrapper.text()).toContain('Kitchen Weekly');
  });

  it('renders no image and no canvas, so no result shows a thumbnail', async () => {
    const wrapper = mountSearch();

    await wrapper.find('#video-search').setValue('why');

    expect(wrapper.findAll('[data-search-result]')).toHaveLength(2);
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.find('canvas').exists()).toBe(false);
    expect(wrapper.html()).not.toContain('ytimg');
  });

  it('shows at most ten results', async () => {
    const many = Array.from({ length: 20 }, (_, index) => PlaylistVideo.fromJSON(
      makePlaylistVideoJSON({ videoId: `v${index}`, title: `Episode ${index}`, channelTitle: 'Show' }),
    ));
    const wrapper = mountSearch({ videos: many });

    await wrapper.find('#video-search').setValue('episode');

    expect(wrapper.findAll('[data-search-result]')).toHaveLength(10);
  });

  it('guesses the picked result\'s video and channel', async () => {
    const wrapper = mountSearch();
    await wrapper.find('#video-search').setValue('sea');

    await wrapper.find('[data-search-result]').trigger('click');
    await wrapper.find('[data-lock-in]').trigger('click');

    expect(wrapper.emitted('guess')).toEqual([[{ videoId: 'sea', channelId: 'c-ocean' }]]);
  });

  it('forgets a pick that the current results no longer show', async () => {
    const wrapper = mountSearch();
    await wrapper.find('#video-search').setValue('sea');
    await wrapper.find('[data-search-result]').trigger('click');

    await wrapper.find('#video-search').setValue('kitchen');
    await wrapper.find('[data-lock-in]').trigger('click');

    expect(wrapper.emitted('guess')).toBeUndefined();
    expect((wrapper.find('[data-lock-in]').element as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps a pick the results still show', async () => {
    const wrapper = mountSearch();
    await wrapper.find('#video-search').setValue('sea');
    await wrapper.find('[data-search-result]').trigger('click');

    await wrapper.find('#video-search').setValue('salty');
    await wrapper.find('[data-lock-in]').trigger('click');

    expect(wrapper.emitted('guess')).toEqual([[{ videoId: 'sea', channelId: 'c-ocean' }]]);
  });

  it('cannot lock in before something is picked', async () => {
    const wrapper = mountSearch();

    await wrapper.find('[data-lock-in]').trigger('click');

    expect(wrapper.emitted('guess')).toBeUndefined();
    expect((wrapper.find('[data-lock-in]').element as HTMLButtonElement).disabled).toBe(true);
  });

  it('cannot lock in while disabled', async () => {
    const wrapper = mountSearch({ disabled: true });
    await wrapper.find('#video-search').setValue('sea');

    expect((wrapper.find('#video-search').element as HTMLInputElement).disabled).toBe(true);
    expect((wrapper.find('[data-lock-in]').element as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows why a guess was refused', () => {
    const wrapper = mountSearch({ rejection: GuessRejectionReason.UnknownVideo });

    expect(wrapper.text()).toContain('game.guessErrors.unknownVideo');
  });

  describe('guess the channel', () => {
    it('lists the channels in place of search', () => {
      const wrapper = mountSearch({ mode: GameMode.GuessTheChannel });

      const results = wrapper.findAll('[data-search-result]').map((result) => result.text());
      expect(results).toEqual(['Kitchen Weekly', 'Ocean Facts', 'Science Corner']);
      expect(wrapper.text()).not.toContain('Why is the sky blue?');
    });

    it('narrows the channels by name', async () => {
      const wrapper = mountSearch({ mode: GameMode.GuessTheChannel });

      await wrapper.find('#video-search').setValue('ocean');

      expect(wrapper.findAll('[data-search-result]').map((result) => result.text())).toEqual(['Ocean Facts']);
    });

    it('guesses a channel with no video', async () => {
      const wrapper = mountSearch({ mode: GameMode.GuessTheChannel });

      await wrapper.findAll('[data-search-result]')[2]?.trigger('click');
      await wrapper.find('[data-lock-in]').trigger('click');

      expect(wrapper.emitted('guess')).toEqual([[{ videoId: null, channelId: 'c-science' }]]);
    });
  });
});
