/**
 * @file pool.ts
 * @brief Factory for PostgreSQL connection pools.
 */
import pg from 'pg';
import type { Pool, PoolConfig } from 'pg';

/**
 * @brief Creates a PostgreSQL connection pool.
 * @param connectionString PostgreSQL connection string (`postgres://...`).
 * @param options Extra pool options (overrides the defaults below).
 * @returns A new connection pool. The caller owns it and must call `end()`.
 */
export function createPool(
  connectionString: string,
  options: Omit<PoolConfig, 'connectionString'> = {},
): Pool {
  return new pg.Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ...options,
  });
}
