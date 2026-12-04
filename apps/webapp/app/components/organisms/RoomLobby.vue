<script setup lang="ts">
import type { RoomPlayerRow } from '~/types';

/**
 * A room before its first round: who is here, the link to bring others, and, for the host
 * alone, the button that starts the game.
 *
 * In a streamer room (`viewerCount` given) the heading counts viewers instead, `players` is
 * whatever rows the page chose to list (a viewer's own; none for the host, whose viewer list
 * is its own organism), and start waits for a first viewer, as the room does.
 *
 * Presentational: it is handed the players and emits `start`. Whether this client may start
 * is the room's to decide (it ignores `start` from anyone but the host); `isHost` only
 * decides whether the button is offered. Copying the link is the one thing done here, since
 * it touches nothing but the clipboard.
 */
interface Props {
  /** The players, in join order. */
  players: readonly RoomPlayerRow[];
  /** Whether the viewer hosts the room. */
  isHost: boolean;
  /** The address that brings someone into this room. */
  inviteLink: string;
  /** Streamer rooms: how many viewers are connected; `null` in a normal room. */
  viewerCount?: number | null;
}

const props = withDefaults(defineProps<Props>(), {
  viewerCount: null,
});

const emit = defineEmits<{
  /** The host asked to begin the first round. */
  start: [];
}>();

const { t } = useI18n();

/** Whether this is a streamer room waiting for its first viewer, which the room cannot start. */
const waitingForViewers = computed(() => props.viewerCount === 0);

/** Whether the link was just copied; shown until the next attempt. */
const copied = ref(false);

async function copyLink(): Promise<void> {
  copied.value = false;
  try {
    await navigator.clipboard.writeText(props.inviteLink);
    copied.value = true;
  } catch {
    // No clipboard (an insecure origin, a refused permission): the link stays on screen to
    // copy by hand, so there is nothing else to do.
  }
}
</script>

<template>
  <AppStack gap="lg">
    <AppStack gap="sm">
      <AppHeading as="h2" size="md">{{ t('game.lobby.title') }}</AppHeading>
      <AppText size="sm" color="muted">{{ t('game.lobby.inviteHint') }}</AppText>
      <AppStack direction="row" gap="sm" align="center" wrap>
        <AppText as="span" size="sm" color="default" weight="medium">{{ inviteLink }}</AppText>
        <AppButton variant="secondary" size="sm" data-copy-link @click="copyLink">
          {{ copied ? t('game.lobby.copied') : t('game.lobby.copyLink') }}
        </AppButton>
      </AppStack>
    </AppStack>

    <AppStack gap="sm">
      <AppHeading as="h3" size="sm">
        {{
          viewerCount === null
            ? t('game.lobby.players', { count: players.length })
            : t('game.lobby.viewers', { count: viewerCount })
        }}
      </AppHeading>
      <AppStack as="ul" gap="xs">
        <AppStack
          v-for="player in players"
          :key="player.sessionId"
          as="li"
          direction="row"
          gap="sm"
          align="center"
        >
          <AppText as="span" size="base" color="default">{{ player.nickname }}</AppText>
          <AppBadge v-if="player.isHost" color="primary" size="sm">
            {{ t('game.lobby.host') }}
          </AppBadge>
          <AppBadge v-if="player.isSelf" size="sm">{{ t('game.lobby.you') }}</AppBadge>
        </AppStack>
      </AppStack>
    </AppStack>

    <AppStack v-if="isHost" gap="sm">
      <AppButton size="lg" :disabled="waitingForViewers" data-start-game @click="emit('start')">
        {{ t('game.lobby.start') }}
      </AppButton>
      <AppText v-if="waitingForViewers" size="sm" color="muted">
        {{ t('game.lobby.needsViewers') }}
      </AppText>
    </AppStack>
    <AppText v-else size="sm" color="muted">{{ t('game.lobby.waitingForHost') }}</AppText>
  </AppStack>
</template>
