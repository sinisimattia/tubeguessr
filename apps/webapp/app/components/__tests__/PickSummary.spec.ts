import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import type { PickShareRow } from '~/types';
import PickSummary from '../organisms/PickSummary.vue';
import { mountOptions, stubAutoImports } from './harness';

const ROWS: PickShareRow[] = [
  { key: 'v-1', label: 'Why is the sky blue?', count: 3, percentage: 75 },
  { key: 'v-2', label: null, count: 1, percentage: 25 },
];

function mountSummary(props: Record<string, unknown> = {}) {
  return mount(PickSummary, {
    props: { rows: ROWS, lockedInCount: 4, ...props },
    global: mountOptions(),
  });
}

describe('PickSummary', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows each pick with its share of the lock-ins', () => {
    const rows = mountSummary().findAll('[data-pick-share]').map((row) => row.text());

    expect(rows[0]).toContain('Why is the sky blue?');
    expect(rows[0]).toContain('game.picks.share|{"percentage":75,"count":3}');
    expect(rows[1]).toContain('game.picks.unknownPick');
  });

  it('says how many locked in', () => {
    expect(mountSummary().text()).toContain('game.picks.title|{"count":4}');
  });

  it('says so when there are no picks to show', () => {
    expect(mountSummary({ rows: [], lockedInCount: 0 }).text()).toContain('game.picks.empty');
  });
});
