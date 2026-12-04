import { Client, Room } from '@colyseus/core';
import { RoomPhase } from '@tubeguessr/core/games/enums';
import { validateGameSettings } from '@tubeguessr/core/games/policies';
import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import { normalizeNickname } from '../players/normalizeNickname';
import { pickNextHostSessionId } from '../players/pickNextHostSessionId';
import { assertGameSettingsShape } from './assertGameSettingsShape';
import { GameRoomMessage } from './GameRoomMessage';
import { GameRoomState } from './state/GameRoomState';
import { PlayerState } from './state/PlayerState';
import { toRoomRefusal } from './toRoomRefusal';
import type { GameRoomCreateOptions } from './types/GameRoomCreateOptions';
import type { GameRoomJoinOptions } from './types/GameRoomJoinOptions';
import type { GameRoomServerOptions } from './types/GameRoomServerOptions';

/** The most players a room admits. */
const MAXIMUM_PLAYERS = 20;

/**
 * A game room: the lobby, its players and its host.
 *
 * The room is authoritative. It is created from a playlist import and a set of settings,
 * both checked before the room exists; it gives every player a unique nickname; and it
 * keeps a host at all times, passing the role to whoever has been here longest.
 *
 * Rounds are not here yet. `startGame` is where they begin.
 */
export class GameRoom extends Room<GameRoomState> {
  /** The room admits this many players, and no more. */
  public maxClients = MAXIMUM_PLAYERS;

  /**
   * Checks the import and the settings, and fills in the state.
   *
   * @param options - what the creator sent, merged with the server's own options
   * @throws {ServerError} with the domain error's name as its message when the import is
   * missing or expired, the settings are invalid, or the playlist is too small for them
   */
  public async onCreate(options: GameRoomCreateOptions & GameRoomServerOptions): Promise<void> {
    try {
      const settings = assertGameSettingsShape(options.settings);
      if (typeof options.importId !== 'string') {
        throw new PlaylistImportNotFoundError(String(options.importId));
      }
      const playlistImport = await options.playlistImportSource.read(options.importId);
      validateGameSettings(settings, {
        videoCount: playlistImport.videos.length,
        channelCount: playlistImport.channelCount,
      });
      this.setState(new GameRoomState());
      const settingsState = this.state.settings;
      settingsState.mode = settings.mode;
      settingsState.roundCount = settings.roundCount;
      settingsState.roundTimerSeconds = settings.roundTimerSeconds;
      settingsState.guessVisibility = settings.guessVisibility;
      settingsState.firstLockInCountdownEnabled = settings.firstLockInCountdownEnabled;
      settingsState.firstLockInCountdownSeconds = settings.firstLockInCountdownSeconds;
      settingsState.speedBonusEnabled = settings.speedBonusEnabled;
    } catch (error) {
      throw toRoomRefusal(error);
    }
    await this.setPrivate(true);
    this.onMessage(GameRoomMessage.Start, (client) => this.handleStart(client));
  }

  /**
   * Admits a player under a unique nickname; the first to join is host.
   *
   * @param client - the player joining
   * @param options - what the player sent
   * @throws {ServerError} `InvalidNicknameError` when the nickname is blank or not text
   */
  public onJoin(client: Client, options: GameRoomJoinOptions): void {
    let nickname: string;
    try {
      const requested = typeof options?.nickname === 'string' ? options.nickname : '';
      const taken = [...this.state.players.values()].map((player) => player.nickname);
      nickname = normalizeNickname(requested, taken);
    } catch (error) {
      throw toRoomRefusal(error);
    }
    const player = new PlayerState();
    player.nickname = nickname;
    player.connectedAt = Date.now();
    this.state.players.set(client.sessionId, player);
    if (this.state.hostSessionId === '') {
      this.state.hostSessionId = client.sessionId;
    }
  }

  /**
   * Removes a player, and passes host to the oldest player left if the host went.
   *
   * @param client - the player leaving
   */
  public onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
    if (this.state.hostSessionId === client.sessionId) {
      this.state.hostSessionId = pickNextHostSessionId(
        [...this.state.players.entries()].map(([sessionId, player]) => ({
          sessionId,
          connectedAt: player.connectedAt,
        })),
      );
    }
  }

  /**
   * Where the first round begins. A hook for the round loop, which is not built yet.
   *
   * Called only for the host, and only in the lobby.
   */
  protected startGame(): void {
    // Rounds arrive with the next task; until then starting does nothing.
  }

  private handleStart(client: Client): void {
    if (client.sessionId !== this.state.hostSessionId || this.state.phase !== RoomPhase.Lobby) {
      return;
    }
    this.startGame();
  }
}
