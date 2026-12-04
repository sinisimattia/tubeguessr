import { Client, MatchMakeError, ServerError } from 'colyseus.js';
import type { GameSettings } from '@tubeguessr/core/games/types';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { toGameRefusalReason } from '~/utils/gameRefusalReason';
import type { GameRoom } from '~/types';
import { GameRefusalReason } from '~/types';
import { GameServerRefusal } from './GameServerRefusal';

/**
 * The game server's transport: the one place a room's name is spelled and the one place
 * `colyseus.js` is touched.
 *
 * **Deliberately not re-exported from `./index.ts`.** The barrel is imported by every
 * composable in the application, and this module drags the Colyseus client (and its
 * module-level side effects) in with it; the two composables that need a game server import
 * it by path, so no other page's bundle carries it.
 *
 * The game server's endpoint is not known here: the composable reads it from runtime config
 * and passes it in, the way the HTTP fetchers are handed their `ApiClient`.
 */

/** The name the game server defines its room under. */
const GAME_ROOM_NAME = 'game';

/**
 * Turns whatever a Colyseus call rejected with into the one failure this module throws.
 *
 * A matchmaking refusal arrives as a `MatchMakeError`, one raised while the new room admits
 * its creator as a `ServerError`; both carry the numeric code and the class name. Anything
 * else (a socket that never opened, an aborted request) means the server was not reached.
 */
function refusalOf(error: unknown): GameServerRefusal {
  if (error instanceof MatchMakeError || error instanceof ServerError) {
    return new GameServerRefusal(toGameRefusalReason(error.code, error.message));
  }
  return new GameServerRefusal(GameRefusalReason.Unavailable);
}

/**
 * Creates a room on the game server from a playlist import, and joins it as its host.
 *
 * @param serverUrl - the game server's WebSocket origin (`runtimeConfig.public.gameServerUrl`)
 * @param importId - the playlist import the game is played on
 * @param settings - what the host chose; the room validates them again
 * @param nickname - the host's nickname as typed; the room normalizes it
 * @returns the live connection, already joined
 * @throws {GameServerRefusal} when the server refuses or cannot be reached
 */
export async function createGame(
  serverUrl: string,
  importId: PlaylistImportId,
  settings: GameSettings,
  nickname: string,
): Promise<GameRoom> {
  try {
    return await new Client(serverUrl).create(GAME_ROOM_NAME, { importId, settings, nickname });
  } catch (error) {
    throw refusalOf(error);
  }
}

/**
 * Joins an existing room by its id.
 *
 * @param serverUrl - the game server's WebSocket origin (`runtimeConfig.public.gameServerUrl`)
 * @param roomId - the room's id, as the host's invitation link carries it
 * @param nickname - the player's nickname as typed; the room normalizes it
 * @returns the live connection, already joined
 * @throws {GameServerRefusal} when the server refuses or cannot be reached
 */
export async function joinGame(
  serverUrl: string,
  roomId: string,
  nickname: string,
): Promise<GameRoom> {
  try {
    return await new Client(serverUrl).joinById(roomId, { nickname });
  } catch (error) {
    throw refusalOf(error);
  }
}
