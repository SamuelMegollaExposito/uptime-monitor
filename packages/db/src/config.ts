/**
 * @file config.ts
 * @brief Loads and validates the environment configuration of the db package.
 *
 * @details In local development the variables come from the repository-root
 *          `.env` file. In containers they are injected by the orchestrator,
 *          so the file is optional.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** @brief Absolute path to the monorepo-root `.env` file (same depth from src/ and dist/). */
const ROOT_ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

/** @brief Schema of the environment variables this package depends on. */
const DbEnvSchema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgres:// connection string'),
});

/** @brief Validated, typed database configuration. */
export interface DbConfig {
  /** PostgreSQL connection string. */
  readonly databaseUrl: string;
}

/**
 * @brief Loads the root `.env` file into `process.env` when it exists.
 * @note  Variables already present in the environment are not overridden.
 */
export function loadRootEnvFile(): void {
  if (existsSync(ROOT_ENV_FILE)) {
    process.loadEnvFile(ROOT_ENV_FILE);
  }
}

/**
 * @brief Validates the environment and builds the database configuration.
 * @param env Environment to read from (defaults to `process.env`; injectable for tests).
 * @returns The validated configuration.
 * @throws Error if a required variable is missing or malformed.
 */
export function loadDbConfig(env: NodeJS.ProcessEnv = process.env): DbConfig {
  const parsed = DbEnvSchema.safeParse(env);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid database configuration -> ${issues}`);
  }

  return { databaseUrl: parsed.data.DATABASE_URL };
}
