/**
 * What a player is asked to guess in a round.
 *
 * Chosen by the host before the game starts; it applies to every round of that game.
 */
export enum GameMode {
  /** The player guesses the video, picked through search. */
  Regular = 'regular',
  /** The player guesses the channel only. Unavailable on single-channel playlists. */
  GuessTheChannel = 'guess_the_channel',
}
