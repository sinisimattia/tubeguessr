import type { Ref } from 'vue';
import type { GameSettings } from '@tubeguessr/core/games/types';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { GameServerRefusal } from '~/fetchers/GameServerRefusal';
import { createGame, joinGame } from '~/fetchers/game.fetchers';
import { useGameStore } from '~/stores/game';
import type { GameRoom } from '~/types';
import { GameRefusalReason } from '~/types';

/** Creating and joining a game, as a page reaches it. */
export interface UseGame {
  /** Whether a request to the game server is in flight. */
  readonly pending: Ref<boolean>;
  /** Why the last attempt was refused, or `null` when it was not or none was made. */
  readonly refusal: Ref<GameRefusalReason | null>;
  /**
   * Creates a room from an import and joins it as the host.
   *
   * @param importId - the playlist import the game is played on
   * @param settings - what the host chose
   * @param nickname - the host's nickname as typed
   * @returns the new room's id, or `null` when it was refused (see {@link refusal})
   */
  readonly create: (
    importId: PlaylistImportId,
    settings: GameSettings,
    nickname: string,
  ) => Promise<string | null>;
  /**
   * Joins an existing room.
   *
   * @param roomId - the room's id
   * @param nickname - the player's nickname as typed
   * @returns the room's id, or `null` when it was refused (see {@link refusal})
   */
  readonly join: (roomId: string, nickname: string) => Promise<string | null>;
}

/**
 * Getting into a room on the game server.
 *
 * There is no service between this and the fetchers, unlike the HTTP features: core defines
 * no `I*Service` for a room, which is a live connection and not a request/response
 * contract, so there is no contract to implement and nothing for a conformance suite to hold.
 *
 * **A refusal is a value here, not a throw.** `GameServerRefusal` is every way the server says
 * no, and a form wants to show the reason beside the fields, not unwind to an error page.
 * What is *not* a refusal still ends up as one (`Unexpected`), so a page handles one shape.
 *
 * The room that comes back is handed to the game store before this resolves, so the page the
 * caller navigates to finds the connection already open.
 *
 * @returns the state and the two verbs
 */
export function useGame(): UseGame {
  const store = useGameStore();
  const pending = ref(false);
  const refusal = ref<GameRefusalReason | null>(null);

  /** Runs one attempt: pending around it, a refusal captured, the room stored. */
  async function attempt(open: () => Promise<GameRoom>, nickname: string): Promise<string | null> {
    // A second attempt while one is open would open a second room, and adopting it would
    // abandon the first without anyone having left it. The page also disables its form
    // while pending; this is the guard for a caller that does not.
    if (pending.value) return null;
    pending.value = true;
    refusal.value = null;
    try {
      const room = await open();
      store.adoptRoom(room, nickname);
      return room.roomId;
    } catch (error) {
      refusal.value = error instanceof GameServerRefusal
        ? error.reason
        : GameRefusalReason.Unexpected;
      return null;
    } finally {
      pending.value = false;
    }
  }

  const serverUrl = (): string => useRuntimeConfig().public.gameServerUrl;

  return {
    pending,
    refusal,
    create: (importId, settings, nickname) => (
      attempt(() => createGame(serverUrl(), importId, settings, nickname), nickname)
    ),
    join: (roomId, nickname) => attempt(() => joinGame(serverUrl(), roomId, nickname), nickname),
  };
}
