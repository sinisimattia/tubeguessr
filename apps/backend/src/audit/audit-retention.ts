import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

/** How often expired audit entries are purged: hourly. */
export const AUDIT_RETENTION_PURGE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Deletes audit entries past the retention period: 90 days (ADR-0016).
 *
 * The application role cannot delete from `audit_entries` (ADR-0009), so this does not
 * try. It calls `purge_expired_audit_entries()`, which the `AuditRetention1796400000000`
 * migration creates as the schema owner. The 90 days are written in that function, not
 * here: nothing this process sends can make it delete a younger entry.
 *
 * Runs once at start-up and hourly, on an unreferenced timer, like the playlist import
 * purge. A failure only logs: a database that is briefly unavailable must not stop the
 * application booting, and the next run catches up.
 */
@Injectable()
export class AuditRetention implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuditRetention.name);

  private purgeTimer: NodeJS.Timeout | undefined;

  public constructor(private readonly dataSource: DataSource) {}

  /** Purges once now, then hourly. */
  public onModuleInit(): void {
    const purge = (): void => {
      this.purgeExpired().catch((error: unknown) => {
        this.logger.error('Purging expired audit entries failed', error);
      });
    };
    purge();
    this.purgeTimer = setInterval(purge, AUDIT_RETENTION_PURGE_INTERVAL_MS);
    this.purgeTimer.unref();
  }

  /** Stops the hourly purge. */
  public onModuleDestroy(): void {
    if (this.purgeTimer !== undefined) clearInterval(this.purgeTimer);
  }

  /**
   * Deletes every entry older than the retention period.
   *
   * @returns how many entries were deleted
   */
  public async purgeExpired(): Promise<number> {
    const rows: { purged: number }[] = await this.dataSource.query(
      'SELECT purge_expired_audit_entries() AS purged',
    );
    return rows[0]?.purged ?? 0;
  }
}
