/** One line of the final standings. */
export interface Standing {
  /** The player's session. */
  sessionId: string;
  /** The player's nickname. */
  nickname: string;
  /** Their total points. */
  score: number;
}
