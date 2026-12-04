/** The messages the room sends to clients during a game. */
export enum RoundServerMessage {
  /** A round begins: its number and thumbnail, and nothing else about the video. */
  RoundStart = 'round:start',
  /** The round's deadline, sent when the timer starts and again if the countdown shortens it. */
  RoundTimer = 'round:timer',
  /** A player locked in; in live visibility, with their pick for those who have locked in too. */
  GuessLocked = 'guess:locked',
  /** A guess was refused, to the player who sent it only. */
  GuessRejected = 'guess:rejected',
  /** The round is over: the answer, everyone's points and everyone's picks. */
  RoundReveal = 'round:reveal',
  /** The last round is over: the final standings. */
  GameFinished = 'game:finished',
}
