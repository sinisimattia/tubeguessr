import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { PickShareRow, PickSummaryPayload } from '~/types';
import { labelPick } from '~/utils/labelPick';

/**
 * A streamer room's pick summary, as rows to show: each pick named from the import's own
 * videos and given its share of the viewers who locked in.
 *
 * The order is the room's (most picked first); this does not re-sort. A channel-only pick is
 * keyed by its channel under a prefix, so it can never share a key with a video.
 *
 * @param summary - the summary the room sent
 * @param videos - the playlist's videos
 * @returns one row per pick, in the order sent
 */
export function buildPickShareRows(
  summary: PickSummaryPayload,
  videos: readonly PlaylistVideo[],
): PickShareRow[] {
  return summary.picks.map((pick) => ({
    key: pick.videoId ?? `channel:${pick.channelId}`,
    label: labelPick(videos, { videoId: pick.videoId, channelId: pick.channelId }),
    count: pick.count,
    percentage: summary.lockedInCount === 0
      ? 0
      : Math.round((pick.count / summary.lockedInCount) * 100),
  }));
}
