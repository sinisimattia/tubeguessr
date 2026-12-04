import { describe, expect, it } from 'vitest';
import {
  ChannelModeNeedsSeveralChannelsError,
  InvalidGameSettingsError,
  NotEnoughVideosError,
} from '@tubeguessr/core/games/errors';
import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import { GameRefusalReason, GameServerErrorCode } from '~/types';
import { toGameRefusalReason } from '../gameRefusalReason';

/**
 * The game server answers a refusal with a numeric code and the domain error's class
 * name as the message. The names this webapp reads are written out as literals, because a
 * production bundle may rename a class and `Class.name` would then stop matching what the
 * server sent. These specs pin each literal against core's real class, which is the half a
 * literal cannot check for itself.
 */
describe('toGameRefusalReason', () => {
  it('reads the names core\'s own error classes carry', () => {
    expect(toGameRefusalReason(GameServerErrorCode.ImportNotFound, new PlaylistImportNotFoundError('x').name))
      .toBe(GameRefusalReason.ImportNotFound);
    const invalidSettings = new InvalidGameSettingsError('roundCount', 'r');
    expect(toGameRefusalReason(GameServerErrorCode.Refused, invalidSettings.name))
      .toBe(GameRefusalReason.InvalidSettings);
    expect(toGameRefusalReason(GameServerErrorCode.Refused, new NotEnoughVideosError(1, 2).name))
      .toBe(GameRefusalReason.NotEnoughVideos);
    const channelMode = new ChannelModeNeedsSeveralChannelsError();
    expect(toGameRefusalReason(GameServerErrorCode.Refused, channelMode.name))
      .toBe(GameRefusalReason.ChannelModeNeedsSeveralChannels);
  });

  it('reads the nickname refusal, which the game server owns', () => {
    expect(toGameRefusalReason(GameServerErrorCode.Refused, 'InvalidNicknameError'))
      .toBe(GameRefusalReason.InvalidNickname);
  });

  it('reads a join from an address the host removed, by name and by number', () => {
    // `BarredFromRoomError` is the game server's, like the nickname refusal.
    expect(toGameRefusalReason(GameServerErrorCode.Barred, 'BarredFromRoomError'))
      .toBe(GameRefusalReason.Barred);
    expect(toGameRefusalReason(GameServerErrorCode.Barred, 'SomethingElse'))
      .toBe(GameRefusalReason.Barred);
  });

  it('reads too many rooms from one address, by name and by number', () => {
    expect(toGameRefusalReason(GameServerErrorCode.TooManyRooms, 'TooManyRoomsError'))
      .toBe(GameRefusalReason.TooManyRooms);
    expect(toGameRefusalReason(GameServerErrorCode.TooManyRooms, 'SomethingElse'))
      .toBe(GameRefusalReason.TooManyRooms);
  });

  it('maps the unavailable and unexpected codes by number', () => {
    expect(toGameRefusalReason(GameServerErrorCode.Unavailable, 'PlaylistImportSourceUnavailableError'))
      .toBe(GameRefusalReason.Unavailable);
    expect(toGameRefusalReason(GameServerErrorCode.Unexpected, 'UnexpectedError'))
      .toBe(GameRefusalReason.Unexpected);
  });

  it('falls back to the code when the name is one it does not know', () => {
    expect(toGameRefusalReason(GameServerErrorCode.ImportNotFound, 'SomethingNew'))
      .toBe(GameRefusalReason.ImportNotFound);
    expect(toGameRefusalReason(GameServerErrorCode.Refused, 'SomethingNew'))
      .toBe(GameRefusalReason.InvalidSettings);
  });

  it('reads a full room, which Colyseus reports as locked', () => {
    // Colyseus's own wording (`MatchMaker.joinById`): a room at `maxClients` is locked.
    expect(toGameRefusalReason(GameServerErrorCode.RoomUnavailable, 'room "abc" is locked'))
      .toBe(GameRefusalReason.RoomFull);
  });

  it('reads a room that does not exist, or no longer does, as not found', () => {
    expect(toGameRefusalReason(GameServerErrorCode.RoomUnavailable, 'room "abc" not found'))
      .toBe(GameRefusalReason.RoomNotFound);
    expect(toGameRefusalReason(GameServerErrorCode.RoomUnavailable, 'room "abc" has been disposed.'))
      .toBe(GameRefusalReason.RoomNotFound);
  });

  it('treats a refusal with no code the server uses as unexpected', () => {
    expect(toGameRefusalReason(500, 'whatever')).toBe(GameRefusalReason.Unexpected);
  });

  it('treats no code at all as an unreachable server', () => {
    expect(toGameRefusalReason(undefined, 'Failed to fetch')).toBe(GameRefusalReason.Unavailable);
  });
});
