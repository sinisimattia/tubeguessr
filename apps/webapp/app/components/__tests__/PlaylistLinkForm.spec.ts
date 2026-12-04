import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { PlaylistImportFailure } from '~/types';
import PlaylistLinkForm from '../organisms/PlaylistLinkForm.vue';
import { mountOptions, stubAutoImports } from './harness';

function mountForm(props: Record<string, unknown> = {}) {
  return mount(PlaylistLinkForm, { props, global: mountOptions() });
}

describe('PlaylistLinkForm', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('emits the trimmed link when submitted', async () => {
    const wrapper = mountForm();
    await wrapper.find('#playlist-link').setValue('  https://www.youtube.com/playlist?list=PLfixture0001  ');

    await wrapper.find('form').trigger('submit');

    expect(wrapper.emitted('submit')).toEqual([['https://www.youtube.com/playlist?list=PLfixture0001']]);
  });

  it('emits nothing for an empty field', async () => {
    const wrapper = mountForm();
    await wrapper.find('#playlist-link').setValue('   ');

    await wrapper.find('form').trigger('submit');

    expect(wrapper.emitted('submit')).toBeUndefined();
  });

  it('shows the counts of an imported playlist', () => {
    const wrapper = mountForm({ summary: { videoCount: 7, channelCount: 3 } });

    expect(wrapper.text()).toContain('game.playlist.summary|{"videoCount":7,"channelCount":3}');
  });

  it.each(Object.values(PlaylistImportFailure))('shows the translated message for %s', (failure) => {
    const wrapper = mountForm({ failure });

    expect(wrapper.text()).toContain(`game.playlistErrors.${failure}`);
  });

  it('shows neither counts nor an error before anything happened', () => {
    const text = mountForm().text();

    expect(text).not.toContain('game.playlist.summary');
    expect(text).not.toContain('game.playlistErrors.');
  });

  it('is locked while an import is in flight', () => {
    const wrapper = mountForm({ pending: true });

    expect((wrapper.find('#playlist-link').element as HTMLInputElement).disabled).toBe(true);
  });
});
