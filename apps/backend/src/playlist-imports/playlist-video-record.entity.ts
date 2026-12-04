import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

/**
 * The `playlist_videos` row: one playable video of a {@link PlaylistImportRecord}.
 *
 * `position` keeps playlist order, which the shared conformance suite asserts
 * on read-back. `(import_id, video_id)` is unique because round picking needs
 * distinct video IDs and YouTube playlists can list one video twice; the
 * service keeps the first occurrence.
 *
 * The foreign key to `playlist_imports` is `ON DELETE CASCADE`, so a sweep of
 * expired imports takes their videos with them. It points at no other table.
 */
@Entity('playlist_videos')
@Unique('uq_playlist_videos_import_video', ['importId', 'videoId'])
@Unique('uq_playlist_videos_import_position', ['importId', 'position'])
export class PlaylistVideoRecord {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  @Column({ name: 'import_id', type: 'uuid' })
  importId!: string;

  /** Zero-based place in the playlist among the stored (playable) videos. */
  @Column({ name: 'position', type: 'integer' })
  position!: number;

  @Column({ name: 'video_id', type: 'text' })
  videoId!: string;

  @Column({ name: 'title', type: 'text' })
  title!: string;

  @Column({ name: 'channel_id', type: 'text' })
  channelId!: string;

  @Column({ name: 'channel_title', type: 'text' })
  channelTitle!: string;

  @Column({ name: 'thumbnail_url', type: 'text' })
  thumbnailUrl!: string;

  @Column({ name: 'made_for_kids', type: 'boolean' })
  madeForKids!: boolean;
}
