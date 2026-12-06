<script setup lang="ts">
import type { RankedStanding } from '~/types';

/**
 * The game's result: every player ranked by total points, the viewer marked, and the ways
 * to play on (see `GameOverActions`).
 *
 * The order and the ranks are the room's (tied scores share a rank, listed by who joined
 * first); this list neither re-sorts nor re-ranks.
 */
interface Props {
  /** The standings, best first. */
  standings: readonly RankedStanding[];
  /** The viewer's session, or `null`. */
  sessionId: string | null;
  /** Whether the viewer is the host, who can play again. */
  isHost?: boolean;
}

withDefaults(defineProps<Props>(), { isHost: false });

const emit = defineEmits<{
  /** The host asked to play again in this room. */
  playAgain: [];
}>();

const { t } = useI18n();
</script>

<template>
  <AppStack gap="lg">
    <AppHeading as="h2" size="lg">{{ t('game.standings.title') }}</AppHeading>
    <AppStack as="ol" gap="xs">
      <AppStack
        v-for="standing in standings"
        :key="standing.sessionId"
        as="li"
        direction="row"
        gap="sm"
        align="center"
        justify="between"
        data-standing-row
      >
        <AppStack direction="row" gap="sm" align="center">
          <AppText as="span" size="sm" color="muted">
            {{ t('game.standings.rank', { rank: standing.rank }) }}
          </AppText>
          <AppText as="span" size="base" color="default" weight="medium">
            {{ standing.nickname }}
          </AppText>
          <AppBadge v-if="standing.sessionId === sessionId" size="sm">
            {{ t('game.lobby.you') }}
          </AppBadge>
        </AppStack>
        <AppText as="span" size="base" color="default" weight="semibold">
          {{ t('game.standings.points', { points: standing.score }) }}
        </AppText>
      </AppStack>
    </AppStack>
    <GameOverActions :is-host="isHost" @play-again="emit('playAgain')" />
  </AppStack>
</template>
