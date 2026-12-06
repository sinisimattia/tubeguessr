<script setup lang="ts">
import { RoomPhase } from '@tubeguessr/core/games/enums';
import { buildPickShareRows } from '~/utils/buildPickShareRows';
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
 * **A streamer room has two screens per phase.** The host watches and runs the game: no
 * guess input ever, a count of lock-ins rather than anyone's picks (the host's screen is on
 * stream), skip and next, and the viewer list with its kick buttons. A viewer plays as in a
 * normal room but sees counts, a pick summary once locked in, and the top list with their
 * own place. A normal room renders exactly as it did before streamer rooms existed.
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
  isStreamerRoom,
  viewerCount,
  lockedInCount,
  pickSummary,
  viewerReveal,
  viewerStandings,
  endedReason,
  startGame,
  acknowledgeThumbnail,
  lockIn,
  nextRound,
  playAgain,
  skipRound,
  kickPlayer,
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

/** Whether this tab is the streamer: hosting a streamer room, watching rather than playing. */
const isStreamer = computed(() => isStreamerRoom.value && isHost.value);

/** Streamer rooms: everyone the host may remove, which is everyone but the host. */
const viewerRows = computed(() => playerRows.value.filter((row) => !row.isHost));

/** Streamer rooms: the rows the lobby lists, the viewer's own; the host has the viewer list. */
const streamerLobbyRows = computed(() => (isStreamer.value ? [] : playerRows.value));

const pickShareRows = computed(() => (
  pickSummary.value === null ? [] : buildPickShareRows(pickSummary.value, videos.value)
));

const revealPickShareRows = computed(() => (
  viewerReveal.value === null ? [] : buildPickShareRows(viewerReveal.value.picks, videos.value)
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

          <AppStack v-else-if="endedReason !== null" gap="md">
            <AppAlert variant="warning">{{ t(`game.ended.${endedReason}`) }}</AppAlert>
            <AppLink to="/">{{ t('game.room.backHome') }}</AppLink>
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

            <AppStack v-if="phase === RoomPhase.Lobby && isStreamerRoom" gap="xl">
              <RoomLobby
                :players="streamerLobbyRows"
                :is-host="isHost"
                :invite-link="inviteLink"
                :viewer-count="viewerCount"
                @start="startGame"
              />
              <ViewerList v-if="isStreamer" :viewers="viewerRows" @kick="kickPlayer" />
            </AppStack>

            <RoomLobby
              v-else-if="phase === RoomPhase.Lobby"
              :players="playerRows"
              :is-host="isHost"
              :invite-link="inviteLink"
              @start="startGame"
            />

            <AppStack
              v-else-if="phase === RoomPhase.Round && round !== null && isStreamerRoom"
              gap="lg"
            >
              <RoundThumbnail
                :round-index="round.roundIndex"
                :round-count="roundCount"
                :thumbnail-url="round.thumbnailUrl"
                :seconds-left="secondsLeft"
                @loaded="acknowledgeThumbnail"
              />
              <StreamerRoundStatus
                :locked-in-count="lockedInCount"
                :viewer-count="viewerCount"
                :can-skip="isStreamer"
                @skip="skipRound"
              />
              <ViewerList v-if="isStreamer" :viewers="viewerRows" @kick="kickPlayer" />
              <template v-else>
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
                <PickSummary
                  v-if="pickSummary !== null"
                  :rows="pickShareRows"
                  :locked-in-count="pickSummary.lockedInCount"
                />
              </template>
            </AppStack>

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
              v-else-if="phase === RoomPhase.Reveal && viewerReveal !== null"
              :answer="viewerReveal.answer"
              :rows="[]"
              :is-host="isHost"
              :is-last-round="isLastRound"
              :skipped="viewerReveal.skipped"
              @next="nextRound"
            >
              <template #results>
                <AppStack gap="lg">
                  <AppText
                    v-if="viewerReveal.own !== null && !viewerReveal.skipped"
                    size="base"
                    color="default"
                    weight="medium"
                  >
                    {{ t('game.reveal.yourPoints', { points: viewerReveal.own.score.total }) }}
                  </AppText>
                  <PickSummary
                    v-if="!viewerReveal.skipped"
                    :rows="revealPickShareRows"
                    :locked-in-count="viewerReveal.picks.lockedInCount"
                  />
                  <ViewerLeaderboard
                    :leaderboard="viewerReveal.leaderboard"
                    :session-id="sessionId"
                  />
                </AppStack>
              </template>
            </RoundReveal>

            <RoundReveal
              v-else-if="phase === RoomPhase.Reveal && reveal !== null"
              :answer="reveal.answer"
              :rows="revealRows"
              :is-host="isHost"
              :is-last-round="isLastRound"
              @next="nextRound"
            />

            <AppStack v-else-if="phase === RoomPhase.Finished && viewerStandings !== null" gap="lg">
              <ViewerLeaderboard
                :leaderboard="viewerStandings"
                :session-id="sessionId"
                :heading="t('game.standings.title')"
              />
              <GameOverActions :is-host="isHost" @play-again="playAgain" />
            </AppStack>

            <FinalStandings
              v-else-if="phase === RoomPhase.Finished && standings !== null"
              :standings="standings"
              :session-id="sessionId"
              :is-host="isHost"
              @play-again="playAgain"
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
