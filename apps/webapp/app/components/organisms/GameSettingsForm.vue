<script setup lang="ts">
import { GameMode, GuessVisibility } from '@tubeguessr/core/games/enums';
import {
  ChannelModeNeedsSeveralChannelsError,
  InvalidGameSettingsError,
  NotEnoughVideosError,
} from '@tubeguessr/core/games/errors';
import {
  canPlayGuessTheChannel,
  defaultGameSettings,
  validateGameSettings,
} from '@tubeguessr/core/games/policies';
import type { GameSettings } from '@tubeguessr/core/games/types';
import type { GameRefusalReason, GameSubmission, PlaylistSummary } from '~/types';

/**
 * Choosing how a game plays, and who the host is.
 *
 * ## The bounds are core's, and this form never states them
 *
 * Every keystroke runs the whole settings object through core's `validateGameSettings`
 * against the playlist's counts, and whatever it throws is what the person is told. The
 * numbers (1 to 20 rounds, and the rest) are therefore written once, in core; a change to
 * them reaches this form without an edit, and no `min`/`max` attribute here can fall out of
 * step with the rule the game server enforces. The cost is that a message says a value is
 * out of range without saying the range, which is the price of a single source.
 *
 * ## Guess the channel needs the playlist to allow it
 *
 * The option is disabled, with the reason written beside it, when the playlist has a single
 * channel. The same rule is in `validateGameSettings`, so a mode that somehow stayed chosen
 * still cannot be submitted.
 *
 * ## It emits, it does not create
 *
 * Pressing create emits `submit` with settings that already passed core's check. Making the
 * room is the page's; this form shows what came back (`refusal`) and locks while it waits
 * (`pending`).
 */
interface Props {
  /** What the imported playlist holds, which some settings are checked against. */
  summary: PlaylistSummary;
  /** Whether a game is being created. */
  pending?: boolean;
  /** Why the game server refused the last attempt, or `null`. */
  refusal?: GameRefusalReason | null;
}

const props = withDefaults(defineProps<Props>(), {
  pending: false,
  refusal: null,
});

const emit = defineEmits<{
  /** The settings are valid and the host pressed create. */
  submit: [submission: GameSubmission];
}>();

const { t } = useI18n();

/** The settings a form that has not been touched shows. A fresh object, as core promises. */
const initial = defaultGameSettings();

const mode = ref<string>(initial.mode);
const guessVisibility = ref<string>(initial.guessVisibility);
// Numbers are held as the text typed: a number input's `v-model` is a string, and an
// empty or half-typed field has no number to hold.
const roundCountInput = ref(String(initial.roundCount));
const roundTimerSecondsInput = ref(String(initial.roundTimerSeconds));
const firstLockInCountdownEnabled = ref(initial.firstLockInCountdownEnabled);
const firstLockInCountdownSecondsInput = ref(String(initial.firstLockInCountdownSeconds));
const speedBonusEnabled = ref(initial.speedBonusEnabled);
const streamerMode = ref(initial.streamerMode);
const nickname = ref('');
/** Whether create has been pressed, which is when an empty nickname starts to matter. */
const attempted = ref(false);

// Switching the countdown off removes its seconds field. Resetting the value with it means
// a figure that was refused cannot stay behind, invisible, and block a submission nobody
// can see the reason for.
watch(firstLockInCountdownEnabled, (enabled) => {
  if (!enabled) {
    firstLockInCountdownSecondsInput.value = String(initial.firstLockInCountdownSeconds);
  }
});

/** The settings as currently typed. `Number('')` is 0, which core refuses all the same. */
const settings = computed<GameSettings>(() => ({
  mode: mode.value as GameMode,
  roundCount: Number(roundCountInput.value),
  roundTimerSeconds: Number(roundTimerSecondsInput.value),
  guessVisibility: guessVisibility.value as GuessVisibility,
  firstLockInCountdownEnabled: firstLockInCountdownEnabled.value,
  firstLockInCountdownSeconds: Number(firstLockInCountdownSecondsInput.value),
  speedBonusEnabled: speedBonusEnabled.value,
  streamerMode: streamerMode.value,
}));

/** The one setting core refused, and what to tell the person about it. */
interface SettingsProblem {
  /** Which field to put the message beside. */
  field: 'roundCount' | 'roundTimerSeconds' | 'firstLockInCountdownSeconds' | 'mode';
  message: string;
}

const FIELDS_WITH_RANGES = ['roundCount', 'roundTimerSeconds', 'firstLockInCountdownSeconds'] as const;

/** What `validateGameSettings` makes of the settings right now, as a message, or `null`. */
const problem = computed<SettingsProblem | null>(() => {
  try {
    validateGameSettings(settings.value, props.summary);
    return null;
  } catch (error) {
    if (error instanceof InvalidGameSettingsError) {
      const field = FIELDS_WITH_RANGES.find((known) => known === error.field);
      if (field !== undefined) {
        return {
          field,
          message: t('game.settingsErrors.outOfRange', { field: t(`game.settings.${field}`) }),
        };
      }
    }
    if (error instanceof NotEnoughVideosError) {
      return {
        field: 'roundCount',
        message: t('game.settingsErrors.notEnoughVideos', { available: error.available }),
      };
    }
    if (error instanceof ChannelModeNeedsSeveralChannelsError) {
      return { field: 'mode', message: t('game.errors.channelModeNeedsSeveralChannels') };
    }
    // Anything else is a rule this form was not written for. It must still block the
    // submission and say so, and a throw here would take the whole render down.
    return { field: 'roundCount', message: t('game.settingsErrors.unknown') };
  }
});

/** The message for one field, or nothing. */
function errorFor(field: SettingsProblem['field']): string {
  return problem.value?.field === field ? problem.value.message : '';
}

const channelModeAllowed = computed(() => canPlayGuessTheChannel(props.summary));

const modeOptions = computed(() => [
  {
    value: GameMode.Regular,
    label: t('game.settings.modeRegular'),
    description: t('game.settings.modeRegularHint'),
  },
  {
    value: GameMode.GuessTheChannel,
    label: t('game.settings.modeGuessTheChannel'),
    description: channelModeAllowed.value
      ? t('game.settings.modeGuessTheChannelHint')
      : t('game.settings.modeNeedsChannels'),
    disabled: !channelModeAllowed.value,
  },
]);

const visibilityOptions = computed(() => [
  {
    value: GuessVisibility.EndOfRound,
    label: t('game.settings.visibilityEndOfRound'),
    description: t('game.settings.visibilityEndOfRoundHint'),
  },
  {
    value: GuessVisibility.Live,
    label: t('game.settings.visibilityLive'),
    description: t('game.settings.visibilityLiveHint'),
  },
]);

const nicknameError = computed(() => (
  attempted.value && nickname.value.trim() === '' ? t('game.settingsErrors.nicknameRequired') : ''
));

function submit(): void {
  attempted.value = true;
  if (problem.value !== null || nickname.value.trim() === '') return;
  emit('submit', { settings: settings.value, nickname: nickname.value.trim() });
}
</script>

<template>
  <AppStack as="form" gap="lg" @submit.prevent="submit">
    <AppAlert v-if="refusal !== null" variant="error">{{ t(`game.errors.${refusal}`) }}</AppAlert>

    <FormField :label="t('game.settings.mode')" :error="errorFor('mode')">
      <AppRadioGroup
        v-model="mode"
        name="game-mode"
        :options="modeOptions"
        :disabled="pending"
      />
    </FormField>

    <FormField
      id="game-round-count"
      :label="t('game.settings.roundCount')"
      :error="errorFor('roundCount')"
    >
      <AppInput
        id="game-round-count"
        v-model="roundCountInput"
        type="number"
        :disabled="pending"
        :has-error="errorFor('roundCount') !== ''"
      />
    </FormField>

    <FormField
      id="game-round-timer"
      :label="t('game.settings.roundTimerSeconds')"
      :error="errorFor('roundTimerSeconds')"
    >
      <AppInput
        id="game-round-timer"
        v-model="roundTimerSecondsInput"
        type="number"
        :disabled="pending"
        :has-error="errorFor('roundTimerSeconds') !== ''"
      />
    </FormField>

    <FormField :label="t('game.settings.guessVisibility')">
      <AppRadioGroup
        v-model="guessVisibility"
        name="game-guess-visibility"
        :options="visibilityOptions"
        :disabled="pending"
      />
    </FormField>

    <AppToggle
      id="game-first-lock-in-enabled"
      v-model="firstLockInCountdownEnabled"
      :label="t('game.settings.firstLockInCountdownEnabled')"
      :description="t('game.settings.firstLockInCountdownEnabledHint')"
      :disabled="pending"
    />

    <FormField
      v-if="firstLockInCountdownEnabled"
      id="game-first-lock-in-seconds"
      :label="t('game.settings.firstLockInCountdownSeconds')"
      :error="errorFor('firstLockInCountdownSeconds')"
    >
      <AppInput
        id="game-first-lock-in-seconds"
        v-model="firstLockInCountdownSecondsInput"
        type="number"
        :disabled="pending"
        :has-error="errorFor('firstLockInCountdownSeconds') !== ''"
      />
    </FormField>

    <AppToggle
      id="game-speed-bonus"
      v-model="speedBonusEnabled"
      :label="t('game.settings.speedBonusEnabled')"
      :description="t('game.settings.speedBonusEnabledHint')"
      :disabled="pending"
    />

    <AppToggle
      id="game-streamer-mode"
      v-model="streamerMode"
      :label="t('game.settings.streamerMode')"
      :description="t('game.settings.streamerModeHint')"
      :disabled="pending"
    />

    <FormField id="game-nickname" :label="t('game.settings.nickname')" :error="nicknameError">
      <AppInput
        id="game-nickname"
        v-model="nickname"
        autocomplete="nickname"
        :disabled="pending"
        :has-error="nicknameError !== ''"
      />
    </FormField>

    <AppButton type="submit" :loading="pending" :disabled="problem !== null">
      {{ t('game.settings.create') }}
    </AppButton>
  </AppStack>
</template>
