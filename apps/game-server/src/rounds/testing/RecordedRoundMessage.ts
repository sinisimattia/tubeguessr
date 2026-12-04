import type { GameServerMessage } from '@tubeguessr/core/games/enums';

/** One message a {@link RecordingRoundMessenger} was asked to send. */
export interface RecordedRoundMessage {
  /** The session it went to, or `null` for a broadcast. */
  recipient: string | null;
  /** The message type. */
  type: GameServerMessage;
  /** What it carried. */
  payload: object;
}
