<script setup lang="ts">
import type { PlaylistVideoJSON } from '@tubeguessr/core/playlists/types';
import type { RevealRow } from '~/types';
import { youTubePlayerHost } from '~/utils/youTubePlayerHost';

/**
 * The end of a round: the answer's title and channel, each player's points, and the video in
 * YouTube's official player for anyone who wants to watch.
 *
 * A streamer room shows no per-player rows: the page fills the `results` slot with the top
 * list instead, and a skipped round says so (`skipped`).
 *
 * This is the **only** place the player appears (ADR-0014), and it appears untouched:
 * nothing is laid over it, and a video made for kids loads from the privacy-enhanced host
 * (RFC-0001 §3). Points reward the guess, never the watching.
 *
 * The host gets the button that moves the game on: the next round, or after the last one the
 * results.
 */
interface Props {
  /** The round's video, in full. */
  answer: PlaylistVideoJSON;
  /** Each scored player's line, best first. */
  rows: readonly RevealRow[];
  /** Whether the viewer hosts the room. */
  isHost: boolean;
  /** Whether this was the game's last round. */
  isLastRound: boolean;
  /** Whether the host skipped the round, so nobody scored it. */
  skipped?: boolean;
}

withDefaults(defineProps<Props>(), {
  skipped: false,
});

defineSlots<{
  /** What stands in for the players' rows; the rows when nothing is given. */
  results?: () => unknown;
}>();

const emit = defineEmits<{
  /** The host asked to move on. */
  next: [];
}>();

const { t } = useI18n();
</script>

<template>
  <AppStack gap="lg">
    <AppStack gap="xs">
      <AppText size="sm" color="muted" uppercase>{{ t('game.reveal.answer') }}</AppText>
      <AppHeading as="h2" size="lg">{{ answer.title }}</AppHeading>
      <AppText size="base" color="secondary">{{ answer.channelTitle }}</AppText>
    </AppStack>

    <AppAlert v-if="skipped" variant="info" density="compact">
      {{ t('game.reveal.skipped') }}
    </AppAlert>

    <slot name="results">
      <AppStack as="ul" gap="xs">
        <AppStack
          v-for="row in rows"
          :key="row.sessionId"
          as="li"
          direction="row"
          gap="sm"
          align="center"
          justify="between"
        >
          <AppStack gap="none">
            <AppStack direction="row" gap="sm" align="center">
              <AppText as="span" size="sm" color="default" weight="medium">
                {{ row.nickname }}
              </AppText>
              <AppBadge v-if="row.isSelf" size="sm">{{ t('game.lobby.you') }}</AppBadge>
              <AppBadge v-if="row.score.videoCorrect" color="success" size="sm">
                {{ t('game.reveal.rightVideo') }}
              </AppBadge>
              <AppBadge v-else-if="row.score.channelCorrect" color="success" size="sm">
                {{ t('game.reveal.rightChannel') }}
              </AppBadge>
            </AppStack>
            <AppText as="span" size="xs" color="muted">
              {{ row.pickLabel ?? t('game.reveal.noGuess') }}
            </AppText>
          </AppStack>
          <AppText as="span" size="sm" color="default" weight="semibold">
            {{ t('game.reveal.points', { points: row.score.total }) }}
          </AppText>
        </AppStack>
      </AppStack>
    </slot>

    <AppYouTubePlayer
      :key="answer.videoId"
      :video-id="answer.videoId"
      :host="youTubePlayerHost(answer.madeForKids)"
    />

    <AppButton v-if="isHost" size="lg" data-next-round @click="emit('next')">
      {{ isLastRound ? t('game.reveal.showResults') : t('game.reveal.nextRound') }}
    </AppButton>
    <AppText v-else size="sm" color="muted">{{ t('game.reveal.waitingForHost') }}</AppText>
  </AppStack>
</template>
