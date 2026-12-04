/**
 * The WebSocket close codes the game server ends a connection with on purpose.
 *
 * `4000` is the consented leave and has no entry here: it is not a refusal or an ending
 * anyone needs to be told about.
 */
export enum GameCloseCode {
  /** The host removed the viewer; no reconnection window is given. */
  Kicked = 4601,
  /** The streamer-room host is gone, so the room is closed. */
  ClosedByHost = 4602,
}
