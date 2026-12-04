/**
 * `guess:locked`: a player locked in (live visibility only).
 *
 * A player who has not locked in gets `sessionId` alone. A player who has gets the pick too.
 */
export interface GuessLockedPayload {
  /** The player who locked in. */
  sessionId: string;
  /** The video they picked; `null` in guess-the-channel mode. Only for players who have locked in. */
  videoId?: string | null;
  /** The channel of their guess. Only for players who have locked in. */
  channelId?: string;
}
