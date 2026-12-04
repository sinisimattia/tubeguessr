import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useCountdown } from '~/composables/useCountdown';
import { stubNuxtAutoImports } from '~/test/stubNuxtAutoImports';

const NOW = 1_700_000_000_000;

describe('useCountdown', () => {
  beforeEach(() => {
    stubNuxtAutoImports();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('has nothing to count while there is no deadline', () => {
    const scope = effectScope();
    const { secondsLeft } = scope.run(() => useCountdown(ref(0)))!;

    expect(secondsLeft.value).toBeNull();
    scope.stop();
  });

  it('counts whole seconds down to the deadline, rounding up', async () => {
    const deadline = ref(0);
    const scope = effectScope();
    const { secondsLeft } = scope.run(() => useCountdown(deadline))!;

    deadline.value = NOW + 30_000;
    await nextTick();
    expect(secondsLeft.value).toBe(30);

    vi.advanceTimersByTime(10_500);
    expect(secondsLeft.value).toBe(20);

    vi.advanceTimersByTime(30_000);
    expect(secondsLeft.value).toBe(0);
    scope.stop();
  });

  it('follows a deadline that moves closer', async () => {
    const deadline = ref(NOW + 30_000);
    const scope = effectScope();
    const { secondsLeft } = scope.run(() => useCountdown(deadline))!;

    deadline.value = NOW + 15_000;
    await nextTick();

    expect(secondsLeft.value).toBe(15);
    scope.stop();
  });

  it('stops ticking when its owner goes away', () => {
    const scope = effectScope();
    scope.run(() => useCountdown(ref(NOW + 30_000)));

    scope.stop();

    expect(vi.getTimerCount()).toBe(0);
  });
});
