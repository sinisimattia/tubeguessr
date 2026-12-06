import { Client, Room } from '@colyseus/core';
import type { Deferred } from '@colyseus/core';
import { StateView } from '@colyseus/schema';
import { GameClientMessage, GameCloseCode, GameServerMessage, RoomPhase } from '@tubeguessr/core/games/enums';
import { validateGameSettings } from '@tubeguessr/core/games/policies';
import type { IRandomSource } from '@tubeguessr/core/games/contracts';
import type { GameSettings } from '@tubeguessr/core/games/types';
import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import { normalizeNickname } from '../players/normalizeNickname';
import { pickNextHostSessionId } from '../players/pickNextHostSessionId';
import type { IRoundClock } from '../rounds/IRoundClock';
import type { IRoundMessenger } from '../rounds/IRoundMessenger';
import { RoundController } from '../rounds/RoundController';
import { assertGameSettingsShape } from './assertGameSettingsShape';
import { BarredFromRoomError } from './errors/BarredFromRoomError';
import { GameRoomState } from './state/GameRoomState';
import { PlayerState } from './state/PlayerState';
import { toRoomRefusal } from './toRoomRefusal';
import type { GameRoomAuth } from './types/GameRoomAuth';
import type { GameRoomCreateOptions } from './types/GameRoomCreateOptions';
import type { GameRoomJoinOptions } from './types/GameRoomJoinOptions';
import type { GameRoomServerOptions } from './types/GameRoomServerOptions';

/** The most players a normal room admits. */
const MAXIMUM_PLAYERS = 20;

/** The most viewers a streamer room admits; the host's seat comes on top (RFC-0001 §5.7). */
const MAXIMUM_VIEWERS = 300;

/** How long a streamer room's round timer waits for slow thumbnails (RFC-0001 §5.7). */
const STREAMER_THUMBNAIL_LOAD_CAP_MS = 5_000;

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
 *
 * A streamer room (RFC-0001 §5.7) seats its creator as a spectating host for up to 300
 * viewers. Each client's `StateView` holds only the player entries it may see: a viewer
 * their own, the host all of them (a normal room shows everyone everyone). Only the host
 * starts (with at least one viewer connected), skips a round or kicks a viewer; a kicked
 * viewer's address key is barred for the life of the room. The host is never replaced: when
 * they leave, or do not come back within the reconnection window, the room closes for all.
 *
 * Once a game is over the host may play again: the room goes back to its lobby with the
 * same playlist, settings and players, every score at zero, and the next game picks the
 * videos the room has not played yet first.
 */
export class GameRoom extends Room<GameRoomState> {
  /** The room admits this many players, and no more. */
  public maxClients = MAXIMUM_PLAYERS;

  /** How long a dropped player may come back as themselves, in seconds. */
  private reconnectionWindowSeconds = 0;

  /** Runs the rounds; made once the import and settings have been checked. */
  private roundController!: RoundController;

  /** Whether this is a streamer room; fixed at creation. */
  private streamerMode = false;

  /** Streamer rooms: the address keys of kicked viewers, refused for as long as the room lives. */
  private readonly barredAddressKeys = new Set<string>();

  /** Streamer rooms: viewers the host removed, never given a seat back. */
  private readonly kickedSessionIds = new Set<string>();
  /** What a new game is made from: the settings, the playlist's videos and the randomness. */
  private gameInputs!: {
    settings: GameSettings;
    videos: readonly PlaylistVideo[];
    random: IRandomSource;
  };

  /** Videos earlier games in this room played, so the next game picks the others first. */
  private readonly playedVideoIds = new Set<string>();

  /** Seats held open for dropped players, so a kick can give one up at once. */
  private readonly pendingReconnections = new Map<string, Deferred<Client>>();

  /** Each seat's address key, kept so a viewer who has dropped can still be barred. */
  private readonly addressKeys = new Map<string, string>();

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
      this.streamerMode = settings.streamerMode;
      if (this.streamerMode) {
        this.maxClients = MAXIMUM_VIEWERS + 1;
      }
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
      settingsState.streamerMode = settings.streamerMode;
      this.gameInputs = { settings, videos: playlistImport.videos, random: options.randomSource };
      this.roundController = this.newRoundController();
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
    this.onMessage(GameClientMessage.Skip, (client) => this.handleSkip(client));
    this.onMessage(GameClientMessage.Kick, (client, message: unknown) => {
      this.handleKick(client, message);
    });
    this.onMessage(GameClientMessage.PlayAgain, (client) => this.handlePlayAgain(client));
  }

  /**
   * Admits a player under a unique nickname; the first to join is host, and in a streamer
   * room a spectator.
   *
   * @param client - the player joining; its `auth` is the {@link GameRoomAuth} matchmaking read
   * @param options - what the player sent
   * @throws {ServerError} `BarredFromRoomError` when the host kicked a viewer from the same
   * address key; `InvalidNicknameError` when the nickname is blank or not text
   */
  public onJoin(client: Client, options: GameRoomJoinOptions): void {
    const addressKey = (client.auth as GameRoomAuth | undefined)?.addressKey ?? null;
    let nickname: string;
    try {
      if (addressKey !== null && this.barredAddressKeys.has(addressKey)) {
        throw new BarredFromRoomError();
      }
      const requested = typeof options?.nickname === 'string' ? options.nickname : '';
      const taken = [...this.state.players.values()].map((player) => player.nickname);
      nickname = normalizeNickname(requested, taken);
    } catch (error) {
      throw toRoomRefusal(error);
    }
    const player = new PlayerState();
    player.nickname = nickname;
    player.connectedAt = Date.now();
    if (this.state.hostSessionId === '') {
      this.state.hostSessionId = client.sessionId;
      player.spectator = this.streamerMode;
    }
    this.state.players.set(client.sessionId, player);
    if (addressKey !== null) {
      this.addressKeys.set(client.sessionId, addressKey);
    }
    client.view = this.viewFor(client.sessionId);
    this.showToOthers(client.sessionId, player);
    this.countViewers();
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
   * A streamer room's host is never replaced: their leaving on purpose, or not coming back
   * within the window, closes the room for everyone with `GameCloseCode.ClosedByHost`.
   *
   * @param client - the player whose socket closed
   * @param consented - whether they left on purpose
   */
  public async onLeave(client: Client, consented?: boolean): Promise<void> {
    const sessionId = client.sessionId;
    const player = this.state.players.get(sessionId);
    if (player === undefined) {
      return;
    }
    const isStreamerHost = this.streamerMode && sessionId === this.state.hostSessionId;
    if (!consented) {
      player.connected = false;
      this.countViewers();
      this.roundController.handlePlayerDisconnected();
      const reconnection = this.allowReconnection(client, this.reconnectionWindowSeconds);
      this.pendingReconnections.set(sessionId, reconnection);
      try {
        const reconnected = await reconnection;
        if (this.kickedSessionIds.has(sessionId)) {
          reconnected.leave(GameCloseCode.Kicked);
          return;
        }
        // A new connection needs its own view: the old one belonged to the old socket.
        reconnected.view = this.viewFor(sessionId);
        player.connected = true;
        this.countViewers();
        this.roundController.handlePlayerReconnected(sessionId);
        return;
      } catch {
        // The window closed, the host kicked them, or the room is going away: the player is
        // gone for good.
      } finally {
        this.pendingReconnections.delete(sessionId);
      }
      if (this.kickedSessionIds.has(sessionId)) {
        return;
      }
    }
    if (isStreamerHost) {
      // Not awaited: the room's teardown waits for every onLeave to finish, this one included.
      void this.disconnect(GameCloseCode.ClosedByHost);
      return;
    }
    this.removePlayer(sessionId);
  }

  /**
   * Whether the host barred this address key by kicking a viewer from it. Matchmaking asks
   * before it reserves a seat; `onJoin` asks again for a join that did not come through it.
   *
   * @param addressKey - the joining client's address key
   * @returns `true` when the key is barred from this room
   */
  public isAddressBarred(addressKey: string): boolean {
    return this.barredAddressKeys.has(addressKey);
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

  /**
   * Removes a player, and in a normal room passes host to the oldest player left if the
   * host went. A streamer room's host is never removed this way: the room closes instead.
   */
  private removePlayer(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (player !== undefined) {
      for (const other of this.clients) {
        other.view?.remove(player);
      }
    }
    this.state.players.delete(sessionId);
    this.addressKeys.delete(sessionId);
    this.countViewers();
    if (this.state.hostSessionId === sessionId && !this.streamerMode) {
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
    if (this.streamerMode && !this.hasConnectedViewer()) {
      return;
    }
    this.startGame();
  }

  private hasConnectedViewer(): boolean {
    for (const player of this.state.players.values()) {
      if (!player.spectator && player.connected) {
        return true;
      }
    }
    return false;
  }

  /** Streamer rooms: the host ends the running round without scoring it. */
  private handleSkip(client: Client): void {
    if (!this.streamerMode || client.sessionId !== this.state.hostSessionId) {
      return;
    }
    this.roundController.skip();
  }

  /**
   * Streamer rooms: the host removes a viewer at once, with no reconnection window, and
   * bars the viewer's address key from the room. The host cannot be kicked; anything that
   * does not name a viewer in the room is ignored.
   */
  private handleKick(client: Client, raw: unknown): void {
    if (!this.streamerMode || client.sessionId !== this.state.hostSessionId) {
      return;
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return;
    }
    const targetSessionId = (raw as Record<string, unknown>).sessionId;
    if (typeof targetSessionId !== 'string') {
      return;
    }
    const target = this.state.players.get(targetSessionId);
    if (target === undefined || target.spectator || targetSessionId === this.state.hostSessionId) {
      return;
    }
    const addressKey = this.addressKeys.get(targetSessionId);
    if (addressKey !== undefined) {
      this.barredAddressKeys.add(addressKey);
    }
    this.kickedSessionIds.add(targetSessionId);
    this.removePlayer(targetSessionId);
    this.clients.getById(targetSessionId)?.leave(GameCloseCode.Kicked);
    // A viewer who had dropped holds a seat for the window: give it up now.
    this.pendingReconnections.get(targetSessionId)?.reject(new Error('kicked'));
  }

  /**
   * A fresh view for a client: every player in a normal room; in a streamer room every
   * player for the host and only their own entry for a viewer.
   */
  private viewFor(sessionId: string): StateView {
    const view = new StateView();
    const seesEveryone = !this.streamerMode || sessionId === this.state.hostSessionId;
    for (const [otherSessionId, player] of this.state.players) {
      if (seesEveryone || otherSessionId === sessionId) {
        view.add(player);
      }
    }
    return view;
  }

  /** Adds a newcomer's entry to the views of the clients who may see it. */
  private showToOthers(sessionId: string, player: PlayerState): void {
    for (const other of this.clients) {
      if (other.sessionId === sessionId || other.view === undefined) {
        continue;
      }
      if (!this.streamerMode || other.sessionId === this.state.hostSessionId) {
        other.view.add(player);
      }
    }
  }

  /** Viewers whose connection is open; one inside their reconnection window is not counted. */
  private countViewers(): void {
    let viewers = 0;
    for (const player of this.state.players.values()) {
      if (!player.spectator && player.connected) {
        viewers += 1;
      }
    }
    this.state.viewerCount = viewers;
  }

  /**
   * The host plays again once the game is over: the room goes back to its lobby with the
   * same settings and players, every score and lock-in cleared, and a new game whose videos
   * are the unplayed ones first. Once every video has been played the record starts over
   * from the game just finished.
   */
  private handlePlayAgain(client: Client): void {
    if (client.sessionId !== this.state.hostSessionId || this.state.phase !== RoomPhase.Finished) {
      return;
    }
    this.roundController.stop();
    for (const videoId of this.roundController.videoIds) {
      this.playedVideoIds.add(videoId);
    }
    if (this.playedVideoIds.size >= this.gameInputs.videos.length) {
      this.playedVideoIds.clear();
      for (const videoId of this.roundController.videoIds) {
        this.playedVideoIds.add(videoId);
      }
    }
    for (const player of this.state.players.values()) {
      player.score = 0;
      player.hasLockedIn = false;
    }
    this.state.roundIndex = 0;
    this.state.roundEndsAt = 0;
    this.state.lockedInCount = 0;
    this.state.phase = RoomPhase.Lobby;
    this.roundController = this.newRoundController();
    this.broadcast(GameServerMessage.GameRestarted);
  }

  /** A game over the room's settings and playlist, preferring the videos not yet played. */
  private newRoundController(): RoundController {
    return new RoundController({
      state: this.state,
      settings: this.gameInputs.settings,
      videos: this.gameInputs.videos,
      random: this.gameInputs.random,
      clock: this.roundClock(),
      messenger: this.roundMessenger(),
      thumbnailLoadCapMs: this.streamerMode ? STREAMER_THUMBNAIL_LOAD_CAP_MS : undefined,
      playedVideoIds: this.playedVideoIds,
    });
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
