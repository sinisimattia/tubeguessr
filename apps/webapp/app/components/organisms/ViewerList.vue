<script setup lang="ts">
import type { RoomPlayerRow } from '~/types';

/**
 * A streamer room's viewers, as the host sees them: filterable by nickname, each with a
 * button that removes them from the room.
 *
 * The room sends the host every viewer (up to 300) and nothing pages them, so the filter is
 * local. Removing someone also bars their address from the room, which may keep out others
 * on the same network, so the host confirms first. The room decides whether the removal
 * happens (it ignores `kick` from anyone but the host, and for the host's own seat); this
 * list only asks.
 */
interface Props {
  /** The viewers, in join order; the host's own seat is not among them. */
  viewers: readonly RoomPlayerRow[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  /** The host confirmed removing this viewer. */
  kick: [sessionId: string];
}>();

const { t } = useI18n();

const filter = ref('');

const shown = computed(() => {
  const needle = filter.value.trim().toLocaleLowerCase();
  if (needle === '') return props.viewers;
  return props.viewers.filter((viewer) => viewer.nickname.toLocaleLowerCase().includes(needle));
});

/** The viewer the host is being asked about, or `null` while no confirmation is open. */
const pending = ref<RoomPlayerRow | null>(null);

const kickMessage = computed(() => (
  pending.value === null ? '' : t('game.viewers.kickMessage', { nickname: pending.value.nickname })
));

function confirmKick(): void {
  if (pending.value !== null) emit('kick', pending.value.sessionId);
  pending.value = null;
}
</script>

<template>
  <AppStack gap="sm">
    <AppHeading as="h3" size="sm">
      {{ t('game.viewers.title', { count: viewers.length }) }}
    </AppHeading>
    <AppText v-if="viewers.length === 0" size="sm" color="muted">
      {{ t('game.viewers.empty') }}
    </AppText>
    <template v-else>
      <FormField id="viewer-filter" :label="t('game.viewers.filter')">
        <AppInput id="viewer-filter" v-model="filter" autocomplete="off" />
      </FormField>
      <AppText v-if="shown.length === 0" size="sm" color="muted">
        {{ t('game.viewers.noMatch') }}
      </AppText>
      <AppStack v-else as="ul" gap="xs">
        <AppStack
          v-for="viewer in shown"
          :key="viewer.sessionId"
          as="li"
          direction="row"
          gap="sm"
          align="center"
          justify="between"
          data-viewer-row
        >
          <AppText as="span" size="sm" color="default" weight="medium">
            {{ viewer.nickname }}
          </AppText>
          <AppButton
            variant="ghost"
            size="sm"
            :aria-label="t('game.viewers.kickLabel', { nickname: viewer.nickname })"
            data-kick
            @click="pending = viewer"
          >
            {{ t('game.viewers.kick') }}
          </AppButton>
        </AppStack>
      </AppStack>
    </template>

    <ConfirmDialog
      :open="pending !== null"
      :title="t('game.viewers.kickTitle')"
      :message="kickMessage"
      :confirm-label="t('game.viewers.kick')"
      @confirm="confirmKick"
      @cancel="pending = null"
    />
  </AppStack>
</template>
