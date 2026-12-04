/** The result of scoring one guess against its round's answer. */
export interface RoundScore {
  /** Points for being right, before any speed bonus. */
  basePoints: number;
  /** Points for speed: 0 to 500, and 0 unless the answer was fully correct. */
  speedBonus: number;
  /** `basePoints` plus `speedBonus`. */
  total: number;
  /** Whether the guess named the answer's channel. */
  channelCorrect: boolean;
  /** Whether the guess named the answer's video. Always false in guess-the-channel mode. */
  videoCorrect: boolean;
}
