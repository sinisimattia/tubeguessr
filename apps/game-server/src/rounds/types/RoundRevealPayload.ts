import type { RoundScore } from '@tubeguessr/core/games/types';
import type { PlaylistVideoJSON } from '@tubeguessr/core/playlists/types';

/** `round:reveal`: the round is over. Every map is keyed by session, one entry per player present. */
export interface RoundRevealPayload {
  /** The round's video, in full. */
  answer: PlaylistVideoJSON;
  /** Each player's points for the round. */
  scores: Record<string, RoundScore>;
  /** Each player's picked video; `null` for no guess, and always in guess-the-channel mode. */
  picks: Record<string, string | null>;
  /** Each player's guessed channel; `null` for no guess. */
  channelPicks: Record<string, string | null>;
}
