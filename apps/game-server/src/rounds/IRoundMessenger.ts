import type { GameServerMessage } from '@tubeguessr/core/games/enums';

/** How a round reaches the players: the room's own broadcast and per-client send. */
export interface IRoundMessenger {
  /**
   * Sends a message to every player in the room.
   *
   * @param type - the message type
   * @param payload - what it carries
   */
  broadcast(type: GameServerMessage, payload: object): void;

  /**
   * Sends a message to one player; does nothing if they are no longer connected.
   *
   * @param sessionId - the player's session
   * @param type - the message type
   * @param payload - what it carries
   */
  send(sessionId: string, type: GameServerMessage, payload: object): void;
}
