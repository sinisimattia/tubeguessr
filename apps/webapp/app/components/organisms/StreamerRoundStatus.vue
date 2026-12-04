<script setup lang="ts">
/**
 * A streamer room's round at a glance: how many of the viewers have locked in and, for the
 * host, the button that skips the round.
 *
 * A count rather than a list: the host's screen is on stream and shows no picks before the
 * reveal, and a viewer sees only their own row (RFC-0001 §5.7). Whether this client may skip
 * is the room's to decide (it ignores `skip` from anyone but the host); `canSkip` only
 * decides whether the button is offered.
 */
interface Props {
  /** How many viewers have locked in this round. */
  lockedInCount: number;
  /** How many viewers are connected. */
  viewerCount: number;
  /** Whether to offer the skip button (the host's alone). */
  canSkip: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  /** The host asked to end the round without scoring it. */
  skip: [];
}>();

const { t } = useI18n();

const percentage = computed(() => (
  props.viewerCount === 0 ? 0 : Math.round((props.lockedInCount / props.viewerCount) * 100)
));
</script>

<template>
  <AppStack gap="sm">
    <AppStack direction="row" gap="sm" align="center" justify="between" wrap>
      <AppText as="span" size="sm" color="default" weight="medium" data-locked-in-count>
        {{ t('game.streamer.lockedIn', { count: lockedInCount, total: viewerCount }) }}
      </AppText>
      <AppButton
        v-if="canSkip"
        variant="secondary"
        size="sm"
        data-skip-round
        @click="emit('skip')"
      >
        {{ t('game.streamer.skip') }}
      </AppButton>
    </AppStack>
    <AppProgressBar :percentage="percentage" color="success" size="sm" />
  </AppStack>
</template>
