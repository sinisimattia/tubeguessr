/**
 * Why a room refused a guess; a code the receiver maps to its own text. The player is not
 * locked in and may guess again.
 */
export enum GuessRejectionReason {
  /** The guess was not an object with the fields the game's mode needs. */
  InvalidGuess = 'invalid_guess',
  /** Regular mode: the video is not in the room's playlist. */
  UnknownVideo = 'unknown_video',
  /** Guess-the-channel mode: no video in the room's playlist comes from that channel. */
  UnknownChannel = 'unknown_channel',
}
