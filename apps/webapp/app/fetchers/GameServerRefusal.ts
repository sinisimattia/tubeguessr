import type { GameRefusalReason } from '~/types';

/**
 * The game server refused to create or admit to a room, or could not be reached.
 *
 * What `game.fetchers.ts` throws and nothing else, so a caller above it handles exactly one
 * kind of failure. It carries a {@link GameRefusalReason} rather than the server's numeric
 * code and class name: those are the wire's, and deciding what they mean is done once, in
 * `utils/gameRefusalReason.ts`.
 */
export class GameServerRefusal extends Error {
  /** What the person is to be told. */
  public readonly reason: GameRefusalReason;

  /**
   * @param reason - why the game server refused
   */
  public constructor(reason: GameRefusalReason) {
    super(`The game server refused the request: ${reason}`);
    this.name = 'GameServerRefusal';
    this.reason = reason;
  }
}
