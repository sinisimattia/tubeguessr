import type { GameServerMessage } from '@tubeguessr/core/games/enums';
import type { IRoundMessenger } from '../IRoundMessenger';
import type { RecordedRoundMessage } from './RecordedRoundMessage';

/**
 * A fake {@link IRoundMessenger} that records what it was asked to send.
 *
 * For tests only: it is excluded from the production build.
 */
export class RecordingRoundMessenger implements IRoundMessenger {
  /** Every message, in the order it was sent. */
  public readonly messages: RecordedRoundMessage[] = [];

  /** {@inheritDoc IRoundMessenger.broadcast} */
  public broadcast(type: GameServerMessage, payload: object): void {
    this.messages.push({ recipient: null, type, payload });
  }

  /** {@inheritDoc IRoundMessenger.send} */
  public send(sessionId: string, type: GameServerMessage, payload: object): void {
    this.messages.push({ recipient: sessionId, type, payload });
  }

  /**
   * The payloads a given player received of one type, broadcasts included.
   *
   * @param sessionId - the player
   * @param type - the message type
   * @returns the payloads, in order
   */
  public receivedBy(sessionId: string, type: GameServerMessage): object[] {
    return this.messages
      .filter((message) => message.type === type)
      .filter((message) => message.recipient === null || message.recipient === sessionId)
      .map((message) => message.payload);
  }

  /**
   * The payloads of one type, whoever they went to.
   *
   * @param type - the message type
   * @returns the payloads, in order
   */
  public ofType(type: GameServerMessage): object[] {
    return this.messages
      .filter((message) => message.type === type)
      .map((message) => message.payload);
  }

  /** Forgets everything recorded so far. */
  public clear(): void {
    this.messages.length = 0;
  }
}
