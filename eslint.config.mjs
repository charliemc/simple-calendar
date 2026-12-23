import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const IDENTITY_INTERNALS = {
  regex: '(^|/|#)identity/(domain|application)(/|$)',
  message: 'Only the identity module may import its domain or application.',
};

const PARENT_RELATIVE = {
  regex: '^\\.\\./',
  message:
    'Use a subpath alias (#modules/*, #http-server/*, #shared/*, #test-support/*) instead of ../ imports.',
};

const NO_ENTRYPOINT = {
  regex: '^#http-server/',
  message: 'Entrypoints depend on modules and shared code, never the reverse.',
};

const NO_MODULES_SHARED = {
  regex: '^#modules/shared/',
  message: 'modules/shared/ is imported only inside modules/.',
};

const NO_MODULES_SHARED_BUT_ADAPTERS = {
  regex: '^#modules/shared/(?!infrastructure/)',
  message: 'A composition root may import only the adapters of modules/shared/.',
};

const NO_MODULES = {
  regex: '^#modules/',
  message: 'shared/ must not depend on modules.',
};

const NO_TEST_APP = {
  regex: '^#test-support/app(\\.js)?$',
  message: 'shared/ must not reach an entrypoint, not even through test-support/app.ts.',
};

const VITEST_GLOBALS = [
  'suite',
  'test',
  'chai',
  'describe',
  'it',
  'expectTypeOf',
  'assertType',
  'expect',
  'assert',
  'vitest',
  'vi',
  'beforeAll',
  'afterAll',
  'beforeEach',
  'afterEach',
  'aroundEach',
  'aroundAll',
  'onTestFailed',
  'onTestFinished',
].map((name) => ({
  name,
  message:
    'Vitest globals are only for *.spec.ts, *.test.ts and *.contract.ts files and test-support/.',
}));

const TEST_ONLY_MODULE = '/\\.(fake|contract|mother)(\\.js)?$/';
const TEST_ONLY_MODULE_MESSAGE =
  'Fakes, contracts and mothers are only for test files, fakes, contracts and mothers.';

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
          // simple-import-sort prefixes side-effect imports with \u0000.
          groups: [['^\\u0000'], ['^node:'], ['^@?\\w'], ['^#'], ['^\\.']],
        },
      ],
      'simple-import-sort/exports': 'error',
      'func-style': ['error', 'declaration'],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  // Folder import boundaries (tech-stack.md Section 4, ADR-021): one config object per folder, since a
  // later config object replaces the same rule from an earlier one.
  {
    files: ['apps/backend/**/*.ts'],
    ignores: ['apps/backend/src/modules/**', 'apps/backend/src/shared/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [PARENT_RELATIVE, IDENTITY_INTERNALS, NO_MODULES_SHARED] },
      ],
    },
  },
  // The two files that choose the pieces (ADR-023).
  {
    files: ['apps/backend/src/http-server/server.ts', 'apps/backend/test-support/app.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [PARENT_RELATIVE, IDENTITY_INTERNALS, NO_MODULES_SHARED_BUT_ADAPTERS] },
      ],
    },
  },
  {
    files: ['apps/backend/src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [PARENT_RELATIVE, NO_MODULES, NO_ENTRYPOINT, NO_TEST_APP] },
      ],
    },
  },
  {
    files: ['apps/backend/src/modules/**/*.ts'],
    ignores: ['apps/backend/src/modules/identity/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [PARENT_RELATIVE, NO_ENTRYPOINT, IDENTITY_INTERNALS] },
      ],
    },
  },
  {
    files: ['apps/backend/src/modules/identity/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [PARENT_RELATIVE, NO_ENTRYPOINT] }],
    },
  },
  // Framework bans by layer use the typescript-eslint copy of the rule, so they never replace the
  // folder boundaries above.
  {
    files: ['apps/backend/src/modules/*/domain/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(express|zod|pg|jose)(/|$)',
              message: 'A module domain must not depend on frameworks or infrastructure.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/backend/src/modules/*/infrastructure/*-module.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^express(/|$)',
              message: 'Modules are framework-free; Express belongs in infrastructure/http/.',
            },
          ],
        },
      ],
    },
  },
  // Vitest globals (tech-stack.md Section 6) are typed for the whole app, so only test code may use them.
  {
    files: ['apps/backend/**/*.ts'],
    ignores: ['apps/backend/**/*.{spec,test,contract}.ts', 'apps/backend/test-support/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...VITEST_GLOBALS],
    },
  },
  // no-restricted-syntax rather than no-restricted-imports, which the boundary blocks above override.
  {
    files: ['apps/backend/**/*.ts'],
    ignores: ['apps/backend/**/*.{spec,test,fake,contract,mother}.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          'ImportDeclaration',
          'ExportNamedDeclaration',
          'ExportAllDeclaration',
          'ImportExpression',
        ].map((node) => ({
          selector: `${node}[source.value=${TEST_ONLY_MODULE}]`,
          message: TEST_ONLY_MODULE_MESSAGE,
        })),
      ],
    },
  },
  prettierConfig,
);
