import { GameRefusalReason, GameServerErrorCode } from '~/types';

/**
 * The domain error names the game server sends as a refusal's message, and what each means
 * to a person.
 *
 * Literals rather than `SomeError.name`: the server's names come from classes running
 * unminified under Node, while a class bundled into this webapp may be renamed by the
 * minifier and would then never match. `utils/__tests__/gameRefusalReason.spec.ts` pins each
 * literal against the real core class, which is the check a literal cannot make of itself.
 * `InvalidNicknameError` and `BarredFromRoomError` belong to the game server, not to core, so
 * there is nothing to pin them against but the server's own table.
 */
const REASON_BY_ERROR_NAME: Readonly<Record<string, GameRefusalReason>> = {
  PlaylistImportNotFoundError: GameRefusalReason.ImportNotFound,
  InvalidGameSettingsError: GameRefusalReason.InvalidSettings,
  NotEnoughVideosError: GameRefusalReason.NotEnoughVideos,
  ChannelModeNeedsSeveralChannelsError: GameRefusalReason.ChannelModeNeedsSeveralChannels,
  InvalidNicknameError: GameRefusalReason.InvalidNickname,
  TooManyRoomsError: GameRefusalReason.TooManyRooms,
  BarredFromRoomError: GameRefusalReason.Barred,
};

/**
 * Reads what a game-server refusal means.
 *
 * The message is tried first, because it names the exact refusal and several share one
 * numeric code (`4422` covers settings, playlist size, channel mode and nickname). A name
 * this webapp does not know falls back to the code, which groups them by kind. Joining by id
 * can also be refused by Colyseus itself, before the room is asked, and that refusal is read
 * from Colyseus's message. A failure
 * with no numeric code at all never reached the server's own refusal path: the socket or the
 * matchmaking request failed, and the honest reading is that the server is not there.
 *
 * @param code - the refusal's numeric code, or `undefined` when it carried none
 * @param message - the refusal's message, which the server sets to the domain error's name
 * @returns the reason to tell the person
 */
export function toGameRefusalReason(code: number | undefined, message: string): GameRefusalReason {
  if (code === undefined) return GameRefusalReason.Unavailable;
  const named = REASON_BY_ERROR_NAME[message];
  if (named !== undefined) return named;
  switch (code) {
    case GameServerErrorCode.ImportNotFound:
      return GameRefusalReason.ImportNotFound;
    case GameServerErrorCode.Refused:
      return GameRefusalReason.InvalidSettings;
    case GameServerErrorCode.TooManyRooms:
      return GameRefusalReason.TooManyRooms;
    case GameServerErrorCode.Barred:
      return GameRefusalReason.Barred;
    case GameServerErrorCode.Unavailable:
      return GameRefusalReason.Unavailable;
    case GameServerErrorCode.RoomUnavailable:
      // Colyseus's wording, not the game server's: `room "<id>" is locked` is a room at its
      // player limit; "not found" and "has been disposed" are both a room that is gone.
      return /is locked/.test(message) ? GameRefusalReason.RoomFull : GameRefusalReason.RoomNotFound;
    default:
      return GameRefusalReason.Unexpected;
  }
}
