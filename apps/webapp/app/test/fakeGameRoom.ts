import { vi } from 'vitest';
import { GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import type { GameRoom } from '~/types';

/** One player as the fake state holds them, the way the decoded schema would. */
export interface FakePlayerState {
  nickname: string;
  score: number;
  hasLockedIn: boolean;
  connectedAt: number;
  /** Streamer rooms: whether this seat is the spectating host. Absent reads as `false`. */
  spectator?: boolean;
}

/** The fake room's state, shaped like the decoded `GameRoomState` (players in a `Map`). */
export interface FakeRoomState {
  phase: RoomPhase;
  hostSessionId: string;
  roundIndex: number;
  roundEndsAt: number;
  importId: string;
  settings: {
    mode: GameMode;
    roundCount: number;
    roundTimerSeconds: number;
    guessVisibility: GuessVisibility;
    /** Absent reads as `false`, as for a room created before the setting existed. */
    streamerMode?: boolean;
  };
  players: Map<string, FakePlayerState>;
  /** Streamer rooms: connected viewers. Absent reads as 0. */
  viewerCount?: number;
  /** Streamer rooms: viewers locked in this round. Absent reads as 0. */
  lockedInCount?: number;
}

/** A room that records what is sent to it and lets a spec play the server's part. */
export interface FakeGameRoom {
  /** The room, as anything under test sees it. */
  readonly room: GameRoom;
  /** Every message sent to the server, oldest first. */
  readonly sent: { type: string; message: unknown }[];
  /** The spy behind `room.leave`. */
  readonly leave: ReturnType<typeof vi.fn>;
  /** Delivers a server message to whatever registered for it. */
  readonly deliver: (type: string, message: unknown) => void;
  /** Replaces the state and tells every state listener. */
  readonly changeState: (change: (state: FakeRoomState) => void) => void;
  /**
   * Closes the connection from the server's side.
   *
   * @param code - the WebSocket close code; 1006 (abnormal closure) unless given
   */
  readonly drop: (code?: number) => void;
  /** The message types something registered for. */
  readonly registeredTypes: () => string[];
}

/** A state with one player, the host, in the lobby. */
export function lobbyState(hostSessionId = 'session-self'): FakeRoomState {
  return {
    phase: RoomPhase.Lobby,
    hostSessionId,
    roundIndex: 0,
    roundEndsAt: 0,
    importId: 'import-1',
    settings: {
      mode: GameMode.Regular,
      roundCount: 3,
      roundTimerSeconds: 30,
      guessVisibility: GuessVisibility.EndOfRound,
    },
    players: new Map([
      [hostSessionId, { nickname: 'Ada', score: 0, hasLockedIn: false, connectedAt: 1 }],
    ]),
  };
}

/**
 * A stand-in for a colyseus.js `Room`, implementing the handful of members this webapp
 * calls: `onMessage`, `onStateChange`, `onLeave`, `send`, `leave`, the two ids and the
 * reconnection token.
 *
 * @param roomId - the room's id
 * @param sessionId - this client's session in it
 * @returns the room and the handles a spec drives it with
 */
export function fakeGameRoom(roomId = 'room-1', sessionId = 'session-self'): FakeGameRoom {
  const handlers = new Map<string, ((message: unknown) => void)[]>();
  const stateListeners: ((state: FakeRoomState) => void)[] = [];
  const leaveListeners: ((code: number) => void)[] = [];
  const sent: { type: string; message: unknown }[] = [];
  let state = lobbyState(sessionId);

  const leave = vi.fn(() => {
    for (const listener of leaveListeners) listener(1000);
    return Promise.resolve(1000);
  });

  const room = {
    roomId,
    sessionId,
    reconnectionToken: `${roomId}:token-${sessionId}`,
    get state() {
      return state;
    },
    onMessage(type: string, handler: (message: unknown) => void) {
      handlers.set(type, [...(handlers.get(type) ?? []), handler]);
      return () => undefined;
    },
    onStateChange(listener: (current: FakeRoomState) => void) {
      stateListeners.push(listener);
    },
    onLeave(listener: (code: number) => void) {
      leaveListeners.push(listener);
    },
    send(type: string, message?: unknown) {
      sent.push({ type, message });
    },
    leave,
  } as unknown as GameRoom;

  return {
    room,
    sent,
    leave,
    deliver(type, message) {
      for (const handler of handlers.get(type) ?? []) handler(message);
    },
    changeState(change) {
      state = { ...state, settings: { ...state.settings }, players: new Map(state.players) };
      change(state);
      for (const listener of stateListeners) listener(state);
    },
    drop(code = 1006) {
      for (const listener of leaveListeners) listener(code);
    },
    registeredTypes: () => [...handlers.keys()],
  };
}
