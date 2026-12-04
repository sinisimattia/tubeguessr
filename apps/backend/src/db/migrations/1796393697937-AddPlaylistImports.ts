import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `playlist_imports` and `playlist_videos`: a 30-day snapshot of a YouTube
 * playlist's playable videos, written by `POST /playlist-imports` and read by id.
 *
 * Runs as the schema owner, after `AppRoleAndDefaultPrivileges1758000000000`, so
 * both tables are readable and writable by the application role with no `GRANT`
 * here.
 *
 * ## Generated, then trimmed
 *
 * `migration:generate` produced the four statements that create these tables and
 * their indexes, and also ~60 statements of drift against the earlier,
 * hand-written migrations: it drops every existing foreign key, every column
 * `DEFAULT now()` and every `COMMENT ON COLUMN`, because the records declare none
 * of them. Applied, those would silently remove the foreign keys and the
 * documentation of the identity and organization tables. They are not part of
 * this change and are not here.
 *
 * ## The foreign key is hand-written, and the only one
 *
 * No separate index on `import_id`: the unique constraints that lead with it serve every lookup by import.
 *
 * `playlist_videos.import_id` references `playlist_imports` with `ON DELETE
 * CASCADE`, so deleting an expired import takes its videos with it. The records
 * declare no relation (as no other record here does), so the generator cannot
 * emit it. **Nothing references `audit_entries`** (ADR-0009) and nothing
 * references `users`: an import is anonymous.
 */
export class AddPlaylistImports1796393697937 implements MigrationInterface {
  public name = 'AddPlaylistImports1796393697937';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "playlist_imports" ("id" uuid NOT NULL, "source_playlist_id" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_03bed482abbfc5fd5a2d0421a8d" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "ix_playlist_imports_expires_at" ON "playlist_imports" ("expires_at") `);
    await queryRunner.query(`CREATE TABLE "playlist_videos" ("id" uuid NOT NULL, "import_id" uuid NOT NULL, "position" integer NOT NULL, "video_id" text NOT NULL, "title" text NOT NULL, "channel_id" text NOT NULL, "channel_title" text NOT NULL, "thumbnail_url" text NOT NULL, "made_for_kids" boolean NOT NULL, CONSTRAINT "uq_playlist_videos_import_position" UNIQUE ("import_id", "position"), CONSTRAINT "uq_playlist_videos_import_video" UNIQUE ("import_id", "video_id"), CONSTRAINT "PK_b278f3df494d22d32012502e5a9" PRIMARY KEY ("id"))`);
    await queryRunner.query(`ALTER TABLE "playlist_videos" ADD CONSTRAINT "playlist_videos_import_id_fkey" FOREIGN KEY ("import_id") REFERENCES "playlist_imports"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "playlist_videos" DROP CONSTRAINT "playlist_videos_import_id_fkey"`);
    await queryRunner.query(`DROP TABLE "playlist_videos"`);
    await queryRunner.query(`DROP INDEX "public"."ix_playlist_imports_expires_at"`);
    await queryRunner.query(`DROP TABLE "playlist_imports"`);
  }
}
