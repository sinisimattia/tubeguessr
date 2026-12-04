import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import AppFooter from '../organisms/AppFooter.vue';
import { mountOptions, stubAutoImports } from './harness';

/** The links YouTube's API policies require every page to carry (RFC-0001 §3). */
describe('AppFooter', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  it('links to the terms and privacy pages and to the YouTube Terms of Service', () => {
    const wrapper = mount(AppFooter, { global: mountOptions() });
    const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));

    expect(hrefs).toEqual(['/terms', '/privacy', 'https://www.youtube.com/t/terms']);
  });

  it('opens the external YouTube link safely in a new tab', () => {
    const wrapper = mount(AppFooter, { global: mountOptions() });
    const youtube = wrapper.find('a[href="https://www.youtube.com/t/terms"]');

    expect(youtube.attributes('target')).toBe('_blank');
    expect(youtube.attributes('rel')).toBe('noopener noreferrer');
  });
});
