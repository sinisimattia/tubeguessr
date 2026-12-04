import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { RoomPlayerRow } from '~/types';
import RoomLobby from '../organisms/RoomLobby.vue';
import { mountOptions, stubAutoImports } from './harness';

const PLAYERS: RoomPlayerRow[] = [
  { sessionId: 's-1', nickname: 'Ada', isHost: true, isSelf: false, hasLockedIn: false, pickLabel: null },
  { sessionId: 's-2', nickname: 'Grace', isHost: false, isSelf: true, hasLockedIn: false, pickLabel: null },
];

function mountLobby(props: Record<string, unknown> = {}) {
  return mount(RoomLobby, {
    props: { players: PLAYERS, isHost: false, inviteLink: 'http://localhost:3001/play/room-1', ...props },
    global: mountOptions(),
  });
}

describe('RoomLobby', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the players and marks the host and the viewer', () => {
    const text = mountLobby().text();

    expect(text).toContain('Ada');
    expect(text).toContain('Grace');
    expect(text).toContain('game.lobby.host');
    expect(text).toContain('game.lobby.you');
  });

  it('shows the invitation link', () => {
    expect(mountLobby().text()).toContain('http://localhost:3001/play/room-1');
  });

  it('copies the invitation link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const wrapper = mountLobby();

    await wrapper.find('[data-copy-link]').trigger('click');
    await flushPromises();

    expect(writeText).toHaveBeenCalledWith('http://localhost:3001/play/room-1');
    expect(wrapper.text()).toContain('game.lobby.copied');
  });

  it('lets only the host start', async () => {
    const guest = mountLobby();
    expect(guest.find('[data-start-game]').exists()).toBe(false);
    expect(guest.text()).toContain('game.lobby.waitingForHost');

    const host = mountLobby({ isHost: true });
    await host.find('[data-start-game]').trigger('click');

    expect(host.emitted('start')).toHaveLength(1);
  });

  describe('in a streamer room', () => {
    it('counts viewers rather than players', () => {
      const text = mountLobby({ viewerCount: 42, players: [PLAYERS[1]] }).text();

      expect(text).toContain('game.lobby.viewers|{"count":42}');
      expect(text).not.toContain('game.lobby.players');
      expect(text).toContain('Grace');
    });

    it('does not let the host start without a viewer, and says why', () => {
      const wrapper = mountLobby({ isHost: true, viewerCount: 0, players: [] });

      expect(wrapper.find('[data-start-game]').attributes('disabled')).toBeDefined();
      expect(wrapper.text()).toContain('game.lobby.needsViewers');
    });

    it('lets the host start once a viewer is in', async () => {
      const wrapper = mountLobby({ isHost: true, viewerCount: 1, players: [] });

      await wrapper.find('[data-start-game]').trigger('click');

      expect(wrapper.emitted('start')).toHaveLength(1);
      expect(wrapper.text()).not.toContain('game.lobby.needsViewers');
    });
  });
});
