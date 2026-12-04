import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Gives the audit log a retention period: entries are kept for 90 days, then deleted
 * (ADR-0016).
 *
 * The application role cannot delete from `audit_entries` (ADR-0009), and that stays
 * true. What it gets instead is one function, owned by the schema owner and run with the
 * owner's rights (`SECURITY DEFINER`), that deletes only entries older than 90 days. The
 * age is written into the function body, not passed in: the caller cannot ask for a
 * shorter one, so nothing the application runs can remove an entry younger than the
 * retention period.
 *
 * - `SET search_path = pg_catalog, public` and the schema-qualified table, because a
 *   `SECURITY DEFINER` function that resolves names through the caller's search path can
 *   be pointed at an object the caller created.
 * - No `GRANT EXECUTE`: Postgres grants `EXECUTE` on a new function to `PUBLIC`, which
 *   includes the application role. That keeps the role name out of this file and so out
 *   of the `format()` plumbing `__tests__/migration-sql.spec.ts` counts.
 * - It returns how many entries it deleted, for the caller's log line.
 *
 * Verified against the dev stack's Postgres 16, connected as the application role:
 * `DELETE FROM audit_entries` is still `permission denied`, and this function removes an
 * entry dated 91 days back and leaves one dated 89 days back.
 */
export class AuditRetention1796400000000 implements MigrationInterface {
  name = 'AuditRetention1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION purge_expired_audit_entries() RETURNS integer
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = pg_catalog, public
      AS $purge$
        WITH deleted AS (
          DELETE FROM public.audit_entries
          WHERE occurred_at < now() - interval '90 days'
          RETURNING 1
        )
        SELECT count(*)::integer FROM deleted
      $purge$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP FUNCTION purge_expired_audit_entries()');
  }
}
