import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import GameOverActions from '../molecules/GameOverActions.vue';
import { mountOptions, stubAutoImports } from './harness';

describe('GameOverActions', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gives the host a play-again button that emits, and a link to a new game', async () => {
    const wrapper = mount(GameOverActions, { props: { isHost: true }, global: mountOptions() });

    expect(wrapper.text()).toContain('game.standings.playAgain');
    expect(wrapper.text()).toContain('game.standings.playAgainHint');
    await wrapper.get('[data-play-again]').trigger('click');

    expect(wrapper.emitted('playAgain')).toHaveLength(1);
    expect(wrapper.find('a[href="/play/new"]').exists()).toBe(true);
  });

  it('tells everyone else the host can play again, with no button of their own', () => {
    const wrapper = mount(GameOverActions, { props: { isHost: false }, global: mountOptions() });

    expect(wrapper.find('[data-play-again]').exists()).toBe(false);
    expect(wrapper.text()).toContain('game.standings.waitingForHost');
    expect(wrapper.find('a[href="/play/new"]').exists()).toBe(true);
  });
});
