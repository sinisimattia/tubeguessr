<script setup lang="ts">
import type { Leaderboard } from '~/types';

/**
 * A streamer room's standings as one client sees them: the top rows, and the viewer's own
 * row and place ("#N of M") underneath when they are outside it.
 *
 * The rows and ranks are the room's (score, then join time; tied players share a rank), so
 * this list neither sorts nor ranks. It never holds more than the top rows plus one: a
 * streamer room sends no one the full list.
 */
interface Props {
  /** The top rows, the viewer's own row and how many are ranked. */
  leaderboard: Leaderboard;
  /** The viewer's session, or `null`. */
  sessionId: string | null;
  /** The heading; "Leaderboard" unless given. */
  heading?: string;
}

const props = withDefaults(defineProps<Props>(), {
  heading: undefined,
});

const { t } = useI18n();

const resolvedHeading = computed(() => props.heading ?? t('game.leaderboard.title'));

/** The viewer's own row, when it is not already among the top rows. */
const ownRowBelow = computed(() => {
  const own = props.leaderboard.own;
  if (own === null) return null;
  return props.leaderboard.top.some((row) => row.sessionId === own.sessionId) ? null : own;
});

/** "#N of M" for the viewer's own row. */
const ownRankLabel = computed(() => (
  ownRowBelow.value === null
    ? ''
    : t('game.leaderboard.ownRank', { rank: ownRowBelow.value.rank, total: props.leaderboard.total })
));
</script>

<template>
  <AppStack gap="sm">
    <AppHeading as="h3" size="sm">{{ resolvedHeading }}</AppHeading>
    <AppText v-if="leaderboard.top.length === 0" size="sm" color="muted">
      {{ t('game.leaderboard.empty') }}
    </AppText>
    <AppStack v-else as="ol" gap="xs">
      <AppStack
        v-for="row in leaderboard.top"
        :key="row.sessionId"
        as="li"
        direction="row"
        gap="sm"
        align="center"
        justify="between"
        data-leaderboard-row
      >
        <AppStack direction="row" gap="sm" align="center">
          <AppText as="span" size="sm" color="muted">
            {{ t('game.standings.rank', { rank: row.rank }) }}
          </AppText>
          <AppText as="span" size="base" color="default" weight="medium">
            {{ row.nickname }}
          </AppText>
          <AppBadge v-if="row.sessionId === sessionId" size="sm">
            {{ t('game.lobby.you') }}
          </AppBadge>
        </AppStack>
        <AppText as="span" size="base" color="default" weight="semibold">
          {{ t('game.standings.points', { points: row.score }) }}
        </AppText>
      </AppStack>
    </AppStack>

    <template v-if="ownRowBelow !== null">
      <AppDivider />
      <AppStack
        direction="row"
        gap="sm"
        align="center"
        justify="between"
        data-own-row
      >
        <AppStack direction="row" gap="sm" align="center">
          <AppText as="span" size="sm" color="muted">
            {{ ownRankLabel }}
          </AppText>
          <AppText as="span" size="base" color="default" weight="medium">
            {{ ownRowBelow.nickname }}
          </AppText>
          <AppBadge size="sm">{{ t('game.lobby.you') }}</AppBadge>
        </AppStack>
        <AppText as="span" size="base" color="default" weight="semibold">
          {{ t('game.standings.points', { points: ownRowBelow.score }) }}
        </AppText>
      </AppStack>
    </template>
  </AppStack>
</template>
