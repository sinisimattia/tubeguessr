<script setup lang="ts">
import type { RoomPlayerRow } from '~/types';

/**
 * Who has locked in this round, and, where the room has shown it, what they picked.
 *
 * Before locking in, a player sees only **who** has (RFC-0001 §5.5); picks arrive only in
 * live visibility and only once the viewer has locked in too, and the room enforces that by
 * not sending them. This list shows whatever `pickLabel` it is handed and decides nothing.
 */
interface Props {
  /** The players, in join order. */
  players: readonly RoomPlayerRow[];
}

defineProps<Props>();

const { t } = useI18n();
</script>

<template>
  <AppStack as="ul" gap="xs">
    <AppStack
      v-for="player in players"
      :key="player.sessionId"
      as="li"
      direction="row"
      gap="sm"
      align="center"
      justify="between"
      data-player-row
    >
      <AppStack direction="row" gap="sm" align="center">
        <AppText as="span" size="sm" color="default" weight="medium">{{ player.nickname }}</AppText>
        <AppBadge v-if="player.isSelf" size="sm">{{ t('game.lobby.you') }}</AppBadge>
        <AppText v-if="player.pickLabel !== null" as="span" size="sm" color="muted">
          {{ player.pickLabel }}
        </AppText>
      </AppStack>
      <AppBadge v-if="player.hasLockedIn" color="success" size="sm">
        {{ t('game.lockIn.locked') }}
      </AppBadge>
      <AppBadge v-else size="sm">{{ t('game.lockIn.guessing') }}</AppBadge>
    </AppStack>
  </AppStack>
</template>
