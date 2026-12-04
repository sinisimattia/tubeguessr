import { MapSchema, Schema, type, view } from '@colyseus/schema';
import { RoomPhase } from '@tubeguessr/core/games/enums';
import { GameSettingsState } from './GameSettingsState';
import { PlayerState } from './PlayerState';

/** Everything a client is told about a room; the room alone writes it. */
export class GameRoomState extends Schema {
  /** Where the room is in its life. */
  @type('string') phase: RoomPhase = RoomPhase.Lobby;
  /** The session of the player who is host; an empty string only while no one is in the room. */
  @type('string') hostSessionId = '';
  /**
   * The players, keyed by session. Filtered per client: each client's `StateView` holds the
   * entries it may see (every entry in a normal room; in a streamer room, a viewer's own
   * and, for the host, all of them).
   */
  @view() @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  /** How many players are in the room who are not spectators. */
  @type('number') viewerCount = 0;
  /** How many of them have locked in a guess this round; 0 outside a round. */
  @type('number') lockedInCount = 0;
  /** The settings the room was created with. */
  @type(GameSettingsState) settings = new GameSettingsState();
  /**
   * The playlist import the room plays. Clients read the import's videos from the backend
   * to search them; it names the whole playlist, never the round's video.
   */
  @type('string') importId = '';
  /** The current round, counting from 1; 0 while in the lobby. */
  @type('number') roundIndex = 0;
  /**
   * When the current round ends, in milliseconds since the Unix epoch (UTC), by the server's
   * clock; 0 while no round timer is running.
   */
  @type('number') roundEndsAt = 0;
}
