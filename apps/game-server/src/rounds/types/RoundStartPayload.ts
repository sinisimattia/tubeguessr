/** `round:start`: a round begins. Nothing about the video but its thumbnail is sent. */
export interface RoundStartPayload {
  /** The round, counting from 1. */
  roundIndex: number;
  /** The official thumbnail on YouTube's servers; the one part of the answer a round may show. */
  thumbnailUrl: string;
}
