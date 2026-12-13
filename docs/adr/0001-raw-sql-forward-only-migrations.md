# ADR 0001: Raw SQL with a custom forward-only migration runner

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

The project relies on PostgreSQL-specific features (composite covering
indexes, partial unique indexes, BRIN, `percentile_cont`). ORMs abstract
these away or force raw SQL anyway, and generated migrations hide the schema.

## Decision

- Write the schema as hand-written, versioned `.sql` files (`NNNN_name.sql`).
- Apply them with a small in-house runner (`@uptime/db`) that:
  - takes a PostgreSQL advisory lock, so concurrent deploys cannot race;
  - wraps each migration in a transaction (opt-out for `CONCURRENTLY`);
  - stores a SHA-256 checksum and refuses edited or out-of-order migrations.
- Migrations are **forward-only**: a mistake is fixed with a new migration.

## Consequences

- The SQL is fully visible and reviewable, and the runner has no magic.
- Behaviour is deterministic across environments.
- No automatic rollbacks: reverting means writing a new migration, which is
  also what you would do in production.
- The runner must be maintained and tested by us.
