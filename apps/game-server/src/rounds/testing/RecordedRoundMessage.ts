import type { RoundServerMessage } from '../RoundServerMessage';

/** One message a {@link RecordingRoundMessenger} was asked to send. */
export interface RecordedRoundMessage {
  /** The session it went to, or `null` for a broadcast. */
  recipient: string | null;
  /** The message type. */
  type: RoundServerMessage;
  /** What it carried. */
  payload: object;
}
