/** `round:timer`: when the round ends. */
export interface RoundTimerPayload {
  /** The deadline, in milliseconds since the Unix epoch (UTC), by the server's clock. */
  roundEndsAt: number;
}
