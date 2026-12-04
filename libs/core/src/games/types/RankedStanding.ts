/** One line of a ranked top list. */
export interface RankedStanding {
  /** The player's session. */
  sessionId: string;
  /** The player's nickname. */
  nickname: string;
  /** Their total points. */
  score: number;
  /** Competition rank: equal scores share a rank and the next rank is skipped (1, 1, 3). */
  rank: number;
}
