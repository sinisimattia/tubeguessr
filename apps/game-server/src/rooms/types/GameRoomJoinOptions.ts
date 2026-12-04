/** What a client sends to join a room. Nothing is trusted, so the field is `unknown`. */
export interface GameRoomJoinOptions {
  /** The nickname the player asks for. */
  nickname?: unknown;
}
