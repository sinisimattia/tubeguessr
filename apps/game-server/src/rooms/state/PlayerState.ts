import { Schema, type } from '@colyseus/schema';

/**
 * One player in a room.
 *
 * In a normal room every client sees every player. In a streamer room a viewer sees only
 * their own entry and the host sees them all; the room's per-client views decide.
 */
export class PlayerState extends Schema {
  /** The name shown to everyone, already normalized and unique within the room. */
  @type('string') nickname = '';
  /** Points earned so far. */
  @type('number') score = 0;
  /** Whether the player has locked in a guess this round. */
  @type('boolean') hasLockedIn = false;
  /** When the player joined, in milliseconds since the Unix epoch (UTC); host succession goes by it. */
  @type('number') connectedAt = 0;
  /**
   * Whether the player's socket is open. A player whose connection dropped stays in the room,
   * with their score and host role, for the reconnection window; meanwhile this is false.
   */
  @type('boolean') connected = true;
  /**
   * Whether the seat watches rather than plays: the host of a streamer room. A spectator
   * never guesses, is never waited on, scored or ranked.
   */
  @type('boolean') spectator = false;
}
