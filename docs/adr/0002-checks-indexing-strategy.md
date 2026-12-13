# ADR 0002: Indexing strategy for the `checks` table

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

`checks` grows without bound (one row per monitor per interval). The hot
queries are: latest checks of a monitor, uptime % and p95 latency of a
monitor over a time window, and deleting rows older than the retention period.

## Decision

1. Composite covering index
   `(monitor_id, checked_at DESC) INCLUDE (is_up, response_time_ms)`.
   Equality on the first column plus a range on the second matches every
   analytics query. Thanks to `INCLUDE`, they can be answered with
   **index-only scans**, without touching the heap.
2. **BRIN** index on `checked_at` for retention deletes: a few KB instead of
   a full B-tree, effective because inserts are chronological.
3. `BIGINT IDENTITY` primary key, compact for a high-volume table.

## Consequences

-  Analytics cost scales with the size of the window, not with the table.
-  Each insert maintains two extra indexes (acceptable for this write rate).
-  Future work: time-based partitioning of `checks` if volume requires it.
