/** A player who could become host, as far as choosing one is concerned. */
export interface HostCandidate {
  /** The player's session in the room. */
  sessionId: string;
  /** When the player connected, in milliseconds since the Unix epoch (UTC). */
  connectedAt: number;
}
