import type { RoundServerMessage } from './RoundServerMessage';

/** How a round reaches the players: the room's own broadcast and per-client send. */
export interface IRoundMessenger {
  /**
   * Sends a message to every player in the room.
   *
   * @param type - the message type
   * @param payload - what it carries
   */
  broadcast(type: RoundServerMessage, payload: object): void;

  /**
   * Sends a message to one player; does nothing if they are no longer connected.
   *
   * @param sessionId - the player's session
   * @param type - the message type
   * @param payload - what it carries
   */
  send(sessionId: string, type: RoundServerMessage, payload: object): void;
}
