<script setup lang="ts">
import type { Standing } from '~/types';

/**
 * The game's result: every player ranked by total points, the viewer marked, and a way to
 * start another game.
 *
 * The order is the room's (score, then whoever joined first); this list does not re-sort.
 */
interface Props {
  /** The standings, best first. */
  standings: readonly Standing[];
  /** The viewer's session, or `null`. */
  sessionId: string | null;
}

defineProps<Props>();

const { t } = useI18n();
</script>

<template>
  <AppStack gap="lg">
    <AppHeading as="h2" size="lg">{{ t('game.standings.title') }}</AppHeading>
    <AppStack as="ol" gap="xs">
      <AppStack
        v-for="(standing, position) in standings"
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
            {{ t('game.standings.rank', { rank: position + 1 }) }}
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
    <AppLink to="/play/new" variant="button">{{ t('game.standings.playAgain') }}</AppLink>
  </AppStack>
</template>
