<script setup lang="ts">
import { GameMode } from '@tubeguessr/core/games/enums';
import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { GuessPick } from '~/types';
import { GuessRejectionReason } from '~/types';
import { createChannelSearch } from '~/utils/createChannelSearch';
import { createVideoSearch } from '~/utils/createVideoSearch';
import { listChannels } from '~/utils/listChannels';

/**
 * Finding the answer and locking it in.
 *
 * In regular mode the player searches the playlist's videos by title or channel name and
 * picks one; the guess carries the picked video **and its channel**, so the channel credit
 * comes with the video (RFC-0001 §5.1). In guess-the-channel mode the playlist's channels
 * are listed in place of the search, and typing narrows them; the guess is the channel
 * alone.
 *
 * **Results show titles and channel names only, never a thumbnail**: a thumbnail beside a
 * result would give the round away. At most ten results show.
 *
 * Presentational: it is handed the videos and emits `guess`. Whether the guess counts is the
 * room's; `pending` and `rejection` are what came of the last one.
 */
interface Props {
  /** The playlist's videos: what is searched. */
  videos: readonly PlaylistVideo[];
  /** What is guessed. */
  mode: GameMode;
  /** Whether guessing is closed (timer not running, or already locked in). */
  disabled?: boolean;
  /** Whether a guess is out with no answer yet. */
  pending?: boolean;
  /** Why the last guess was refused, or `null`. */
  rejection?: GuessRejectionReason | null;
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  pending: false,
  rejection: null,
});

const emit = defineEmits<{
  /** The player locked in this pick. */
  guess: [pick: GuessPick];
}>();

const { t } = useI18n();

/** The message key for each refusal; the server's codes are snake_case, the keys are not. */
const REJECTION_KEYS: Record<GuessRejectionReason, string> = {
  [GuessRejectionReason.InvalidGuess]: 'game.guessErrors.invalidGuess',
  [GuessRejectionReason.UnknownVideo]: 'game.guessErrors.unknownVideo',
  [GuessRejectionReason.UnknownChannel]: 'game.guessErrors.unknownChannel',
};

/** One line in the results: what is picked, and how it reads. */
interface SearchResult {
  key: string;
  pick: GuessPick;
  primary: string;
  secondary: string | null;
}

const query = ref('');
const selected = ref<GuessPick | null>(null);

const isChannelMode = computed(() => props.mode === GameMode.GuessTheChannel);
const searchVideos = computed(() => createVideoSearch(props.videos));
const searchChannels = computed(() => createChannelSearch(listChannels(props.videos)));

const results = computed<SearchResult[]>(() => {
  if (isChannelMode.value) {
    return searchChannels.value(query.value).map((channel) => ({
      key: channel.channelId,
      pick: { videoId: null, channelId: channel.channelId },
      primary: channel.channelTitle,
      secondary: null,
    }));
  }
  return searchVideos.value(query.value).map((video) => ({
    key: video.videoId,
    pick: { videoId: video.videoId, channelId: video.channelId },
    primary: video.title,
    secondary: video.channelTitle,
  }));
});

const placeholder = computed(() => (
  isChannelMode.value ? t('game.search.channelPlaceholder') : t('game.search.videoPlaceholder')
));

/** A video query that found nothing; an empty channel list cannot happen. */
const nothingFound = computed(() => (
  !isChannelMode.value && query.value.trim() !== '' && results.value.length === 0
));

// A pick the results no longer show is dropped: Lock in must send what is on screen.
watch(results, (visible) => {
  const held = selected.value;
  if (held === null) return;
  const stillShown = visible.some((result) => (
    result.pick.videoId === held.videoId && result.pick.channelId === held.channelId
  ));
  if (!stillShown) selected.value = null;
});

function isSelected(pick: GuessPick): boolean {
  return selected.value !== null
    && selected.value.videoId === pick.videoId
    && selected.value.channelId === pick.channelId;
}

function lockIn(): void {
  if (props.disabled || props.pending || selected.value === null) return;
  emit('guess', selected.value);
}
</script>

<template>
  <AppStack gap="md">
    <FormField
      id="video-search"
      :label="isChannelMode ? t('game.search.channelLabel') : t('game.search.videoLabel')"
    >
      <AppInput
        id="video-search"
        v-model="query"
        :placeholder="placeholder"
        :disabled="disabled"
        autocomplete="off"
      />
    </FormField>

    <AppStack as="ul" gap="xs">
      <AppStack v-for="result in results" :key="result.key" as="li">
        <AppButton
          :variant="isSelected(result.pick) ? 'primary' : 'ghost'"
          :aria-pressed="isSelected(result.pick)"
          :disabled="disabled"
          data-search-result
          @click="selected = result.pick"
        >
          <AppStack as="span" align="start">
            <AppText
              as="span"
              size="sm"
              weight="medium"
              :color="isSelected(result.pick) ? 'white' : 'default'"
            >
              {{ result.primary }}
            </AppText>
            <AppText
              v-if="result.secondary !== null"
              as="span"
              size="xs"
              :color="isSelected(result.pick) ? 'white' : 'muted'"
            >
              {{ result.secondary }}
            </AppText>
          </AppStack>
        </AppButton>
      </AppStack>
    </AppStack>
    <AppText v-if="nothingFound" size="sm" color="muted">
      {{ t('game.search.noResults') }}
    </AppText>

    <AppAlert v-if="rejection !== null" variant="error" density="compact">
      {{ t(REJECTION_KEYS[rejection]) }}
    </AppAlert>

    <AppButton
      size="lg"
      :disabled="disabled || selected === null"
      :loading="pending"
      data-lock-in
      @click="lockIn"
    >
      {{ t('game.search.lockIn') }}
    </AppButton>
  </AppStack>
</template>
