import type { IRandomSource } from '@tubeguessr/core/games/contracts';
import type { IPlaylistImportSource } from '../../playlists/IPlaylistImportSource';

/**
 * What the server hands every `game` room when it is defined.
 *
 * Colyseus merges these over whatever a client sends, so a client cannot replace them.
 */
export interface GameRoomServerOptions {
  /** Where the room reads its playlist import from. */
  playlistImportSource: IPlaylistImportSource;
  /** Where the room draws the chance that picks its rounds. */
  randomSource: IRandomSource;
  /** How long a player whose connection dropped may come back as themselves, in seconds. */
  reconnectionWindowSeconds: number;
}
