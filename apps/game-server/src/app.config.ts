import config from '@colyseus/tools';
import type { ConfigOptions } from '@colyseus/tools';
import type { IRandomSource } from '@tubeguessr/core/games/contracts';
import type { IPlaylistImportSource } from './playlists/IPlaylistImportSource';
import { GameRoom } from './rooms/GameRoom';
import { MathRandomSource } from './rounds/MathRandomSource';
import type { GameRoomServerOptions } from './rooms/types/GameRoomServerOptions';

/**
 * Describes the game server: which rooms exist and what they are given.
 *
 * @param playlistImportSource - where `game` rooms read playlist imports from
 * @param randomSource - where `game` rooms draw the chance that picks their rounds;
 * `Math.random` unless a test needs the picks to be known
 * @returns the configuration `listen` starts, and the test server boots
 */
export function createGameServerConfiguration(
  playlistImportSource: IPlaylistImportSource,
  randomSource: IRandomSource = new MathRandomSource(),
): ConfigOptions {
  return config({
    initializeGameServer: (gameServer) => {
      const serverOptions: GameRoomServerOptions = { playlistImportSource, randomSource };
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
