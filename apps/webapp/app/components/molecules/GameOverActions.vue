<script setup lang="ts">
/**
 * What a player can do once a game is over.
 *
 * The host can play again in the same room: same playlist, settings and players, scores
 * back to zero. Everyone else is told the host can, and anyone can leave for a new game of
 * their own.
 */
interface Props {
  /** Whether the viewer is the room's host, the only one who can play again. */
  isHost: boolean;
}

defineProps<Props>();

const emit = defineEmits<{
  /** The host asked to play again in this room. */
  playAgain: [];
}>();

const { t } = useI18n();
</script>

<template>
  <AppStack gap="sm">
    <template v-if="isHost">
      <AppButton variant="primary" data-play-again @click="emit('playAgain')">
        {{ t('game.standings.playAgain') }}
      </AppButton>
      <AppText size="sm" color="muted">{{ t('game.standings.playAgainHint') }}</AppText>
    </template>
    <AppText v-else size="sm" color="muted">{{ t('game.standings.waitingForHost') }}</AppText>
    <AppLink to="/play/new" :variant="isHost ? 'button-outline' : 'button'">
      {{ t('game.standings.newGame') }}
    </AppLink>
  </AppStack>
</template>
