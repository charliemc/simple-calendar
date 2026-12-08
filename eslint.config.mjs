import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const IDENTITY_INTERNALS = {
  regex: '(^|/)identity/(domain|application)(/|$)',
  message:
    'Only the identity context and the composition root may import its domain or application.',
};

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    rules: {
      'simple-import-sort/imports': [
        'error',
        {
          // simple-import-sort prefixes side-effect imports with \u0000; relative paths within the
          // last group are already ordered from the farthest (../../) to the nearest (./).
          groups: [['^\\u0000'], ['^node:'], ['^@?\\w'], ['^\\.']],
        },
      ],
      'simple-import-sort/exports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  // Bounded-context import boundaries (tech-stack.md Section 4). A later config object replaces
  // the same rule from an earlier one, so files matched by several objects repeat every pattern.
  {
    files: ['apps/api/src/contexts/identity/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(express|zod|pg|jose)(/|$)',
              message: 'The identity domain must not depend on frameworks or infrastructure.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/api/src/**/*.ts'],
    ignores: ['apps/api/src/contexts/identity/**', 'apps/api/src/server.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [IDENTITY_INTERNALS] }],
    },
  },
  {
    files: ['apps/api/src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            IDENTITY_INTERNALS,
            {
              regex: '(^|/)contexts/',
              message: 'shared/ must not depend on bounded contexts.',
            },
          ],
        },
      ],
    },
  },
  prettierConfig,
);
