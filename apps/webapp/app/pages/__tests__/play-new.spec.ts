import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { heads, mountOptions, navigations, stubAutoImports } from '~/components/__tests__/harness';
import { GameServerRefusal } from '~/fetchers/GameServerRefusal';
import type { StubBackend } from '~/services/__tests__/stubBackend';
import { stubBackend } from '~/services/__tests__/stubBackend';
import { useAuthStore } from '~/stores/auth';
import { useGameStore } from '~/stores/game';
import { fakeGameRoom } from '~/test/fakeGameRoom';
import type { ApiRequest } from '~/types';
import { GameRefusalReason } from '~/types';
import NewGamePage from '../play/new.vue';

const fetchers = vi.hoisted(() => ({ createGame: vi.fn(), joinGame: vi.fn() }));
// Only the two calls that open a connection are faked; listening and sending run for real
// against the fake room.
vi.mock('~/fetchers/game.fetchers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/fetchers/game.fetchers')>()),
  ...fetchers,
}));

/**
 * The create-a-game page, end to end through its real composables, forms and stores,
 * against a model of the backend for the import and a fake game server for the room.
 */
describe('play/new.vue', () => {
  let backend: StubBackend;

  async function importPlaylist(wrapper: ReturnType<typeof mount>, link: string): Promise<void> {
    await wrapper.find('#playlist-link').setValue(link);
    await wrapper.find('form').trigger('submit');
    await flushPromises();
  }

  beforeEach(() => {
    stubAutoImports();
    setActivePinia(createPinia());
    backend = stubBackend();
    backend.putPlaylist('PLworldplaylist1', [
      makePlaylistVideoJSON({ videoId: 'a', channelId: 'channel-1' }),
      makePlaylistVideoJSON({ videoId: 'b', channelId: 'channel-2' }),
      makePlaylistVideoJSON({ videoId: 'c', channelId: 'channel-2' }),
      makePlaylistVideoJSON({ videoId: 'd', channelId: 'channel-2' }),
      makePlaylistVideoJSON({ videoId: 'e', channelId: 'channel-2' }),
    ]);
    useAuthStore().adoptTransport(backend.client);
    fetchers.createGame.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sets a page title', () => {
    mount(NewGamePage, { global: mountOptions() });

    expect(heads).toEqual([{ title: 'game.new.title' }]);
  });

  it('shows only the playlist step until something is imported', () => {
    const wrapper = mount(NewGamePage, { global: mountOptions() });

    expect(wrapper.find('#playlist-link').exists()).toBe(true);
    expect(wrapper.find('#game-nickname').exists()).toBe(false);
  });

  it('shows the counts and then the settings once a playlist is imported', async () => {
    const wrapper = mount(NewGamePage, { global: mountOptions() });

    await importPlaylist(wrapper, 'PLworldplaylist1');

    expect(wrapper.text()).toContain('game.playlist.summary|{"videoCount":5,"channelCount":2}');
    expect(wrapper.find('#game-nickname').exists()).toBe(true);
  });

  it('tells the person when the link is no playlist, and offers no settings', async () => {
    const wrapper = mount(NewGamePage, { global: mountOptions() });

    await importPlaylist(wrapper, 'https://example.com/?list=nope');

    expect(wrapper.text()).toContain('game.playlistErrors.invalidLink');
    expect(wrapper.find('#game-nickname').exists()).toBe(false);
  });

  it('creates the room from the import and navigates to it', async () => {
    fetchers.createGame.mockResolvedValue(fakeGameRoom('room-1').room);
    const wrapper = mount(NewGamePage, { global: mountOptions() });
    await importPlaylist(wrapper, 'PLworldplaylist1');

    await wrapper.find('#game-nickname').setValue('Ada');
    await wrapper.findAll('form')[1]?.trigger('submit');
    await flushPromises();

    const call = fetchers.createGame.mock.calls[0] as unknown[];
    const [serverUrl, importId, settings, nickname] = call;
    expect(serverUrl).toBe('ws://game.test');
    expect(typeof importId).toBe('string');
    expect(settings).toEqual({ ...defaultGameSettings(), roundCount: 5 });
    expect(nickname).toBe('Ada');
    expect(navigations).toEqual(['/play/room-1']);
    expect(useGameStore().roomId).toBe('room-1');
  });

  it('stays on the page and says why when the game server refuses', async () => {
    fetchers.createGame.mockRejectedValue(new GameServerRefusal(GameRefusalReason.Unavailable));
    const wrapper = mount(NewGamePage, { global: mountOptions() });
    await importPlaylist(wrapper, 'PLworldplaylist1');

    await wrapper.find('#game-nickname').setValue('Ada');
    await wrapper.findAll('form')[1]?.trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('game.errors.unavailable');
    expect(navigations).toEqual([]);
  });

  it('hides the settings form while a re-import is in flight, so create cannot fire on the old playlist', async () => {
    const wrapper = mount(NewGamePage, { global: mountOptions() });
    await importPlaylist(wrapper, 'PLworldplaylist1');
    expect(wrapper.find('#game-nickname').exists()).toBe(true);

    let release: () => void = () => undefined;
    useAuthStore().adoptTransport(async <T>(request: ApiRequest): Promise<T> => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return backend.client<T>(request);
    });
    await wrapper.find('#playlist-link').setValue('PLworldplaylist1');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.find('#game-nickname').exists()).toBe(false);

    release();
    await flushPromises();
    expect(wrapper.find('#game-nickname').exists()).toBe(true);
  });
});
