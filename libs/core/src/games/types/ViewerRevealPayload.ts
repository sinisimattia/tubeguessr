import type { PlaylistVideoJSON } from '../../playlists/types';
import type { Leaderboard } from './Leaderboard';
import type { PickSummaryPayload } from './PickSummaryPayload';
import type { RoundScore } from './RoundScore';

/** `viewer:reveal`: a round is over, as one client sees it. Nothing here grows with the audience. */
export interface ViewerRevealPayload {
  /** The round's video, in full. */
  answer: PlaylistVideoJSON;
  /** Whether the host skipped the round, so nobody was scored. */
  skipped: boolean;
  /** The top list after the round, with the receiver's own row. */
  leaderboard: Leaderboard;
  /** The receiver's own result; `null` for the host, who does not play. */
  own: { score: RoundScore; videoId: string | null; channelId: string | null } | null;
  /** How the round's picks spread. */
  picks: PickSummaryPayload;
}
