import { computed, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import type { GameRoom } from '~/types';

/**
 * The room this browser tab is connected to.
 *
 * A connection outlives the page that opened it: the host creates a room on `/play/new` and
 * is sent to `/play/<id>`, and the second page must find the socket the first one opened
 * rather than join again and become a second player. That is state two pages have to agree
 * about, which is what a store is for.
 *
 * **The room is held in a `shallowRef`, and the store is never serialized.** A `Room` is a
 * live socket with its own state tree; making it deeply reactive would wrap every field of
 * it in a proxy and would try to put it in the SSR payload, where it cannot go. Nothing here
 * runs on the server: only a browser can open the connection.
 */
export const useGameStore = defineStore('game', () => {
  /** The room joined, or `null`. */
  const room = shallowRef<GameRoom | null>(null);

  /** The nickname the room was joined under, as typed (the room may have adjusted it). */
  const nickname = shallowRef<string | null>(null);

  /** The joined room's id, or `null`. */
  const roomId = computed<string | null>(() => room.value?.roomId ?? null);

  /**
   * Takes over a room that was just joined.
   *
   * A room already held is left first, unless it is the one being handed in: a tab is in
   * one room at a time, and a second connection would count as a second player.
   *
   * @param joined - the room the game server admitted this tab to
   * @param joinedAs - the nickname it was joined under
   */
  function adoptRoom(joined: GameRoom, joinedAs: string): void {
    const previous = room.value;
    if (previous !== null && previous !== joined) {
      // Not awaited: the old connection's goodbye has no bearing on the new one, and
      // a failure to say it is the server's to notice by the socket closing.
      void previous.leave();
    }
    room.value = joined;
    nickname.value = joinedAs;
  }

  /** Leaves the room and forgets it. Does nothing when there is none. */
  async function leave(): Promise<void> {
    const held = room.value;
    room.value = null;
    nickname.value = null;
    if (held !== null) await held.leave();
  }

  return { room, nickname, roomId, adoptRoom, leave };
});
