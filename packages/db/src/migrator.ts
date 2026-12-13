/**
 * @file migrator.ts
 * @brief Forward-only SQL migration engine for PostgreSQL.
 *
 * @details Migrations are plain `.sql` files named `NNNN_snake_case_name.sql`
 *          and are applied in version order. The engine guarantees that:
 *          - only one process migrates at a time (PostgreSQL advisory lock);
 *          - every migration runs atomically in its own transaction, unless it
 *            opts out with a `-- migrate:no-transaction` line (needed for
 *            statements such as `CREATE INDEX CONCURRENTLY`; such a file must
 *            then contain a single statement);
 *          - applied migrations are never edited (SHA-256 checksum check);
 *          - migrations are never applied out of order.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import type { Pool, PoolClient } from 'pg';

/** @brief Valid migration filename, e.g. `0003_create_monitors.sql`. */
const MIGRATION_FILE_PATTERN = /^(\d{4})_([a-z0-9_]+)\.sql$/;

/** @brief Valid name for a new migration (snake_case). */
const MIGRATION_NAME_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;

/** @brief Line that makes a migration run outside a transaction. */
const NO_TRANSACTION_DIRECTIVE = /^--\s*migrate:no-transaction\s*$/m;

/** @brief Application-wide key for `pg_advisory_lock` (any stable bigint works). */
const MIGRATION_LOCK_KEY = 7_242_001;

/** @brief A migration file read from disk. */
export interface MigrationFile {
  /** Zero-padded version, e.g. `0003`. */
  readonly version: string;
  /** Snake_case name, e.g. `create_monitors`. */
  readonly name: string;
  /** Original file name. */
  readonly filename: string;
  /** Raw SQL content. */
  readonly sql: string;
  /** SHA-256 of the content (line endings normalized to LF). */
  readonly checksum: string;
  /** Whether the migration is wrapped in a transaction. */
  readonly useTransaction: boolean;
}

/** @brief A migration already recorded in `schema_migrations`. */
export interface AppliedMigration {
  readonly version: string;
  readonly name: string;
  readonly checksum: string;
  readonly appliedAt: Date;
  readonly executionMs: number;
}

/** @brief One line of the `status` report. */
export interface MigrationStatusEntry {
  readonly version: string;
  readonly name: string;
  /** When it was applied, or `null` if still pending. */
  readonly appliedAt: Date | null;
}

/** @brief Options of {@link migrateUp}. */
export interface MigrateUpOptions {
  /** Directory containing the `.sql` files. */
  readonly migrationsDir: string;
  /** Callback invoked after each migration is applied. */
  readonly onApplied?: (migration: MigrationFile, executionMs: number) => void;
}

/** @brief Raw row shape of the `schema_migrations` table. */
interface SchemaMigrationRow {
  version: string;
  name: string;
  checksum: string;
  applied_at: Date;
  execution_ms: number;
}

/**
 * @brief Computes the checksum of a migration.
 * @param sql Migration content.
 * @returns Hex-encoded SHA-256. CRLF is normalized so Windows checkouts match.
 */
export function computeChecksum(sql: string): string {
  return createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
}

/**
 * @brief Reads and validates every migration file of a directory.
 * @param migrationsDir Directory containing the `.sql` files.
 * @returns Migrations sorted by version.
 * @throws Error on an invalid filename or a duplicated version.
 */
export async function readMigrationFiles(migrationsDir: string): Promise<MigrationFile[]> {
  const filenames = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  const seenVersions = new Set<string>();
  const migrations: MigrationFile[] = [];

  for (const filename of filenames) {
    const match = MIGRATION_FILE_PATTERN.exec(filename);
    const version = match?.[1];
    const name = match?.[2];

    if (version === undefined || name === undefined) {
      throw new Error(
        `Invalid migration filename "${filename}": expected NNNN_snake_case_name.sql`,
      );
    }
    if (seenVersions.has(version)) {
      throw new Error(`Duplicate migration version ${version} ("${filename}")`);
    }
    seenVersions.add(version);

    const sql = await readFile(path.join(migrationsDir, filename), 'utf8');
    migrations.push({
      version,
      name,
      filename,
      sql,
      checksum: computeChecksum(sql),
      useTransaction: !NO_TRANSACTION_DIRECTIVE.test(sql),
    });
  }

  return migrations;
}

/**
 * @brief Verifies history integrity and computes the pending migrations.
 * @param files Migrations found on disk, sorted by version.
 * @param applied Migrations recorded in the database, sorted by version.
 * @returns Migrations that still need to be applied, in order.
 * @throws Error if an applied file is missing or modified, or a pending
 *         migration is older than the latest applied one.
 */
export function planPendingMigrations(
  files: readonly MigrationFile[],
  applied: readonly AppliedMigration[],
): MigrationFile[] {
  const filesByVersion = new Map(files.map((file) => [file.version, file]));

  for (const record of applied) {
    const file = filesByVersion.get(record.version);
    if (!file) {
      throw new Error(
        `Migration ${record.version}_${record.name} was applied but its file no longer exists`,
      );
    }
    if (file.checksum !== record.checksum) {
      throw new Error(
        `Checksum mismatch for "${file.filename}": applied migrations must never be modified, create a new migration instead`,
      );
    }
  }

  const appliedVersions = new Set(applied.map((record) => record.version));
  const pending = files.filter((file) => !appliedVersions.has(file.version));
  const latestApplied = applied.at(-1)?.version;

  if (latestApplied !== undefined) {
    const outOfOrder = pending.find((file) => file.version < latestApplied);
    if (outOfOrder) {
      throw new Error(
        `Migration "${outOfOrder.filename}" is older than the latest applied version ${latestApplied}; renumber it`,
      );
    }
  }

  return pending;
}

/**
 * @brief Runs a callback while holding the global migration advisory lock.
 * @param pool Connection pool.
 * @param fn Work to execute with a dedicated client.
 * @returns Whatever `fn` returns.
 */
async function withMigrationLock<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      return await fn(client);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}

/**
 * @brief Creates the bookkeeping table if it does not exist yet.
 * @param client Database client.
 */
async function ensureMigrationsTable(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version      TEXT        PRIMARY KEY,
      name         TEXT        NOT NULL,
      checksum     CHAR(64)    NOT NULL,
      applied_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      execution_ms INTEGER     NOT NULL
    )
  `);
}

/**
 * @brief Reads the applied migrations.
 * @param client Database client.
 * @returns Applied migrations sorted by version.
 */
async function fetchAppliedMigrations(client: PoolClient): Promise<AppliedMigration[]> {
  const { rows } = await client.query<SchemaMigrationRow>(
    'SELECT version, name, checksum, applied_at, execution_ms FROM schema_migrations ORDER BY version',
  );

  return rows.map((row) => ({
    version: row.version,
    name: row.name,
    checksum: row.checksum,
    appliedAt: row.applied_at,
    executionMs: row.execution_ms,
  }));
}

/**
 * @brief Applies a single migration and records it.
 * @param client Database client.
 * @param migration Migration to apply.
 * @returns Execution time in milliseconds.
 * @throws Error wrapping the PostgreSQL error (the transaction is rolled back).
 */
async function applyMigration(client: PoolClient, migration: MigrationFile): Promise<number> {
  const startedAt = performance.now();

  if (migration.useTransaction) {
    await client.query('BEGIN');
  }

  try {
    await client.query(migration.sql);
    const executionMs = Math.round(performance.now() - startedAt);

    await client.query(
      'INSERT INTO schema_migrations (version, name, checksum, execution_ms) VALUES ($1, $2, $3, $4)',
      [migration.version, migration.name, migration.checksum, executionMs],
    );

    if (migration.useTransaction) {
      await client.query('COMMIT');
    }
    return executionMs;
  } catch (error) {
    if (migration.useTransaction) {
      await client.query('ROLLBACK').catch(() => undefined);
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Migration "${migration.filename}" failed: ${reason}`, { cause: error });
  }
}

/**
 * @brief Applies every pending migration.
 * @param pool Connection pool.
 * @param options See {@link MigrateUpOptions}.
 * @returns The migrations applied in this run (empty if up to date).
 */
export async function migrateUp(pool: Pool, options: MigrateUpOptions): Promise<MigrationFile[]> {
  const files = await readMigrationFiles(options.migrationsDir);

  return withMigrationLock(pool, async (client) => {
    await ensureMigrationsTable(client);
    const pending = planPendingMigrations(files, await fetchAppliedMigrations(client));

    for (const migration of pending) {
      const executionMs = await applyMigration(client, migration);
      options.onApplied?.(migration, executionMs);
    }

    return pending;
  });
}

/**
 * @brief Builds the applied/pending report of every migration.
 * @param pool Connection pool.
 * @param migrationsDir Directory containing the `.sql` files.
 * @returns One entry per migration file, sorted by version.
 */
export async function getMigrationStatus(
  pool: Pool,
  migrationsDir: string,
): Promise<MigrationStatusEntry[]> {
  const files = await readMigrationFiles(migrationsDir);

  return withMigrationLock(pool, async (client) => {
    await ensureMigrationsTable(client);
    const applied = await fetchAppliedMigrations(client);
    planPendingMigrations(files, applied); // integrity check only
    const appliedAt = new Map(applied.map((record) => [record.version, record.appliedAt]));

    return files.map((file) => ({
      version: file.version,
      name: file.name,
      appliedAt: appliedAt.get(file.version) ?? null,
    }));
  });
}

/**
 * @brief Creates an empty migration file with the next version number.
 * @param migrationsDir Directory containing the `.sql` files.
 * @param name Snake_case name, e.g. `add_monitor_tags`.
 * @returns Absolute path of the new file.
 * @throws Error on an invalid name or when the file already exists.
 */
export async function createMigrationFile(migrationsDir: string, name: string): Promise<string> {
  if (!MIGRATION_NAME_PATTERN.test(name)) {
    throw new Error(`Invalid migration name "${name}": use snake_case, e.g. add_monitor_tags`);
  }

  const existing = await readMigrationFiles(migrationsDir);
  const nextNumber = Number(existing.at(-1)?.version ?? '0000') + 1;
  if (nextNumber > 9999) {
    throw new Error('Migration version limit (9999) reached');
  }

  const version = String(nextNumber).padStart(4, '0');
  const filename = `${version}_${name}.sql`;
  const filePath = path.join(migrationsDir, filename);
  const template = [
    '-- =============================================================================',
    `-- @file ${filename}`,
    '-- @brief TODO: describe what this migration changes and why.',
    '-- =============================================================================',
    '',
    '',
  ].join('\n');

  await writeFile(filePath, template, { flag: 'wx' });
  return filePath;
}
