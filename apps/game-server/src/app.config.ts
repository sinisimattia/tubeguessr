import config from '@colyseus/tools';
import type { ConfigOptions } from '@colyseus/tools';
import type { IPlaylistImportSource } from './playlists/IPlaylistImportSource';
import { GameRoom } from './rooms/GameRoom';
import type { GameRoomServerOptions } from './rooms/types/GameRoomServerOptions';

/**
 * Describes the game server: which rooms exist and what they are given.
 *
 * @param playlistImportSource - where `game` rooms read playlist imports from
 * @returns the configuration `listen` starts, and the test server boots
 */
export function createGameServerConfiguration(
  playlistImportSource: IPlaylistImportSource,
): ConfigOptions {
  return config({
    initializeGameServer: (gameServer) => {
      const serverOptions: GameRoomServerOptions = { playlistImportSource };
      gameServer.define('game', GameRoom, serverOptions);
    },
    initializeExpress: (application) => {
      // The container healthcheck reads this: the process is up and serving.
      application.get('/health', (_request, response) => {
        response.json({ status: 'ok' });
      });
    },
  });
}
