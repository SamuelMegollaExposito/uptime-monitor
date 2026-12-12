/**
 * @file eslint.config.js
 * @brief Root ESLint flat configuration shared by every workspace package.
 *
 * @details Combines ESLint's recommended JS rules, typescript-eslint's
 *          recommended TS rules and disables any stylistic rule that would
 *          conflict with Prettier (Prettier owns formatting).
 */
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['**/dist/', '**/build/', '**/coverage/', '**/node_modules/', 'docs/api/']),

  js.configs.recommended,
  tseslint.configs.recommended,

  {
    rules: {
      /** Allow intentionally unused args/vars when prefixed with an underscore. */
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      /** Enforce `import type` for type-only imports (works with verbatimModuleSyntax). */
      '@typescript-eslint/consistent-type-imports': 'error',
      /** Use the project logger (pino) instead of console. */
      'no-console': 'warn',
    },
  },

  /** Must be last: turns off rules that conflict with Prettier. */
  prettier,
]);
