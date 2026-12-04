import { PlaylistHasNoPlayableVideosError } from '../errors/PlaylistHasNoPlayableVideosError';
import type { PlaylistImportId } from '../types/PlaylistImportId';
import type { PlaylistImportJSON } from '../types/PlaylistImportJSON';
import type { PlaylistImportProps } from '../types/PlaylistImportProps';
import { PlaylistVideo } from './PlaylistVideo';

/**
 * A snapshot of one YouTube playlist, fetched once through the backend and cached.
 *
 * The invariant is that an import holds at least one video: an import that would be
 * empty is an error, not an empty import, so the constructor throws
 * {@link PlaylistHasNoPlayableVideosError}. Expiry is not enforced here — an entity
 * has no clock — but by the store that serves it: past `expiresAt` an import reads as
 * not found.
 */
export class PlaylistImport {
  /** The import's identifier. */
  readonly id: PlaylistImportId;
  /** The YouTube playlist ID the import came from. */
  readonly sourcePlaylistId: string;
  /** When the import was fetched (UTC). */
  readonly createdAt: Date;
  /** `createdAt` plus 30 days (UTC); YouTube's cap on caching unauthenticated API data. */
  readonly expiresAt: Date;
  /** The playable videos only; never empty. */
  readonly videos: readonly PlaylistVideo[];

  /**
   * @param props - the facts that make up an import
   * @throws {PlaylistHasNoPlayableVideosError} when `props.videos` is empty
   */
  constructor(props: PlaylistImportProps) {
    if (props.videos.length < 1) {
      throw new PlaylistHasNoPlayableVideosError(props.sourcePlaylistId);
    }
    this.id = props.id;
    this.sourcePlaylistId = props.sourcePlaylistId;
    this.createdAt = props.createdAt;
    this.expiresAt = props.expiresAt;
    this.videos = Object.freeze([...props.videos]);
  }

  /** How many distinct channels the videos come from; guess-the-channel needs at least two. */
  get channelCount(): number {
    return new Set(this.videos.map((video) => video.channelId)).size;
  }

  /** The wire shape: the instants as ISO-8601 strings. */
  toJSON(): PlaylistImportJSON {
    return {
      id: this.id,
      sourcePlaylistId: this.sourcePlaylistId,
      createdAt: this.createdAt.toISOString(),
      expiresAt: this.expiresAt.toISOString(),
      videos: this.videos.map((video) => video.toJSON()),
    };
  }

  /**
   * Rebuilds an import from its wire shape, reviving the instants and the videos.
   *
   * @param json - an import as it crosses a serialization boundary
   * @returns the same import as a real entity
   * @throws {PlaylistHasNoPlayableVideosError} when the payload holds no videos
   */
  static fromJSON(json: PlaylistImportJSON): PlaylistImport {
    return new PlaylistImport({
      id: json.id,
      sourcePlaylistId: json.sourcePlaylistId,
      createdAt: new Date(json.createdAt),
      expiresAt: new Date(json.expiresAt),
      videos: json.videos.map((video) => PlaylistVideo.fromJSON(video)),
    });
  }
}
