import type { RoomReconnection } from '~/types';

/** Prefix of the session-storage key a room's reconnection is kept under. */
const KEY_PREFIX = 'tubeguessr:room-reconnection:';

/**
 * The storage a reconnection lives in: this tab's session storage, so a reload finds it and
 * another tab, or the same tab after it is closed, does not. Absent outside a browser.
 */
function storage(): Storage | null {
  return typeof sessionStorage === 'undefined' ? null : sessionStorage;
}

/**
 * Keeps what this tab needs to come back into a room as the same player.
 *
 * @param roomId - the room
 * @param reconnection - its token and the nickname it was joined under
 */
export function saveRoomReconnection(roomId: string, reconnection: RoomReconnection): void {
  storage()?.setItem(`${KEY_PREFIX}${roomId}`, JSON.stringify(reconnection));
}

/**
 * Reads what was kept for a room.
 *
 * @param roomId - the room
 * @returns the reconnection, or `null` when none was kept or what was kept is malformed
 */
export function readRoomReconnection(roomId: string): RoomReconnection | null {
  const raw = storage()?.getItem(`${KEY_PREFIX}${roomId}`) ?? null;
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { token, nickname } = parsed as Record<string, unknown>;
    if (typeof token !== 'string' || typeof nickname !== 'string') return null;
    return { token, nickname };
  } catch {
    return null;
  }
}

/**
 * Forgets a room: the player left it, or it can no longer be reconnected to.
 *
 * @param roomId - the room
 */
export function forgetRoomReconnection(roomId: string): void {
  storage()?.removeItem(`${KEY_PREFIX}${roomId}`);
}
