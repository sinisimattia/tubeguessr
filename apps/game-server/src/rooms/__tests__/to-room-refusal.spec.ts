import { logger } from '@colyseus/core';
import { PlaylistImportSourceUnavailableError } from '../../playlists/errors/PlaylistImportSourceUnavailableError';
import { BarredFromRoomError } from '../errors/BarredFromRoomError';
import { toRoomRefusal } from '../toRoomRefusal';

describe('toRoomRefusal', () => {
  afterEach(() => jest.restoreAllMocks());

  it('logs the original error before hiding it behind an unexpected-error code', () => {
    const error = spyOnError();
    const original = new Error('database exploded');

    expect(toRoomRefusal(original).message).toBe('UnexpectedError');
    expect(error).toHaveBeenCalledWith(expect.anything(), original);
  });

  it('logs why the playlist import source was unavailable', () => {
    const error = spyOnError();
    const original = new PlaylistImportSourceUnavailableError('connect ECONNREFUSED');

    expect(toRoomRefusal(original).message).toBe('PlaylistImportSourceUnavailableError');
    expect(error).toHaveBeenCalledWith(expect.anything(), original);
    expect(original.reason).toBe('connect ECONNREFUSED');
  });

  it('refuses a barred address as forbidden, by the error\'s name', () => {
    const refusal = toRoomRefusal(new BarredFromRoomError());

    expect(refusal.code).toBe(4403);
    expect(refusal.message).toBe('BarredFromRoomError');
  });

  function spyOnError(): jest.SpyInstance {
    return jest.spyOn(logger, 'error').mockImplementation(() => logger);
  }
});
