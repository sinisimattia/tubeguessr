<script setup lang="ts">
import type { PlaylistImportFailure, PlaylistSummary } from '~/types';

/**
 * Pasting a YouTube playlist link to import.
 *
 * It shows state and emits intent: the link goes up as `submit`, and what came of the
 * import comes back down as `summary` (the counts, when it worked) or `failure` (the reason,
 * when it did not). Doing the import is the page's, through `usePlaylistImport`.
 *
 * The link is trimmed and an empty one is not sent. Whether it names a playlist is not
 * judged here: that is core's `parsePlaylistLink`, which the backend applies, and a second
 * copy of its rules in a form would be one more place for them to drift.
 */
interface Props {
  /** Whether an import is in flight. */
  pending?: boolean;
  /** What the imported playlist holds, or `null` when none is imported. */
  summary?: PlaylistSummary | null;
  /** Why the last import failed, or `null`. */
  failure?: PlaylistImportFailure | null;
}

withDefaults(defineProps<Props>(), {
  pending: false,
  summary: null,
  failure: null,
});

const emit = defineEmits<{
  /** The host asked to import this link. */
  submit: [playlistLink: string];
}>();

const { t } = useI18n();

const linkInput = ref('');

function submit(): void {
  const link = linkInput.value.trim();
  if (link === '') return;
  emit('submit', link);
}
</script>

<template>
  <AppStack as="form" gap="md" @submit.prevent="submit">
    <AppAlert v-if="failure !== null" variant="error">
      {{ t(`game.playlistErrors.${failure}`) }}
    </AppAlert>
    <FormField id="playlist-link" :label="t('game.playlist.label')">
      <AppInput
        id="playlist-link"
        v-model="linkInput"
        :placeholder="t('game.playlist.placeholder')"
        :disabled="pending"
        autocomplete="off"
      />
    </FormField>
    <AppButton type="submit" :loading="pending">{{ t('game.playlist.import') }}</AppButton>
    <AppAlert v-if="summary !== null" variant="success">
      {{
        t('game.playlist.summary', {
          videoCount: summary.videoCount,
          channelCount: summary.channelCount,
        })
      }}
    </AppAlert>
  </AppStack>
</template>
