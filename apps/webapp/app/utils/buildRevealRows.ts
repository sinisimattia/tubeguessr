import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { RevealRow, RoomPlayer, RoundRevealMessage } from '~/types';
import { labelPick } from './labelPick';

/** What a round's reveal list is built from. */
interface RevealRowsSource {
  /** The reveal the room sent. */
  reveal: RoundRevealMessage;
  /** The players still in the room. */
  players: readonly RoomPlayer[];
  /** The viewer's session, or `null`. */
  sessionId: string | null;
  /** The playlist's videos, to name the picks. */
  videos: readonly PlaylistVideo[];
}

/**
 * The lines of a round's reveal: each scored player, best round first, with what they
 * picked. A player who has left since is left out, as the server drops them from the game.
 *
 * @param source - the reveal and who is still here
 * @returns one row per scored player still in the room
 */
export function buildRevealRows(source: RevealRowsSource): RevealRow[] {
  const { reveal } = source;
  const rows: RevealRow[] = [];
  for (const player of source.players) {
    const score = reveal.scores[player.sessionId];
    if (score === undefined) continue;
    const channelId = reveal.channelPicks[player.sessionId] ?? null;
    rows.push({
      sessionId: player.sessionId,
      nickname: player.nickname,
      isSelf: player.sessionId === source.sessionId,
      pickLabel: channelId === null
        ? null
        : labelPick(source.videos, { videoId: reveal.picks[player.sessionId] ?? null, channelId }),
      score,
    });
  }
  return rows.sort((first, second) => second.score.total - first.score.total);
}
