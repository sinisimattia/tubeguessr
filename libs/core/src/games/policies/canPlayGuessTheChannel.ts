/**
 * Whether a playlist can be played in guess-the-channel mode.
 *
 * The mode asks which channel a video came from, so it needs at least two channels to
 * choose between. {@link validateGameSettings} refuses the mode without them; a screen
 * asks this to offer or withhold the choice, so the rule is written once.
 *
 * @param playlist - how many distinct channels the playlist has
 * @returns `true` when there are at least two
 */
export function canPlayGuessTheChannel(playlist: { channelCount: number }): boolean {
  return playlist.channelCount >= 2;
}
