import type { IRandomSource } from '@tubeguessr/core/games/contracts';
import type { GameSettings } from '@tubeguessr/core/games/types';
import type { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import type { GameRoomState } from '../../rooms/state/GameRoomState';
import type { IRoundClock } from '../IRoundClock';
import type { IRoundMessenger } from '../IRoundMessenger';

/** What a {@link RoundController} is built from. */
export interface RoundControllerOptions {
  /** The room's synced state; the controller writes the phase, round, deadline, lock-ins and scores. */
  state: GameRoomState;
  /** The settings the room was created with, already validated. */
  settings: GameSettings;
  /** The playlist's videos: the rounds are picked from them and guesses checked against them. */
  videos: readonly PlaylistVideo[];
  /** Where the round picks draw their chance from. */
  random: IRandomSource;
  /** The time the rounds run on. */
  clock: IRoundClock;
  /** How messages reach the players. */
  messenger: IRoundMessenger;
}
