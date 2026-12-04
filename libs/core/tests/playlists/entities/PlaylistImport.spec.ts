import { PlaylistImport, PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import { PlaylistHasNoPlayableVideosError } from '@tubeguessr/core/playlists/errors';
import {
  makePlaylistImportJSON,
  makePlaylistVideoJSON,
} from '@tubeguessr/core/playlists/testing';

describe('PlaylistVideo', () => {
  it('round-trips through its wire shape', () => {
    const json = makePlaylistVideoJSON({ madeForKids: true });
    expect(PlaylistVideo.fromJSON(json).toJSON()).toEqual(json);
  });
});

describe('PlaylistImport', () => {
  it('rehydrates dates and videos from the wire shape', () => {
    const entity = PlaylistImport.fromJSON(makePlaylistImportJSON());
    expect(entity.createdAt).toBeInstanceOf(Date);
    expect(entity.expiresAt).toBeInstanceOf(Date);
    expect(entity.expiresAt.toISOString()).toBe('2026-01-31T00:00:00.000Z');
    expect(entity.videos[0]).toBeInstanceOf(PlaylistVideo);
  });

  it('round-trips through its wire shape', () => {
    const json = makePlaylistImportJSON();
    expect(PlaylistImport.fromJSON(json).toJSON()).toEqual(json);
  });

  it('refuses an import with no videos', () => {
    expect(() => PlaylistImport.fromJSON(makePlaylistImportJSON({ videos: [] }))).toThrow(
      PlaylistHasNoPlayableVideosError,
    );
  });

  it('accepts an import with exactly one video', () => {
    const entity = PlaylistImport.fromJSON(
      makePlaylistImportJSON({ videos: [makePlaylistVideoJSON()] }),
    );
    expect(entity.videos).toHaveLength(1);
  });

  describe('channelCount', () => {
    it('counts distinct channels, not videos', () => {
      const entity = PlaylistImport.fromJSON(
        makePlaylistImportJSON({
          videos: [
            makePlaylistVideoJSON({ videoId: 'v1', channelId: 'c1' }),
            makePlaylistVideoJSON({ videoId: 'v2', channelId: 'c1' }),
            makePlaylistVideoJSON({ videoId: 'v3', channelId: 'c2' }),
          ],
        }),
      );
      expect(entity.channelCount).toBe(2);
    });

    it('is one for a single-channel playlist', () => {
      const entity = PlaylistImport.fromJSON(
        makePlaylistImportJSON({
          videos: [
            makePlaylistVideoJSON({ videoId: 'v1', channelId: 'c1' }),
            makePlaylistVideoJSON({ videoId: 'v2', channelId: 'c1' }),
          ],
        }),
      );
      expect(entity.channelCount).toBe(1);
    });
  });
});
