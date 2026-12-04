<script setup lang="ts">
import { RoomPhase } from '@tubeguessr/core/games/enums';
import { buildPlayerRows } from '~/utils/buildPlayerRows';
import { buildRevealRows } from '~/utils/buildRevealRows';

/**
 * A room: the lobby, each round, each reveal and the final standings, on one page.
 *
 * **What shows follows the room's messages.** `useGame` exposes what the game store applied
 * from them, and the page picks the organism for the phase. The organisms show state and
 * emit intent; the page hands the intent back to `useGame`.
 *
 * **The live part renders on the client only.** The connection is a browser's; on the
 * server the page renders its heading and a placeholder, and nothing of the room enters the
 * SSR payload.
 *
 * **One connection per tab.** A host arrives from `/play/new` with the room already open in
 * the store and uses it; a tab that was in the room before a reload comes back in as the
 * same player; anyone else arriving by link is asked for a nickname and joins. Navigating
 * elsewhere leaves the room on purpose, which the server acts on at once. A closed or
 * reloaded tab drops the connection instead: the server keeps that player's seat, score and
 * host role for its short reconnection window, and a reload comes back into it.
 *
 * **Search runs over the import's own videos**, read from the backend by the id the room's
 * state carries: the room never sends titles or channels before a reveal.
 */
const { t } = useI18n();
const route = useRoute();
const {
  pending,
  refusal,
  join: joinRoom,
  resume,
  isInRoom,
  sessionId,
  phase,
  hostSessionId,
  isHost,
  settings,
  importId,
  players,
  round,
  roundEndsAt,
  lockedPicks,
  hasLockedIn,
  awaitingLockIn,
  guessRejection,
  reveal,
  standings,
  connectionLost,
  reconnecting,
  startGame,
  acknowledgeThumbnail,
  lockIn,
  nextRound,
  leaveRoom,
} = useGame();
const { playlistImport, failure: importFailure, loadImport } = usePlaylistImport();
const { secondsLeft } = useCountdown(roundEndsAt);

useHead({ title: t('game.room.title') });

const roomId = computed(() => String(route.params.roomId ?? ''));
const isJoined = computed(() => isInRoom(roomId.value));
const requestUrl = useRequestURL();
const inviteLink = computed(() => `${requestUrl.origin}/play/${roomId.value}`);

const nicknameInput = ref('');

/** Whether the page is still finding out if this tab can come back into the room. */
const resuming = ref(true);

onMounted(async () => {
  if (!isJoined.value) await resume(roomId.value);
  resuming.value = false;
});

async function join(): Promise<void> {
  const nickname = nicknameInput.value.trim();
  if (nickname === '') return;
  await joinRoom(roomId.value, nickname);
}

const videos = computed(() => playlistImport.value?.videos ?? []);

watch(importId, (id) => {
  if (id !== null) void loadImport(id);
}, { immediate: true });

const playerRows = computed(() => buildPlayerRows({
  players: players.value,
  hostSessionId: hostSessionId.value,
  sessionId: sessionId.value,
  lockedPicks: lockedPicks.value,
  videos: videos.value,
}));

const revealRows = computed(() => (
  reveal.value === null
    ? []
    : buildRevealRows({
        reveal: reveal.value,
        players: players.value,
        sessionId: sessionId.value,
        videos: videos.value,
      })
));

const roundCount = computed(() => settings.value?.roundCount ?? 0);
const isLastRound = computed(() => (round.value?.roundIndex ?? 0) >= roundCount.value);

/**
 * Guessing is open from the round's timer until this player locks in.
 *
 * Not closed by the countdown reaching 0: that is this device's clock, which may run ahead
 * of the server's, and the server refuses a late guess by its own clock anyway.
 */
const guessingClosed = computed(() => roundEndsAt.value === 0 || hasLockedIn.value);

onBeforeUnmount(() => {
  void leaveRoom();
});
</script>

<template>
  <AppContainer as="main" size="md">
    <AppSection size="xl">
      <AppStack gap="xl">
        <AppHeading as="h1" size="xl">{{ t('game.room.title') }}</AppHeading>

        <ClientOnly>
          <template #fallback>
            <AppSpinner />
          </template>

          <AppSpinner v-if="resuming && !isJoined" />

          <AppStack v-else-if="!isJoined" as="form" gap="md" @submit.prevent="join">
            <AppText size="base" color="muted">{{ t('game.room.joinPrompt') }}</AppText>
            <AppAlert v-if="refusal !== null" variant="error">
              {{ t(`game.errors.${refusal}`) }}
            </AppAlert>
            <FormField id="room-nickname" :label="t('game.settings.nickname')">
              <AppInput
                id="room-nickname"
                v-model="nicknameInput"
                :disabled="pending"
                autocomplete="nickname"
              />
            </FormField>
            <AppButton type="submit" :loading="pending">
              {{ t('game.room.join') }}
            </AppButton>
          </AppStack>

          <AppStack v-else-if="connectionLost" gap="md">
            <AppAlert variant="error">{{ t('game.room.connectionLost') }}</AppAlert>
            <AppLink to="/">{{ t('game.room.backHome') }}</AppLink>
          </AppStack>

          <AppStack v-else gap="xl">
            <AppAlert v-if="reconnecting" variant="info">
              {{ t('game.room.reconnecting') }}
            </AppAlert>
            <AppAlert v-if="importFailure !== null" variant="warning">
              {{ t(`game.playlistErrors.${importFailure}`) }}
            </AppAlert>

            <RoomLobby
              v-if="phase === RoomPhase.Lobby"
              :players="playerRows"
              :is-host="isHost"
              :invite-link="inviteLink"
              @start="startGame"
            />

            <AppStack
              v-else-if="phase === RoomPhase.Round && round !== null"
              gap="lg"
            >
              <RoundThumbnail
                :round-index="round.roundIndex"
                :round-count="roundCount"
                :thumbnail-url="round.thumbnailUrl"
                :seconds-left="secondsLeft"
                @loaded="acknowledgeThumbnail"
              />
              <AppAlert v-if="hasLockedIn" variant="success" density="compact">
                {{ t('game.lockIn.waitingForOthers') }}
              </AppAlert>
              <VideoSearch
                v-else-if="settings !== null"
                :key="round.roundIndex"
                :videos="videos"
                :mode="settings.mode"
                :disabled="guessingClosed"
                :pending="awaitingLockIn"
                :rejection="guessRejection"
                @guess="lockIn"
              />
              <LockInStatusList :players="playerRows" />
            </AppStack>

            <RoundReveal
              v-else-if="phase === RoomPhase.Reveal && reveal !== null"
              :answer="reveal.answer"
              :rows="revealRows"
              :is-host="isHost"
              :is-last-round="isLastRound"
              @next="nextRound"
            />

            <FinalStandings
              v-else-if="phase === RoomPhase.Finished && standings !== null"
              :standings="standings"
              :session-id="sessionId"
            />

            <AppText v-else size="base" color="muted">
              {{ t('game.room.waitingForNextRound') }}
            </AppText>
          </AppStack>
        </ClientOnly>
      </AppStack>
    </AppSection>
  </AppContainer>
</template>
