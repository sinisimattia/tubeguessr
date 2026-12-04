import { DomainError } from '@tubeguessr/core/shared/errors';
import {
  InvalidPlaylistLinkError,
  PlaylistHasNoPlayableVideosError,
  PlaylistImportDailyLimitReachedError,
  PlaylistImportNotFoundError,
  PlaylistNotFoundOrPrivateError,
} from '@tubeguessr/core/playlists/errors';

describe('playlists errors', () => {
  it('are all DomainErrors, and none is the base class', () => {
    const errors = [
      new PlaylistImportNotFoundError('imp-1'),
      new InvalidPlaylistLinkError('nope'),
      new PlaylistHasNoPlayableVideosError('PL1'),
      new PlaylistNotFoundOrPrivateError('PL1'),
      new PlaylistImportDailyLimitReachedError(400),
    ];
    for (const error of errors) {
      expect(error).toBeInstanceOf(DomainError);
      expect(error.constructor).not.toBe(DomainError);
    }
  });

  it('name what they were about', () => {
    expect(new PlaylistImportNotFoundError('imp-1').message).toContain('imp-1');
    expect(new InvalidPlaylistLinkError('nope').message).toContain('nope');
    expect(new PlaylistHasNoPlayableVideosError('PL1').message).toContain('PL1');
    expect(new PlaylistImportDailyLimitReachedError(400).message).toContain('400');
  });
});
