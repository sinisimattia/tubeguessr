/**
 * What the server learns about a client at matchmaking, before it holds a seat.
 *
 * Colyseus keeps it as the client's `auth` for the life of the seat, reconnections
 * included: the WebSocket join that follows never sees the HTTP request again.
 */
export interface GameRoomAuth {
  /**
   * The client's address key, read as room creation reads it; `null` for a seat reserved
   * in process, with no request behind it.
   */
  addressKey: string | null;
}
