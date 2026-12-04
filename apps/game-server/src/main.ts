import { listen } from '@colyseus/tools';
import { RoomCreationAdmission } from './admission/RoomCreationAdmission';
import { createGameServerConfiguration } from './app.config';
import { readGameServerConfiguration } from './config/readGameServerConfiguration';
import { HttpPlaylistImportSource } from './playlists/HttpPlaylistImportSource';

const { port, backendInternalUrl, roomCreation } = readGameServerConfiguration();

listen(
  createGameServerConfiguration(
    new HttpPlaylistImportSource(backendInternalUrl),
    undefined,
    undefined,
    new RoomCreationAdmission(roomCreation),
  ),
  port,
)
  .then(() => {
    console.log(`game-server listening on ${port}`);
  })
  .catch((error: unknown) => {
    console.error('game-server failed to start', error);
    process.exit(1);
  });
