# ADR-0016: Audit Entries Are Kept for 90 Days

- **Status:** Accepted
- **Date:** 2026-12-04
- **Amends:** [ADR-0009](0009-two-database-roles.md)

## Context

[ADR-0009](0009-two-database-roles.md) makes the audit log append-only for the application:
its role has no `UPDATE` or `DELETE` on `audit_entries`, so nothing is ever removed. That is
right for the log's purpose, and wrong for one thing tubeguessr writes into it. Every time a
visitor hits the playlist import limit, an entry is written holding a digest of their IP
address. Players have no accounts, so these entries are about anonymous visitors, and an IP
digest can be checked against a guessed address. Keeping them forever can't be justified,
and the privacy page has to say how long they last.

Deleting needs a route the application can take. Granting it `DELETE` would undo ADR-0009
for every entry, the ones written a minute ago included.

## Decision

**Audit entries are kept for 90 days, then deleted. The only way the application deletes
one is a database function that removes nothing younger than that.**

- `purge_expired_audit_entries()` is created by a migration, as the schema owner, with
  `SECURITY DEFINER`: it runs with the owner's rights, whoever calls it. It deletes entries
  whose `occurred_at` is more than 90 days ago and returns how many.
- The 90 days are written into the function body. The function takes no argument, so the
  caller cannot ask for a shorter period. A change to the period is a new migration.
- It pins `search_path` and qualifies the table, so a caller cannot redirect it to an
  object of its own.
- The backend's `AuditRetention` calls it at start-up and hourly.

90 days because that is long enough to investigate abuse after the fact. Rate-limit entries
are about the last hour, and account events about the last few weeks.

## Consequences

- ADR-0009's guarantee narrows from "the application never removes an entry" to "the
  application never removes an entry younger than 90 days, and never changes one". Every
  other rule in ADR-0009 stands: no foreign key on `audit_entries`, no `TRUNCATE`, re-issue
  the revoke if the table is rebuilt, and never connect as the owner.
- `EXECUTE` is granted to `PUBLIC`, Postgres's default for a new function. Any role in the
  database can run the purge, and it can only do what the retention period already does.
- An entry that matters past 90 days, evidence in a dispute for example, has to be copied
  out before then. Nothing here keeps it longer.
- Verified against Postgres 16 as the application role: `DELETE FROM audit_entries` is
  refused, the function removes an entry dated 91 days back, and it keeps one dated 89 days
  back.
