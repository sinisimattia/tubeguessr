import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import StreamerRoundStatus from '../organisms/StreamerRoundStatus.vue';
import { mountOptions, stubAutoImports } from './harness';

function mountStatus(props: Record<string, unknown> = {}) {
  return mount(StreamerRoundStatus, {
    props: { lockedInCount: 3, viewerCount: 12, canSkip: false, ...props },
    global: mountOptions(),
  });
}

describe('StreamerRoundStatus', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says how many of the viewers have locked in', () => {
    expect(mountStatus().text()).toContain('game.streamer.lockedIn|{"count":3,"total":12}');
  });

  it('offers skip to the host alone', async () => {
    expect(mountStatus().find('[data-skip-round]').exists()).toBe(false);

    const wrapper = mountStatus({ canSkip: true });
    await wrapper.find('[data-skip-round]').trigger('click');

    expect(wrapper.text()).toContain('game.streamer.skip');
    expect(wrapper.emitted('skip')).toHaveLength(1);
  });
});
