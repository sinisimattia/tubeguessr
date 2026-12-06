import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import FinalStandings from '../organisms/FinalStandings.vue';
import { mountOptions, stubAutoImports } from './harness';

describe('FinalStandings', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ranks the players in the order given, with their scores, and marks the viewer', () => {
    const wrapper = mount(FinalStandings, {
      props: {
        standings: [
          { sessionId: 's-2', nickname: 'Grace', score: 9000, rank: 1 },
          { sessionId: 's-1', nickname: 'Ada', score: 1000, rank: 2 },
        ],
        sessionId: 's-1',
      },
      global: mountOptions(),
    });
    const rows = wrapper.findAll('[data-standing-row]').map((row) => row.text());

    expect(rows[0]).toContain('game.standings.rank|{"rank":1}');
    expect(rows[0]).toContain('Grace');
    expect(rows[0]).toContain('game.standings.points|{"points":9000}');
    expect(rows[1]).toContain('Ada');
    expect(rows[1]).toContain('game.lobby.you');
  });

  it('shows the rank each standing carries, so tied players share one', () => {
    const wrapper = mount(FinalStandings, {
      props: {
        standings: [
          { sessionId: 's-1', nickname: 'Ada', score: 0, rank: 1 },
          { sessionId: 's-2', nickname: 'Grace', score: 0, rank: 1 },
        ],
        sessionId: null,
      },
      global: mountOptions(),
    });
    const rows = wrapper.findAll('[data-standing-row]').map((row) => row.text());

    expect(rows[0]).toContain('game.standings.rank|{"rank":1}');
    expect(rows[1]).toContain('game.standings.rank|{"rank":1}');
  });

  it('lets the host play again, and passes the request on', async () => {
    const wrapper = mount(FinalStandings, {
      props: { standings: [], sessionId: 's-1', isHost: true },
      global: mountOptions(),
    });

    await wrapper.get('[data-play-again]').trigger('click');

    expect(wrapper.emitted('playAgain')).toHaveLength(1);
  });

  it('offers a new game', () => {
    const wrapper = mount(FinalStandings, {
      props: { standings: [], sessionId: null },
      global: mountOptions(),
    });

    expect(wrapper.find('a[href="/play/new"]').exists()).toBe(true);
  });
});
