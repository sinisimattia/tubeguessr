import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { GameMode, GuessVisibility } from '@tubeguessr/core/games/enums';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type { GameSubmission } from '~/types';
import { GameRefusalReason } from '~/types';
import GameSettingsForm from '../organisms/GameSettingsForm.vue';
import { mountOptions, stubAutoImports } from './harness';

/**
 * The settings form, mounted against the real atoms and the real `validateGameSettings`.
 *
 * What is asserted about bounds is *that* a value outside them is refused and what the
 * person is told, never what the bounds are: the numbers below are far outside any
 * plausible range (zero, a thousand, a fraction) so this file does not restate core.
 */

/** A playlist with enough of everything for any default game. */
const SEVERAL_CHANNELS = { videoCount: 30, channelCount: 4 };

/** A playlist that is all one channel's. */
const ONE_CHANNEL = { videoCount: 30, channelCount: 1 };

function mountForm(props: Record<string, unknown> = {}) {
  return mount(GameSettingsForm, {
    props: { summary: SEVERAL_CHANNELS, ...props },
    global: mountOptions(),
  });
}

describe('GameSettingsForm', () => {
  beforeEach(() => {
    stubAutoImports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is prefilled with core\'s defaults', () => {
    const defaults = defaultGameSettings();
    const wrapper = mountForm();

    expect((wrapper.find('#game-round-count').element as HTMLInputElement).value)
      .toBe(String(defaults.roundCount));
    expect((wrapper.find('#game-round-timer').element as HTMLInputElement).value)
      .toBe(String(defaults.roundTimerSeconds));
    expect(wrapper.find('#game-first-lock-in-enabled').attributes('aria-checked'))
      .toBe(String(defaults.firstLockInCountdownEnabled));
    expect(wrapper.find('#game-speed-bonus').attributes('aria-checked'))
      .toBe(String(defaults.speedBonusEnabled));
    expect((wrapper.find(`input[type=radio][value="${defaults.mode}"]`).element as HTMLInputElement).checked)
      .toBe(true);
    expect((wrapper.find(`input[type=radio][value="${defaults.guessVisibility}"]`).element as HTMLInputElement).checked)
      .toBe(true);
  });

  it('emits the defaults and the nickname when nothing is changed', async () => {
    const wrapper = mountForm();
    await wrapper.find('#game-nickname').setValue('Ada');

    await wrapper.find('form').trigger('submit');

    const [submission] = wrapper.emitted('submit')?.[0] as [GameSubmission];
    expect(submission.settings).toEqual(defaultGameSettings());
    expect(submission.nickname).toBe('Ada');
  });

  describe('guess the channel', () => {
    it('is disabled when the playlist has a single channel, with the reason', () => {
      const wrapper = mountForm({ summary: ONE_CHANNEL });

      const radio = wrapper.find(`input[type=radio][value="${GameMode.GuessTheChannel}"]`);
      expect((radio.element as HTMLInputElement).disabled).toBe(true);
      expect(wrapper.text()).toContain('game.settings.modeNeedsChannels');
    });

    it('is enabled with several channels, and then emitted when chosen', async () => {
      const wrapper = mountForm();
      const radio = wrapper.find(`input[type=radio][value="${GameMode.GuessTheChannel}"]`);
      expect((radio.element as HTMLInputElement).disabled).toBe(false);
      expect(wrapper.text()).not.toContain('game.settings.modeNeedsChannels');

      await radio.setValue(true);
      await wrapper.find('#game-nickname').setValue('Ada');
      await wrapper.find('form').trigger('submit');

      const [submission] = wrapper.emitted('submit')?.[0] as [GameSubmission];
      expect(submission.settings.mode).toBe(GameMode.GuessTheChannel);
    });

    it('keeps the regular mode regular on a single-channel playlist', async () => {
      const wrapper = mountForm({ summary: ONE_CHANNEL });
      await wrapper.find('#game-nickname').setValue('Ada');

      await wrapper.find('form').trigger('submit');

      const [submission] = wrapper.emitted('submit')?.[0] as [GameSubmission];
      expect(submission.settings.mode).toBe(GameMode.Regular);
    });
  });

  describe('bounds', () => {
    it.each([
      ['#game-round-count', '0'],
      ['#game-round-count', '1000'],
      ['#game-round-count', '2.5'],
      ['#game-round-count', ''],
      ['#game-round-timer', '1'],
      ['#game-round-timer', '100000'],
      ['#game-first-lock-in-seconds', '0'],
      ['#game-first-lock-in-seconds', '100000'],
    ])('refuses %s set to "%s": a message beside the field and no submission', async (selector, typed) => {
      const wrapper = mountForm();
      await wrapper.find('#game-nickname').setValue('Ada');
      // The seconds field only exists while the countdown is switched on.
      if (selector === '#game-first-lock-in-seconds') {
        await wrapper.find('#game-first-lock-in-enabled').trigger('click');
      }

      await wrapper.find(selector).setValue(typed);
      await wrapper.find('form').trigger('submit');

      expect(wrapper.text()).toContain('game.settingsErrors.outOfRange');
      expect(wrapper.emitted('submit')).toBeUndefined();
      expect((wrapper.find('button[type=submit]').element as HTMLButtonElement).disabled).toBe(true);
    });

    it('names the field that is out of range', async () => {
      const wrapper = mountForm();

      await wrapper.find('#game-round-timer').setValue('1');

      expect(wrapper.text()).toContain('"field":"game.settings.roundTimerSeconds"');
    });

    it('refuses more rounds than the playlist has videos, saying how many it has', async () => {
      const wrapper = mountForm({ summary: { videoCount: 3, channelCount: 2 } });
      await wrapper.find('#game-nickname').setValue('Ada');

      await wrapper.find('#game-round-count').setValue('4');
      await wrapper.find('form').trigger('submit');

      expect(wrapper.text()).toContain('game.settingsErrors.notEnoughVideos|{"available":3}');
      expect(wrapper.emitted('submit')).toBeUndefined();
    });

    it('accepts a value back in range after it was refused', async () => {
      const wrapper = mountForm();
      await wrapper.find('#game-nickname').setValue('Ada');
      await wrapper.find('#game-round-count').setValue('0');
      expect(wrapper.text()).toContain('game.settingsErrors.outOfRange');

      await wrapper.find('#game-round-count').setValue('3');
      await wrapper.find('form').trigger('submit');

      expect(wrapper.text()).not.toContain('game.settingsErrors.outOfRange');
      expect(wrapper.emitted('submit')).toHaveLength(1);
    });
  });

  describe('the nickname', () => {
    it('is required: blank refuses the submission and says why', async () => {
      const wrapper = mountForm();
      await wrapper.find('#game-nickname').setValue('   ');

      await wrapper.find('form').trigger('submit');

      expect(wrapper.text()).toContain('game.settingsErrors.nicknameRequired');
      expect(wrapper.emitted('submit')).toBeUndefined();
    });

    it('does not complain before anything has been typed', () => {
      expect(mountForm().text()).not.toContain('game.settingsErrors.nicknameRequired');
    });
  });

  it('emits the other choices as they were made', async () => {
    const wrapper = mountForm();
    await wrapper.find('#game-nickname').setValue('Ada');
    await wrapper.find('#game-round-count').setValue('8');
    await wrapper.find('#game-round-timer').setValue('45');
    await wrapper.find(`input[type=radio][value="${GuessVisibility.Live}"]`).setValue(true);

    await wrapper.find('form').trigger('submit');

    const [submission] = wrapper.emitted('submit')?.[0] as [GameSubmission];
    expect(submission.settings).toEqual({
      ...defaultGameSettings(),
      roundCount: 8,
      roundTimerSeconds: 45,
      guessVisibility: GuessVisibility.Live,
    });
  });

  describe('streamer mode', () => {
    it('is off by default, with a hint saying what it does', () => {
      const wrapper = mountForm();

      expect(wrapper.find('#game-streamer-mode').attributes('aria-checked')).toBe('false');
      expect(wrapper.text()).toContain('game.settings.streamerMode');
      expect(wrapper.text()).toContain('game.settings.streamerModeHint');
    });

    it('is emitted when switched on', async () => {
      const wrapper = mountForm();
      await wrapper.find('#game-nickname').setValue('Ada');

      await wrapper.find('#game-streamer-mode').trigger('click');
      await wrapper.find('form').trigger('submit');

      const [submission] = wrapper.emitted('submit')?.[0] as [GameSubmission];
      expect(submission.settings).toEqual({ ...defaultGameSettings(), streamerMode: true });
    });
  });

  describe('the first lock-in countdown', () => {
    it('shows its seconds only while it is switched on', async () => {
      const wrapper = mountForm();
      expect(wrapper.find('#game-first-lock-in-seconds').exists()).toBe(false);

      await wrapper.find('#game-first-lock-in-enabled').trigger('click');

      expect(wrapper.find('#game-first-lock-in-seconds').exists()).toBe(true);
    });

    it('is emitted with the seconds chosen', async () => {
      const wrapper = mountForm();
      await wrapper.find('#game-nickname').setValue('Ada');
      await wrapper.find('#game-first-lock-in-enabled').trigger('click');
      await wrapper.find('#game-first-lock-in-seconds').setValue('20');

      await wrapper.find('form').trigger('submit');

      const [submission] = wrapper.emitted('submit')?.[0] as [GameSubmission];
      expect(submission.settings.firstLockInCountdownEnabled).toBe(true);
      expect(submission.settings.firstLockInCountdownSeconds).toBe(20);
    });

    it('goes back to the default seconds when switched off, so nothing invalid hides', async () => {
      const wrapper = mountForm();
      await wrapper.find('#game-nickname').setValue('Ada');
      await wrapper.find('#game-first-lock-in-enabled').trigger('click');
      await wrapper.find('#game-first-lock-in-seconds').setValue('0');
      expect(wrapper.text()).toContain('game.settingsErrors.outOfRange');

      await wrapper.find('#game-first-lock-in-enabled').trigger('click');
      await wrapper.find('form').trigger('submit');

      expect(wrapper.text()).not.toContain('game.settingsErrors.outOfRange');
      const [submission] = wrapper.emitted('submit')?.[0] as [GameSubmission];
      expect(submission.settings.firstLockInCountdownSeconds)
        .toBe(defaultGameSettings().firstLockInCountdownSeconds);
    });
  });

  it('is locked while a game is being created', () => {
    const wrapper = mountForm({ pending: true });

    expect((wrapper.find('#game-round-count').element as HTMLInputElement).disabled).toBe(true);
    expect((wrapper.find('#game-nickname').element as HTMLInputElement).disabled).toBe(true);
  });

  it('shows the game server\'s refusal in words', () => {
    const wrapper = mountForm({ refusal: GameRefusalReason.ImportNotFound });

    expect(wrapper.text()).toContain('game.errors.importNotFound');
  });

  it('shows no refusal when there is none', () => {
    expect(mountForm().text()).not.toContain('game.errors.');
  });

  it('shows a generic message, and does not throw, when validation fails in an unforeseen way', async () => {
    const core = await import('@tubeguessr/core/games/policies');
    const spy = vi.spyOn(core, 'validateGameSettings').mockImplementation(() => {
      throw new Error('unforeseen');
    });
    try {
      const wrapper = mountForm();
      expect(wrapper.text()).toContain('game.settingsErrors.unknown');
      expect((wrapper.find('button[type=submit]').element as HTMLButtonElement).disabled).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });
});
