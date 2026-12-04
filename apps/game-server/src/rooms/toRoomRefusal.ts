import { ServerError, logger } from '@colyseus/core';
import {
  ChannelModeNeedsSeveralChannelsError,
  InvalidGameSettingsError,
  NotEnoughVideosError,
} from '@tubeguessr/core/games/errors';
import { PlaylistImportNotFoundError } from '@tubeguessr/core/playlists/errors';
import { TooManyRoomsError } from '../admission/RoomCreationAdmission';
import { InvalidNicknameError } from '../players/errors/InvalidNicknameError';
import { PlaylistImportSourceUnavailableError } from '../playlists/errors/PlaylistImportSourceUnavailableError';
import { BarredFromRoomError } from './errors/BarredFromRoomError';

/** The code a client reads when anything unforeseen refuses a request. */
const UNEXPECTED_FAILURE_NAME = 'UnexpectedError';

const FORBIDDEN = 4403;
const NOT_FOUND = 4404;
const REFUSED = 4422;
const TOO_MANY = 4429;
const UNAVAILABLE = 4503;
const UNEXPECTED = 4500;

/**
 * Turns a failure into the error a client receives, so a refusal never crashes the room.
 *
 * The message is the domain error's class name: a code the client maps to its own text,
 * never a sentence to show. The numeric code groups the names by kind.
 *
 * @param error - whatever was thrown while creating the room or admitting a player
 * @returns a `ServerError` for the caller to throw
 */
export function toRoomRefusal(error: unknown): ServerError {
  if (error instanceof ServerError) {
    return error;
  }
  if (error instanceof PlaylistImportNotFoundError) {
    return new ServerError(NOT_FOUND, error.name);
  }
  if (
    error instanceof InvalidGameSettingsError
    || error instanceof NotEnoughVideosError
    || error instanceof ChannelModeNeedsSeveralChannelsError
    || error instanceof InvalidNicknameError
  ) {
    return new ServerError(REFUSED, error.name);
  }
  if (error instanceof BarredFromRoomError) {
    return new ServerError(FORBIDDEN, error.name);
  }
  if (error instanceof TooManyRoomsError) {
    return new ServerError(TOO_MANY, error.name);
  }
  if (error instanceof PlaylistImportSourceUnavailableError) {
    logger.error('Playlist import source unavailable: %s', error);
    return new ServerError(UNAVAILABLE, error.name);
  }
  logger.error('Unexpected failure refused a request: %s', error);
  return new ServerError(UNEXPECTED, UNEXPECTED_FAILURE_NAME);
}
