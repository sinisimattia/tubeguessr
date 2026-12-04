import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import type { RoomPlayerRow } from '~/types';
import LockInStatusList from '../organisms/LockInStatusList.vue';
import { mountOptions, stubAutoImports } from './harness';

describe('LockInStatusList', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says who has locked in and who is still guessing, and shows the picks it is given', () => {
    const players: RoomPlayerRow[] = [
      { sessionId: 's-1', nickname: 'Ada', isHost: true, isSelf: true, hasLockedIn: true, pickLabel: 'Sky' },
      { sessionId: 's-2', nickname: 'Grace', isHost: false, isSelf: false, hasLockedIn: false, pickLabel: null },
    ];

    const wrapper = mount(LockInStatusList, { props: { players }, global: mountOptions() });
    const rows = wrapper.findAll('[data-player-row]').map((row) => row.text());

    expect(rows[0]).toContain('Ada');
    expect(rows[0]).toContain('game.lockIn.locked');
    expect(rows[0]).toContain('Sky');
    expect(rows[1]).toContain('Grace');
    expect(rows[1]).toContain('game.lockIn.guessing');
  });
});
