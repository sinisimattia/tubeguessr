import { Client, MatchMakeError, ServerError } from 'colyseus.js';
import { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import type { GameSettings } from '@tubeguessr/core/games/types';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { toGameRefusalReason } from '~/utils/gameRefusalReason';
import type {
  GameFinishedPayload,
  GameRoom,
  GameRoomListener,
  GameRoomSnapshot,
  GuessLockedPayload,
  GuessPick,
  GuessRejectedPayload,
  KickPayload,
  PickSummaryPayload,
  RoomPlayer,
  RoomSettings,
  RoundRevealPayload,
  RoundStartPayload,
  RoundTimerPayload,
  ViewerFinishedPayload,
  ViewerRevealPayload,
} from '~/types';
import { GameClientMessage, GameRefusalReason, GameServerMessage } from '~/types';
import { GameServerRefusal } from './GameServerRefusal';

/**
 * The game server's transport: the one place a room's name and its messages are spelled, and
 * the one place `colyseus.js` is touched.
 *
 * **Deliberately not re-exported from `./index.ts`.** The barrel is imported by every
 * composable in the application, and this module drags the Colyseus client (and its
 * module-level side effects) in with it; the two composables that need a game server import
 * it by path, so no other page's bundle carries it.
 *
 * The game server's endpoint is not known here: the composable reads it from runtime config
 * and passes it in, the way the HTTP fetchers are handed their `ApiClient`.
 */

/** The name the game server defines its room under. */
const GAME_ROOM_NAME = 'game';

/**
 * Turns whatever a Colyseus call rejected with into the one failure this module throws.
 *
 * A matchmaking refusal arrives as a `MatchMakeError`, one raised while the new room admits
 * its creator as a `ServerError`; both carry the numeric code and the class name. Anything
 * else (a socket that never opened, an aborted request) means the server was not reached.
 */
function refusalOf(error: unknown): GameServerRefusal {
  if (error instanceof MatchMakeError || error instanceof ServerError) {
    return new GameServerRefusal(toGameRefusalReason(error.code, error.message));
  }
  return new GameServerRefusal(GameRefusalReason.Unavailable);
}

/**
 * Creates a room on the game server from a playlist import, and joins it as its host.
 *
 * @param serverUrl - the game server's WebSocket origin (`runtimeConfig.public.gameServerUrl`)
 * @param importId - the playlist import the game is played on
 * @param settings - what the host chose; the room validates them again
 * @param nickname - the host's nickname as typed; the room normalizes it
 * @returns the live connection, already joined
 * @throws {GameServerRefusal} when the server refuses or cannot be reached
 */
export async function createGame(
  serverUrl: string,
  importId: PlaylistImportId,
  settings: GameSettings,
  nickname: string,
): Promise<GameRoom> {
  try {
    return await new Client(serverUrl).create(GAME_ROOM_NAME, { importId, settings, nickname });
  } catch (error) {
    throw refusalOf(error);
  }
}

/**
 * Joins an existing room by its id.
 *
 * @param serverUrl - the game server's WebSocket origin (`runtimeConfig.public.gameServerUrl`)
 * @param roomId - the room's id, as the host's invitation link carries it
 * @param nickname - the player's nickname as typed; the room normalizes it
 * @returns the live connection, already joined
 * @throws {GameServerRefusal} when the server refuses or cannot be reached
 */
export async function joinGame(
  serverUrl: string,
  roomId: string,
  nickname: string,
): Promise<GameRoom> {
  try {
    return await new Client(serverUrl).joinById(roomId, { nickname });
  } catch (error) {
    throw refusalOf(error);
  }
}

/**
 * Comes back into a room as the same player, after the connection dropped or the page was
 * reloaded. The server keeps the seat, score and host role for its reconnection window.
 *
 * @param serverUrl - the game server's WebSocket origin (`runtimeConfig.public.gameServerUrl`)
 * @param reconnectionToken - the token the room handed out when it was joined
 * @returns the live connection, back in the room under the same session
 * @throws {GameServerRefusal} when the window has closed, the room is gone, or the server
 * cannot be reached
 */
export async function reconnectGame(
  serverUrl: string,
  reconnectionToken: string,
): Promise<GameRoom> {
  try {
    return await new Client(serverUrl).reconnect(reconnectionToken);
  } catch (error) {
    throw refusalOf(error);
  }
}

/** One player as the decoded schema holds them. Fields may be missing before the first sync. */
interface DecodedPlayer {
  nickname?: string;
  score?: number;
  hasLockedIn?: boolean;
  connectedAt?: number;
  spectator?: boolean;
}

/**
 * The decoded `GameRoomState`, as far as this module reads it.
 *
 * The client decodes the schema by reflection and has no class for it, so the shape is
 * written down here; everything is optional because a field is absent until it is synced.
 */
interface DecodedRoomState {
  phase?: RoomPhase;
  hostSessionId?: string;
  roundIndex?: number;
  roundEndsAt?: number;
  importId?: string;
  settings?: Partial<RoomSettings>;
  players?: { forEach: (visit: (player: DecodedPlayer, sessionId: string) => void) => void };
  viewerCount?: number;
  lockedInCount?: number;
}

/**
 * Reads the live schema into plain data, so nothing reactive downstream holds a reference
 * into the decoder's objects (which it mutates in place on every patch).
 */
function snapshotOf(state: DecodedRoomState): GameRoomSnapshot {
  const players: RoomPlayer[] = [];
  state.players?.forEach((player, sessionId) => {
    players.push({
      sessionId,
      nickname: player.nickname ?? '',
      score: player.score ?? 0,
      hasLockedIn: player.hasLockedIn ?? false,
      connectedAt: player.connectedAt ?? 0,
      spectator: player.spectator ?? false,
    });
  });
  players.sort((first, second) => first.connectedAt - second.connectedAt);
  const settings = state.settings ?? {};
  return {
    phase: state.phase ?? RoomPhase.Lobby,
    hostSessionId: state.hostSessionId ?? '',
    roundIndex: state.roundIndex ?? 0,
    roundEndsAt: state.roundEndsAt ?? 0,
    importId: state.importId ? (state.importId as PlaylistImportId) : null,
    settings: {
      mode: settings.mode ?? GameMode.Regular,
      roundCount: settings.roundCount ?? 0,
      roundTimerSeconds: settings.roundTimerSeconds ?? 0,
      guessVisibility: settings.guessVisibility ?? GuessVisibility.EndOfRound,
      streamerMode: settings.streamerMode ?? false,
    },
    players,
    viewerCount: state.viewerCount ?? 0,
    lockedInCount: state.lockedInCount ?? 0,
  };
}

/**
 * Listens to everything a room says, for as long as the connection lasts.
 *
 * **Call it in the same tick the room is joined.** A player joining mid-round is sent
 * `round:start` straight away, and a message with no handler registered yet is dropped.
 * The handlers go when the connection does; there is nothing to unregister.
 *
 * @param room - the joined room
 * @param listener - what to tell
 */
export function listenToRoom(room: GameRoom, listener: GameRoomListener): void {
  room.onMessage(GameServerMessage.RoundStart, (message: RoundStartPayload) => {
    listener.roundStart(message);
  });
  room.onMessage(GameServerMessage.RoundTimer, (message: RoundTimerPayload) => {
    listener.roundTimer(message);
  });
  room.onMessage(GameServerMessage.GuessLocked, (message: GuessLockedPayload) => {
    listener.guessLocked(message);
  });
  room.onMessage(GameServerMessage.GuessRejected, (message: GuessRejectedPayload) => {
    listener.guessRejected(message);
  });
  room.onMessage(GameServerMessage.RoundReveal, (message: RoundRevealPayload) => {
    listener.roundReveal(message);
  });
  room.onMessage(GameServerMessage.GameFinished, (message: GameFinishedPayload) => {
    listener.gameFinished(message);
  });
  room.onMessage(GameServerMessage.PickSummary, (message: PickSummaryPayload) => {
    listener.pickSummary(message);
  });
  room.onMessage(GameServerMessage.ViewerReveal, (message: ViewerRevealPayload) => {
    listener.viewerReveal(message);
  });
  room.onMessage(GameServerMessage.ViewerFinished, (message: ViewerFinishedPayload) => {
    listener.viewerFinished(message);
  });
  room.onMessage(GameServerMessage.GameRestarted, () => listener.gameRestarted());
  room.onStateChange((state: DecodedRoomState) => listener.snapshot(snapshotOf(state)));
  room.onLeave((code: number) => listener.left(code));
}

/**
 * The host asks to begin the first round. The room ignores it from anyone else.
 *
 * @param room - the joined room
 */
export function startGame(room: GameRoom): void {
  room.send(GameClientMessage.Start);
}

/**
 * Tells the room this client has drawn a round's thumbnail.
 *
 * @param room - the joined room
 * @param roundIndex - the round whose thumbnail was drawn, as `round:start` named it
 */
export function acknowledgeThumbnail(room: GameRoom, roundIndex: number): void {
  room.send(GameClientMessage.ThumbnailLoaded, { roundIndex });
}

/**
 * Locks in a guess.
 *
 * Only the two fields the protocol names are sent, whatever else the pick carries.
 *
 * @param room - the joined room
 * @param pick - the video and its channel, or the channel alone
 */
export function sendGuess(room: GameRoom, pick: GuessPick): void {
  room.send(GameClientMessage.Guess, { videoId: pick.videoId, channelId: pick.channelId });
}

/**
 * The host asks to move on from a reveal. The room ignores it from anyone else.
 *
 * @param room - the joined room
 */
export function requestNextRound(room: GameRoom): void {
  room.send(GameClientMessage.Next);
}

/**
 * The host asks, once the game is over, to play again in the same room. The room ignores it
 * from anyone else and before the game is over.
 *
 * @param room - the joined room
 */
export function requestPlayAgain(room: GameRoom): void {
  room.send(GameClientMessage.PlayAgain);
}

/**
 * The streamer-room host ends the running round without scoring it. The room ignores it
 * from anyone else, and in a normal room.
 *
 * @param room - the joined room
 */
export function skipRound(room: GameRoom): void {
  room.send(GameClientMessage.Skip);
}

/**
 * The streamer-room host removes a viewer, who is barred from the room by address. The room
 * ignores it from anyone else, for the host's own seat, and in a normal room.
 *
 * @param room - the joined room
 * @param sessionId - the viewer to remove
 */
export function kickPlayer(room: GameRoom, sessionId: string): void {
  const payload: KickPayload = { sessionId };
  room.send(GameClientMessage.Kick, payload);
}
