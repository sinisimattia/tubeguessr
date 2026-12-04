import { Client, Room } from '@colyseus/core';
import { GameClientMessage, RoomPhase } from '@tubeguessr/core/games/enums';
import { validateGameSettings } from '@tubeguessr/core/games/policies';
import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import { normalizeNickname } from '../players/normalizeNickname';
import { pickNextHostSessionId } from '../players/pickNextHostSessionId';
import type { IRoundClock } from '../rounds/IRoundClock';
import type { IRoundMessenger } from '../rounds/IRoundMessenger';
import { RoundController } from '../rounds/RoundController';
import { assertGameSettingsShape } from './assertGameSettingsShape';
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
 * The rounds themselves are the {@link RoundController}'s. The room forwards what clients
 * send, checks that only the host starts and moves the game on, and gives the controller
 * its clock: the room's own, which Colyseus clears when the room is disposed, so no round
 * timer outlives the room.
 */
export class GameRoom extends Room<GameRoomState> {
  /** The room admits this many players, and no more. */
  public maxClients = MAXIMUM_PLAYERS;

  /** How long a dropped player may come back as themselves, in seconds. */
  private reconnectionWindowSeconds = 0;

  /** Runs the rounds; made once the import and settings have been checked. */
  private roundController!: RoundController;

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
      this.reconnectionWindowSeconds = options.reconnectionWindowSeconds;
      this.setState(new GameRoomState());
      this.state.importId = playlistImport.id;
      const settingsState = this.state.settings;
      settingsState.mode = settings.mode;
      settingsState.roundCount = settings.roundCount;
      settingsState.roundTimerSeconds = settings.roundTimerSeconds;
      settingsState.guessVisibility = settings.guessVisibility;
      settingsState.firstLockInCountdownEnabled = settings.firstLockInCountdownEnabled;
      settingsState.firstLockInCountdownSeconds = settings.firstLockInCountdownSeconds;
      settingsState.speedBonusEnabled = settings.speedBonusEnabled;
      this.roundController = new RoundController({
        state: this.state,
        settings,
        videos: playlistImport.videos,
        random: options.randomSource,
        clock: this.roundClock(),
        messenger: this.roundMessenger(),
      });
    } catch (error) {
      throw toRoomRefusal(error);
    }
    await this.setPrivate(true);
    this.onMessage(GameClientMessage.Start, (client) => this.handleStart(client));
    this.onMessage(GameClientMessage.ThumbnailLoaded, (client, message: unknown) => {
      this.roundController.handleThumbnailLoaded(client.sessionId, message);
    });
    this.onMessage(GameClientMessage.Guess, (client, message: unknown) => {
      this.roundController.handleGuess(client.sessionId, message);
    });
    this.onMessage(GameClientMessage.Next, (client) => this.handleNext(client));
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
    this.roundController.handlePlayerJoined(client.sessionId);
  }

  /**
   * Handles a player's socket closing.
   *
   * A player who left on purpose is removed at once. One whose connection dropped (a reload,
   * a phone switching apps) keeps their seat, score and host role for the reconnection
   * window, marked as not connected so the round does not wait on them; if they come back
   * they pick up where the game is, and if not they are removed as if they had left.
   *
   * @param client - the player whose socket closed
   * @param consented - whether they left on purpose
   */
  public async onLeave(client: Client, consented?: boolean): Promise<void> {
    const player = this.state.players.get(client.sessionId);
    if (player === undefined) {
      return;
    }
    if (!consented) {
      player.connected = false;
      this.roundController.handlePlayerDisconnected(client.sessionId);
      try {
        await this.allowReconnection(client, this.reconnectionWindowSeconds);
        player.connected = true;
        this.roundController.handlePlayerReconnected(client.sessionId);
        return;
      } catch {
        // The window closed, or the room is going away: the player is gone for good.
      }
    }
    this.removePlayer(client.sessionId);
  }

  /**
   * Stops the rounds before the room drops its players, so a server-side teardown never
   * reads as "everyone else left" and ends or starts a round on the way out.
   *
   * @param closeCode - the WebSocket close code sent to the clients
   * @returns what Colyseus's own `disconnect` returns
   */
  public override disconnect(closeCode?: number): Promise<unknown> {
    this.roundController?.stop();
    return super.disconnect(closeCode);
  }

  /**
   * Begins the first round.
   *
   * Called only for the host, and only in the lobby.
   */
  protected startGame(): void {
    this.roundController.start();
  }

  /** Removes a player, and passes host to the oldest player left if the host went. */
  private removePlayer(sessionId: string): void {
    this.state.players.delete(sessionId);
    if (this.state.hostSessionId === sessionId) {
      this.state.hostSessionId = pickNextHostSessionId(
        [...this.state.players.entries()].map(([candidateId, player]) => ({
          sessionId: candidateId,
          connectedAt: player.connectedAt,
        })),
      );
    }
    this.roundController.handlePlayerLeft(sessionId);
  }

  private handleStart(client: Client): void {
    if (client.sessionId !== this.state.hostSessionId || this.state.phase !== RoomPhase.Lobby) {
      return;
    }
    this.startGame();
  }

  private handleNext(client: Client): void {
    if (client.sessionId !== this.state.hostSessionId) {
      return;
    }
    this.roundController.handleNext();
  }

  /** Server time for deadlines, and the room's own clock for every callback. */
  private roundClock(): IRoundClock {
    return {
      now: () => Date.now(),
      setTimeout: (callback, delayMs) => this.clock.setTimeout(callback, delayMs),
    };
  }

  private roundMessenger(): IRoundMessenger {
    return {
      broadcast: (type, payload) => this.broadcast(type, payload),
      send: (sessionId, type, payload) => this.clients.getById(sessionId)?.send(type, payload),
    };
  }
}
