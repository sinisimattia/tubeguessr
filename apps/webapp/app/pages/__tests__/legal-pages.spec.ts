import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { heads, mountOptions, stubAutoImports } from '~/components/__tests__/harness';
import PrivacyPage from '../privacy.vue';
import TermsPage from '../terms.vue';

/** The two pages YouTube's API policies require: its Terms of Service and a privacy policy. */
describe('legal pages', () => {
  beforeEach(() => {
    stubAutoImports();
    heads.length = 0;
  });

  it('terms states the YouTube API use and links the YouTube Terms of Service', () => {
    const wrapper = mount(TermsPage, { global: mountOptions() });

    expect(wrapper.text()).toContain('legal.terms.youtubeApi');
    expect(wrapper.find('a[href="https://www.youtube.com/t/terms"]').exists()).toBe(true);
    expect(heads).toEqual([{ title: 'legal.terms.title' }]);
  });

  it('privacy states the YouTube API use and links the Google Privacy Policy', () => {
    const wrapper = mount(PrivacyPage, { global: mountOptions() });

    expect(wrapper.text()).toContain('legal.privacy.youtubeApi');
    expect(wrapper.find('a[href="https://policies.google.com/privacy"]').exists()).toBe(true);
    expect(heads).toEqual([{ title: 'legal.privacy.title' }]);
  });

  it('privacy names what the tab and the game server keep for a game in progress', () => {
    const wrapper = mount(PrivacyPage, { global: mountOptions() });

    expect(wrapper.text()).toContain('legal.privacy.reconnection');
    expect(wrapper.text()).toContain('legal.privacy.roomAddress');
  });

  it('privacy names who runs the service and how to reach them, as a mail link', () => {
    const wrapper = mount(PrivacyPage, { global: mountOptions() });

    expect(wrapper.text()).toContain('legal.privacy.operator');
    expect(wrapper.find('a[href="mailto:mattia@snisni.it"]').exists()).toBe(true);
  });

  it('shows neither page as a draft: the owner approved the copy', () => {
    for (const page of [PrivacyPage, TermsPage]) {
      expect(mount(page, { global: mountOptions() }).text()).not.toContain('legal.reviewNotice');
    }
  });
});
