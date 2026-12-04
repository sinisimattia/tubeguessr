<script setup lang="ts">
/**
 * A round's picture: the video's official thumbnail, drawn on a canvas, credited to YouTube,
 * with the round number and the time left.
 *
 * ADR-0014 and RFC-0001 §5.6: the thumbnail is loaded from YouTube's servers and never
 * re-hosted, and it is drawn rather than shown as an `<img>` so its address, which holds the
 * video's id, appears nowhere in the page. The "Thumbnail from YouTube" credit is always on
 * screen with it.
 *
 * `loaded` carries the round it was drawn for, so the page acknowledges the right one even if
 * the next round has started by the time a slow picture arrives.
 */
interface Props {
  /** The round, counting from 1. */
  roundIndex: number;
  /** Rounds in the game. */
  roundCount: number;
  /** The thumbnail's address on YouTube's servers. */
  thumbnailUrl: string;
  /** Whole seconds left, or `null` while the timer waits for every player's thumbnail. */
  secondsLeft: number | null;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  /** This round's thumbnail is drawn. */
  loaded: [roundIndex: number];
}>();

const { t } = useI18n();

/** Whether the picture could not be fetched or drawn. */
const failed = ref(false);

watch(() => props.thumbnailUrl, () => {
  failed.value = false;
});
</script>

<template>
  <AppStack gap="sm">
    <AppStack direction="row" justify="between" align="center">
      <AppText size="sm" color="muted" weight="medium">
        {{ t('game.round.progress', { roundIndex, roundCount }) }}
      </AppText>
      <AppBadge v-if="secondsLeft !== null" color="primary">
        {{ t('game.round.secondsLeft', { seconds: secondsLeft }) }}
      </AppBadge>
      <AppText v-else size="sm" color="muted">{{ t('game.round.waitingForPlayers') }}</AppText>
    </AppStack>
    <AppCanvasImage
      :key="roundIndex"
      :src="thumbnailUrl"
      :label="t('game.round.thumbnailLabel')"
      @loaded="emit('loaded', roundIndex)"
      @failed="failed = true"
    />
    <AppAlert v-if="failed" variant="warning" density="compact">
      {{ t('game.round.thumbnailFailed') }}
    </AppAlert>
    <AppYouTubeCredit :label="t('game.round.thumbnailCredit')" />
  </AppStack>
</template>
