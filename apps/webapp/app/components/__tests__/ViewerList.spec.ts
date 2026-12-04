import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import type { RoomPlayerRow } from '~/types';
import ViewerList from '../organisms/ViewerList.vue';
import { mountOptions, stubAutoImports } from './harness';

function viewer(sessionId: string, nickname: string): RoomPlayerRow {
  return { sessionId, nickname, isHost: false, isSelf: false, hasLockedIn: false, pickLabel: null };
}

const VIEWERS = [viewer('s-1', 'Ada'), viewer('s-2', 'Grace'), viewer('s-3', 'adalovelace')];

function mountList(viewers: readonly RoomPlayerRow[] = VIEWERS) {
  return mount(ViewerList, {
    props: { viewers },
    // The confirmation teleports to <body>; rendered in place here so it can be read.
    global: { ...mountOptions(), stubs: { teleport: true } },
  });
}

describe('ViewerList', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists every viewer, with how many there are', () => {
    const wrapper = mountList();

    expect(wrapper.findAll('[data-viewer-row]')).toHaveLength(3);
    expect(wrapper.text()).toContain('game.viewers.title|{"count":3}');
  });

  it('narrows the list to the nicknames that contain what is typed, ignoring case', async () => {
    const wrapper = mountList();

    await wrapper.find('#viewer-filter').setValue('ADA');

    const names = wrapper.findAll('[data-viewer-row]').map((row) => row.text());
    expect(names).toHaveLength(2);
    expect(names[0]).toContain('Ada');
    expect(names[1]).toContain('adalovelace');
  });

  it('says when nothing matches', async () => {
    const wrapper = mountList();

    await wrapper.find('#viewer-filter').setValue('nobody');

    expect(wrapper.text()).toContain('game.viewers.noMatch');
  });

  it('says when nobody has joined yet', () => {
    expect(mountList([]).text()).toContain('game.viewers.empty');
  });

  it('removes a viewer only once the host confirms', async () => {
    const wrapper = mountList();

    await wrapper.findAll('[data-kick]')[1]?.trigger('click');
    expect(wrapper.emitted('kick')).toBeUndefined();
    expect(wrapper.text()).toContain('game.viewers.kickMessage|{"nickname":"Grace"}');

    // The dialog's own button, which renders after every row's.
    const confirm = wrapper.findAll('button')
      .filter((button) => button.text() === 'game.viewers.kick')
      .at(-1);
    await confirm?.trigger('click');

    expect(wrapper.emitted('kick')).toEqual([['s-2']]);
  });

  it('removes nobody when the host cancels', async () => {
    const wrapper = mountList();

    await wrapper.findAll('[data-kick]')[0]?.trigger('click');
    const cancel = wrapper.findAll('button').find((button) => button.text() === 'common.actions.cancel');
    await cancel?.trigger('click');

    expect(wrapper.emitted('kick')).toBeUndefined();
    expect(wrapper.text()).not.toContain('game.viewers.kickMessage');
  });
});
