<script setup lang="ts">
import type { PickShareRow } from '~/types';

/**
 * A streamer room's picks as a summary: the most-picked videos (or channels) and each one's
 * share of the viewers who locked in, instead of one line per viewer.
 *
 * Shown during a round only to a viewer who has locked in, in live visibility (RFC-0001
 * §5.7), and at the reveal. The room enforces who receives it; this panel shows what it is
 * handed and decides nothing.
 */
interface Props {
  /** The picks, most picked first, already named. */
  rows: readonly PickShareRow[];
  /** How many viewers locked in, which the shares are of. */
  lockedInCount: number;
}

defineProps<Props>();

const { t } = useI18n();
</script>

<template>
  <AppStack gap="sm">
    <AppHeading as="h3" size="sm">{{ t('game.picks.title', { count: lockedInCount }) }}</AppHeading>
    <AppText v-if="rows.length === 0" size="sm" color="muted">{{ t('game.picks.empty') }}</AppText>
    <AppStack v-else as="ul" gap="sm">
      <AppStack
        v-for="row in rows"
        :key="row.key"
        as="li"
        gap="xs"
        data-pick-share
      >
        <AppStack direction="row" gap="sm" align="center" justify="between">
          <AppText as="span" size="sm" color="default" weight="medium">
            {{ row.label ?? t('game.picks.unknownPick') }}
          </AppText>
          <AppText as="span" size="sm" color="muted">
            {{ t('game.picks.share', { percentage: row.percentage, count: row.count }) }}
          </AppText>
        </AppStack>
        <AppProgressBar :percentage="row.percentage" size="sm" />
      </AppStack>
    </AppStack>
  </AppStack>
</template>
