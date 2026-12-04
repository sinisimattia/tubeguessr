import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import type { Leaderboard } from '~/types';
import ViewerLeaderboard from '../organisms/ViewerLeaderboard.vue';
import { mountOptions, stubAutoImports } from './harness';

/** A top list of three, with a tie for first. */
function leaderboard(own: Leaderboard['own']): Leaderboard {
  return {
    top: [
      { sessionId: 's-1', nickname: 'Ada', score: 9000, rank: 1 },
      { sessionId: 's-2', nickname: 'Grace', score: 9000, rank: 1 },
      { sessionId: 's-3', nickname: 'Linus', score: 100, rank: 3 },
    ],
    own,
    total: 250,
  };
}

function mountLeaderboard(board: Leaderboard, sessionId: string | null) {
  return mount(ViewerLeaderboard, {
    props: { leaderboard: board, sessionId },
    global: mountOptions(),
  });
}

describe('ViewerLeaderboard', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the top rows with the ranks the room gave, ties included', () => {
    const rows = mountLeaderboard(leaderboard(null), null)
      .findAll('[data-leaderboard-row]')
      .map((row) => row.text());

    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('game.standings.rank|{"rank":1}');
    expect(rows[0]).toContain('Ada');
    expect(rows[0]).toContain('game.standings.points|{"points":9000}');
    expect(rows[1]).toContain('game.standings.rank|{"rank":1}');
    expect(rows[2]).toContain('game.standings.rank|{"rank":3}');
  });

  it('marks the viewer inside the top rows, without repeating them underneath', () => {
    const wrapper = mountLeaderboard(
      leaderboard({ sessionId: 's-2', nickname: 'Grace', score: 9000, rank: 1 }),
      's-2',
    );

    expect(wrapper.findAll('[data-leaderboard-row]')[1]?.text()).toContain('game.lobby.you');
    expect(wrapper.find('[data-own-row]').exists()).toBe(false);
  });

  it('adds the viewer\'s own row, as their place out of everyone, when outside the top', () => {
    const wrapper = mountLeaderboard(
      leaderboard({ sessionId: 's-99', nickname: 'Me', score: 40, rank: 120 }),
      's-99',
    );
    const own = wrapper.find('[data-own-row]');

    expect(own.exists()).toBe(true);
    expect(own.text()).toContain('game.leaderboard.ownRank|{"rank":120,"total":250}');
    expect(own.text()).toContain('Me');
    expect(own.text()).toContain('game.standings.points|{"points":40}');
  });

  it('says so when nobody has scored yet', () => {
    const wrapper = mountLeaderboard({ top: [], own: null, total: 0 }, null);

    expect(wrapper.text()).toContain('game.leaderboard.empty');
  });
});
