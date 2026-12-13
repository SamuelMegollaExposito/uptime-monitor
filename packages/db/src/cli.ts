/**
 * @file cli.ts
 * @brief Command-line entry point of the migration runner.
 *
 * @details Usage:
 *          - `up`            apply every pending migration
 *          - `status`        list applied and pending migrations
 *          - `new <name>`    create an empty migration file
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDbConfig, loadRootEnvFile } from './config.js';
import { createMigrationFile, getMigrationStatus, migrateUp } from './migrator.js';
import { createPool } from './pool.js';

/** @brief Absolute path to the migrations directory of this package. */
const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url));

/**
 * @brief Writes a line to stdout (CLI output, not application logging).
 * @param line Text to print.
 */
function print(line: string): void {
  process.stdout.write(`${line}\n`);
}

/**
 * @brief Runs a database command with a short-lived single-connection pool.
 * @param command `up` or `status`.
 */
async function runDatabaseCommand(command: 'up' | 'status'): Promise<void> {
  loadRootEnvFile();
  const { databaseUrl } = loadDbConfig();
  const pool = createPool(databaseUrl, { max: 1 });

  try {
    if (command === 'up') {
      const applied = await migrateUp(pool, {
        migrationsDir: MIGRATIONS_DIR,
        onApplied: (migration, ms) => print(`✔ ${migration.filename} (${ms} ms)`),
      });
      print(
        applied.length === 0
          ? 'Database is up to date.'
          : `Applied ${applied.length} migration(s).`,
      );
      return;
    }

    const entries = await getMigrationStatus(pool, MIGRATIONS_DIR);
    if (entries.length === 0) {
      print('No migrations found.');
      return;
    }
    for (const entry of entries) {
      const state = entry.appliedAt ? `applied ${entry.appliedAt.toISOString()}` : 'pending';
      print(`${entry.version}  ${entry.name.padEnd(32)} ${state}`);
    }
  } finally {
    await pool.end();
  }
}

/**
 * @brief Parses arguments and dispatches the requested command.
 * @param argv Arguments after the script name.
 */
async function main(argv: readonly string[]): Promise<void> {
  const [command, ...args] = argv;

  switch (command) {
    case 'up':
    case 'status':
      await runDatabaseCommand(command);
      return;
    case 'new': {
      const name = args[0];
      if (!name) {
        throw new Error('Usage: migrate:new <snake_case_name>');
      }
      const filePath = await createMigrationFile(MIGRATIONS_DIR, name);
      print(`Created ${path.relative(process.cwd(), filePath)}`);
      return;
    }
    default:
      throw new Error(`Unknown command "${command ?? ''}". Available: up, status, new <name>`);
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`✖ ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
