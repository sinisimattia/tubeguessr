import type { HostCandidate } from './types/HostCandidate';

/**
 * Chooses who becomes host when the host leaves: whoever has been in the room longest.
 *
 * @param candidates - the players still in the room, in the order they joined
 * @returns the session of the candidate with the smallest `connectedAt`, the earlier one
 * on a tie, or an empty string when no one is left
 */
export function pickNextHostSessionId(candidates: Iterable<HostCandidate>): string {
  let oldest: HostCandidate | undefined;
  for (const candidate of candidates) {
    if (oldest === undefined || candidate.connectedAt < oldest.connectedAt) {
      oldest = candidate;
    }
  }
  return oldest?.sessionId ?? '';
}
