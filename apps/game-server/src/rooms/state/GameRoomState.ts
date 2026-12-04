import { MapSchema, Schema, type } from '@colyseus/schema';
import { RoomPhase } from '@tubeguessr/core/games/enums';
import { GameSettingsState } from './GameSettingsState';
import { PlayerState } from './PlayerState';

/** Everything a client is told about a room; the room alone writes it. */
export class GameRoomState extends Schema {
  /** Where the room is in its life. */
  @type('string') phase: RoomPhase = RoomPhase.Lobby;
  /** The session of the player who is host; an empty string only while no one is in the room. */
  @type('string') hostSessionId = '';
  /** The players, keyed by session. */
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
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
