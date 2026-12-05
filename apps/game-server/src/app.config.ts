import { matchMaker } from '@colyseus/core';
import type { AuthContext } from '@colyseus/core';
import config from '@colyseus/tools';
import type { ConfigOptions } from '@colyseus/tools';
import type { IRandomSource } from '@tubeguessr/core/games/contracts';
import { RoomCreationAdmission } from './admission/RoomCreationAdmission';
import type { IPlaylistImportSource } from './playlists/IPlaylistImportSource';
import { GameRoom } from './rooms/GameRoom';
import { BarredFromRoomError } from './rooms/errors/BarredFromRoomError';
import { toRoomRefusal } from './rooms/toRoomRefusal';
import { MathRandomSource } from './rounds/MathRandomSource';
import type { GameRoomAuth } from './rooms/types/GameRoomAuth';
import type { GameRoomServerOptions } from './rooms/types/GameRoomServerOptions';

/**
 * How long a player whose connection dropped (a reload, a phone switching apps) keeps their
 * seat, score and host role while their client reconnects.
 */
const RECONNECTION_WINDOW_SECONDS = 20;

/** Matches a matchmaking request that creates a room, as opposed to one that joins it. */
const CREATE_ROUTE = /\/matchmake\/create\//;

/** Matches a matchmaking request that joins a room by id, and captures the id. */
const JOIN_BY_ID_ROUTE = /\/matchmake\/joinById\/([^/?]+)/;

/**
 * Describes the game server: which rooms exist and what they are given.
 *
 * @param playlistImportSource - where `game` rooms read playlist imports from
 * @param randomSource - where `game` rooms draw the chance that picks their rounds;
 * `Math.random` unless a test needs the picks to be known
 * @param reconnectionWindowSeconds - how long a dropped player may come back as themselves
 * @param roomCreation - how many rooms one address may create. `main.ts` passes the one
 * `readGameServerConfiguration` read from the environment; the default trusts no proxy and
 * matches that reader's defaults, so a caller that passes none is still limited
 * @returns the configuration `listen` starts, and the test server boots
 */
export function createGameServerConfiguration(
  playlistImportSource: IPlaylistImportSource,
  randomSource: IRandomSource = new MathRandomSource(),
  reconnectionWindowSeconds: number = RECONNECTION_WINDOW_SECONDS,
  roomCreation: RoomCreationAdmission = new RoomCreationAdmission({
    limit: 20,
    windowMs: 60 * 60 * 1000,
    trustProxy: false,
  }),
): ConfigOptions {
  /**
   * `game` rooms as this server defines them: a `GameRoom` whose matchmaking first asks
   * {@link roomCreation}.
   *
   * A subclass made here, rather than a static on `GameRoom`, so the limiter belongs to this
   * configuration and two test servers never share counts. Colyseus calls a room's static
   * `onAuth` on every HTTP matchmaking request, before a room is created or a seat reserved,
   * and only there is the request in reach; `onCreate` never sees it. The route tells a
   * creation from a join. A reconnection does not come through here at all.
   *
   * It also reads the client's address key, with the same reader the limit counts by, and
   * hands it to the room as the seat's auth: a streamer room bars kicked viewers by it, and
   * the WebSocket join that follows never sees this request.
   */
  class AdmittedGameRoom extends GameRoom {
    public static override async onAuth(
      _token: string,
      _options: unknown,
      context: AuthContext,
    ): Promise<GameRoomAuth> {
      if (context.req === undefined) {
        return { addressKey: null };
      }
      if (CREATE_ROUTE.test(context.req.url ?? '')) {
        try {
          roomCreation.admit(context.req);
        } catch (error) {
          throw toRoomRefusal(error);
        }
      }
      const addressKey = roomCreation.addressKeyOf(context.req);
      // A streamer room refuses a barred address here, before a seat is reserved for it.
      const joinedRoomId = JOIN_BY_ID_ROUTE.exec(context.req.url ?? '')?.[1];
      if (joinedRoomId !== undefined) {
        const room = matchMaker.getLocalRoomById(joinedRoomId);
        if (room instanceof GameRoom && room.isAddressBarred(addressKey)) {
          throw toRoomRefusal(new BarredFromRoomError());
        }
      }
      return { addressKey };
    }
  }

  return config({
    initializeGameServer: (gameServer) => {
      const serverOptions: GameRoomServerOptions = {
        playlistImportSource,
        randomSource,
        reconnectionWindowSeconds,
      };
      gameServer.define('game', AdmittedGameRoom, serverOptions);
    },
    initializeExpress: (application) => {
      // The container healthcheck reads this: the process is up and serving.
      application.get('/health', (_request, response) => {
        response.json({ status: 'ok' });
      });
    },
  });
}
