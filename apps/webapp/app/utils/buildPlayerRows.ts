import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { GuessPick, RoomPlayer, RoomPlayerRow } from '~/types';
import { labelPick } from './labelPick';

/** What a list of players on the room page is built from. */
interface PlayerRowsSource {
  /** The players, in the order to list them. */
  players: readonly RoomPlayer[];
  /** The host's session. */
  hostSessionId: string;
  /** The viewer's session, or `null`. */
  sessionId: string | null;
  /** The picks `guess:locked` showed this client, by session. */
  lockedPicks: Readonly<Record<string, GuessPick | null>>;
  /** The playlist's videos, to name the picks. */
  videos: readonly PlaylistVideo[];
}

/**
 * The rows the lobby and the lock-in list show: who hosts, who is looking, who has locked
 * in, and what they picked when this client may see it.
 *
 * @param source - the room's players and what is known of their picks
 * @returns one row per player, in the order given
 */
export function buildPlayerRows(source: PlayerRowsSource): RoomPlayerRow[] {
  return source.players.map((player) => ({
    sessionId: player.sessionId,
    nickname: player.nickname,
    isHost: player.sessionId === source.hostSessionId,
    isSelf: player.sessionId === source.sessionId,
    hasLockedIn: player.hasLockedIn,
    pickLabel: labelPick(source.videos, source.lockedPicks[player.sessionId] ?? null),
  }));
}
