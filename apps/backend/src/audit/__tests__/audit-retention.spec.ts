import { Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { AUDIT_RETENTION_PURGE_INTERVAL_MS, AuditRetention } from '../audit-retention';

/** A data source whose only member is the `query` the retention job calls. */
function dataSourceAnswering(answer: () => Promise<unknown>): {
  source: DataSource;
  query: jest.Mock;
} {
  const query = jest.fn(answer);
  return { source: { query } as unknown as DataSource, query };
}

describe('AuditRetention', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('purges through the database function, which alone decides what is old enough', async () => {
    const { source, query } = dataSourceAnswering(async () => [{ purged: 3 }]);

    await expect(new AuditRetention(source).purgeExpired()).resolves.toBe(3);
    expect(query).toHaveBeenCalledWith('SELECT purge_expired_audit_entries() AS purged');
  });

  it('purges once at start-up, then on every interval', async () => {
    jest.useFakeTimers();
    const { source, query } = dataSourceAnswering(async () => [{ purged: 0 }]);
    const retention = new AuditRetention(source);

    retention.onModuleInit();
    expect(query).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(AUDIT_RETENTION_PURGE_INTERVAL_MS);
    expect(query).toHaveBeenCalledTimes(2);

    retention.onModuleDestroy();
    jest.advanceTimersByTime(AUDIT_RETENTION_PURGE_INTERVAL_MS);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('logs a failed purge and does not stop the application starting', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { source } = dataSourceAnswering(async () => Promise.reject(new Error('database unavailable')));
    const retention = new AuditRetention(source);

    expect(() => retention.onModuleInit()).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));

    expect(error).toHaveBeenCalledWith('Purging expired audit entries failed', expect.any(Error));
    retention.onModuleDestroy();
  });
});
