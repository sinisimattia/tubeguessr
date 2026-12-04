<script setup lang="ts">
import type { GameSubmission } from '~/types';

/**
 * Where a host starts a game: paste a playlist, choose the settings, press create.
 *
 * Three steps on one page, and the page is only their conductor. The playlist form and the
 * settings form each show state and emit intent; this page runs the import, hands the
 * settings form what the import holds, makes the room, and navigates once it exists.
 *
 * **The settings form is keyed by the import.** A second playlist replaces the first, and
 * the form must start over from the defaults against the new counts rather than carry over
 * a round count chosen for the old one.
 *
 * There is no account: a host is whoever pastes the link, and a room is found by its id.
 * `/play/<id>` is the room page; the game store already holds the open connection by then.
 */
const { t } = useI18n();
const { playlistImport, summary, loading, failure, importPlaylist } = usePlaylistImport();
const { pending, refusal, create } = useGame();
// The settings form is not rendered while an import is loading: it was built from the
// playlist being replaced, and Create must not fire against it.

useHead({ title: t('game.new.title') });

async function createGame({ settings, nickname }: GameSubmission): Promise<void> {
  if (playlistImport.value === null) return;
  const roomId = await create(playlistImport.value.id, settings, nickname);
  if (roomId !== null) await navigateTo(`/play/${roomId}`);
}
</script>

<template>
  <AppContainer as="main" size="md">
    <AppSection size="xl">
      <AppStack gap="xl">
        <AppStack gap="sm">
          <AppHeading as="h1" size="xl">{{ t('game.new.title') }}</AppHeading>
          <AppText size="base" color="muted">{{ t('game.new.subtitle') }}</AppText>
        </AppStack>

        <AppStack gap="md">
          <AppHeading as="h2" size="md">{{ t('game.new.playlistHeading') }}</AppHeading>
          <PlaylistLinkForm
            :pending="loading"
            :summary="summary"
            :failure="failure"
            @submit="importPlaylist"
          />
        </AppStack>

        <AppStack v-if="!loading && playlistImport !== null && summary !== null" gap="md">
          <AppHeading as="h2" size="md">{{ t('game.new.settingsHeading') }}</AppHeading>
          <GameSettingsForm
            :key="playlistImport.id"
            :summary="summary"
            :pending="pending"
            :refusal="refusal"
            @submit="createGame"
          />
        </AppStack>
      </AppStack>
    </AppSection>
  </AppContainer>
</template>
