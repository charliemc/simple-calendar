# Feature Phase Spec — `fp-01-monorepo-and-api-bootstrap`

## 1. Objective & Context

Establish the **backend-first `npm workspaces` monorepo foundation**, developer tooling, PostgreSQL Docker environment, plain-SQL migration pipeline, and an Express 5 `/health` tracer bullet verified by unit and real-database integration tests.

This phase verifies the entire toolchain (`TypeScript`, `Express 5`, `Zod`, `pg`, `node-pg-migrate`, `Vitest`, `ESLint`, `Prettier`, `Husky`) end-to-end before implementing domain bounded contexts (`identity` in `fp-02`, `scheduling` in `fp-03`+).

## 2. Scope Boundaries

### In Scope

- Root `npm workspaces` manifest (`workspaces: ["apps/*", "packages/*"]`) with lean `package.json` files and dedicated root/workspace config files.
- Prettier configuration (`.prettierrc`): `singleQuote: true`, `semi: true`, `useTabs: false`, `tabWidth: 2`, `printWidth: 100`, `trailingComma: "all"`, `endOfLine: "lf"`.
- ESLint flat config (`eslint.config.mjs`), TypeScript base config (`tsconfig.base.json`), `.gitignore`.
- Git hooks via `husky` + `lint-staged`:
  - `pre-commit`: runs ESLint and Prettier checks on staged files via `lint-staged`.
  - `pre-push`: runs workspace `typecheck` and Vitest affected unit tests (`--changed` with `--passWithNoTests`) so only unit tests impacted by branch changes execute.
- `apps/api/docker-compose.yml` + `apps/api/docker/postgres/init-databases.sql` running PostgreSQL 17 Alpine and initializing two isolated databases: `simple_calendar` (development) and `simple_calendar_test` (integration tests), plus `apps/api/.env.example`.
- `apps/api/` package setup (`package.json`, `tsconfig.json`, `vitest.config.ts`), `node-pg-migrate` configured for plain `.sql` migrations, and initial migration `0001_enable_btree_gist.sql`.
- Core `apps/api/src/shared/infrastructure/` modules:
  - `config/env.ts` — Zod fail-fast environment loader (`loadEnv`).
  - `database/pool.ts` — `createPool` and `withTransaction` helper.
  - `http/create-app.ts` — Pure Express 5 factory (`createApp`) with JSON parsing, health router, 404 handler, and global error handler.
  - `http/health-router.ts` — `GET /health` checking live PostgreSQL connectivity.
- `apps/api/src/server.ts` — Composition root loading `env`, creating the `pg.Pool`, starting HTTP `listen()`, and handling graceful shutdown (`SIGINT`/`SIGTERM`).

### Out of Scope

- `identity` and `scheduling` bounded contexts (`fp-02` through `fp-06`).
- `apps/web` and `packages/shared` source code (`fp-07`+).

## 3. Architecture & File Layout

```text
simple-calendar/
├── package.json
├── tsconfig.base.json
├── eslint.config.mjs
├── .prettierrc
├── .prettierignore
├── .gitignore
├── .husky/
│   ├── pre-commit
│   └── pre-push
└── apps/
    └── api/
        ├── package.json
        ├── .env.example
        ├── docker-compose.yml
        ├── docker/
        │   └── postgres/
        │       └── init-databases.sql
        ├── tsconfig.json
        ├── vitest.config.ts
        ├── migrations/
        │   └── 0001_enable_btree_gist.sql
        ├── test-support/            # Integration test setup and helpers
        └── src/
            ├── server.ts
            └── shared/
                └── infrastructure/
                    ├── config/
                    │   ├── env.ts
                    │   └── env.spec.ts
                    ├── database/
                    │   ├── pool.ts
                    │   ├── pool.spec.ts
                    │   └── pool.test.ts
                    └── http/
                        ├── create-app.ts
                        ├── create-app.spec.ts
                        ├── create-app.test.ts
                        └── health-router.ts
```

## 4. Detailed Flows & Contracts

### 4.1 Environment Validation (`loadEnv`)

- Reads raw environment variables (defaulting to `process.env`) and validates them via Zod:
  - `NODE_ENV`: `'development' | 'test' | 'production'` (default `'development'`).
  - `PORT`: coerced integer in range `1..65535` (default `3000`).
  - `DATABASE_URL`: non-empty PostgreSQL connection string (`postgresql://...` or `postgres://...`).
- **Fail-fast behavior:** On missing or invalid variables, `loadEnv` throws a descriptive `Error` immediately during startup before creating any database pool or opening an HTTP port.

### 4.2 Database Pool & Transaction Helper (`pool.ts`)

- `createPool(databaseUrl: string): Pool` constructs a `pg.Pool` without creating a module-level global singleton on import.
- `withTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T>`:
  1. Checks out a client via `pool.connect()`.
  2. Executes `BEGIN`.
  3. Invokes `work(client)`.
  4. On success, executes `COMMIT` and returns the result.
  5. On failure, executes `ROLLBACK` and rethrows the original error.
  6. Always calls `client.release()` in `finally`.

### 4.3 HTTP Application & `GET /health`

- `createApp({ pool }): Express` configures Express 5 without calling `listen()`:
  - `express.json()` middleware.
  - `GET /health` executes `SELECT 1` via `pool.query('SELECT 1')`:
    - **Healthy DB:** `200 OK`, JSON `{ "status": "ok", "database": "up" }`.
    - **Failing/Unreachable DB:** `503 Service Unavailable`, JSON `{ "status": "error", "database": "down" }`.
  - **Unknown route fallback:** `404 Not Found`, JSON `{ "error": "Not Found" }`.
  - **Global error handler:** Logs unexpected errors server-side (excluding sensitive credentials) and responds with `400 Bad Request` for malformed JSON syntax errors or `500 Internal Server Error` with `{ "error": "Internal Server Error" }` for unhandled failures.

### 4.4 Composition Root (`server.ts`)

- Loads `env = loadEnv(process.env)`.
- Creates `pool = createPool(env.DATABASE_URL)`.
- Builds `app = createApp({ pool })` and starts listening on `env.PORT`.
- Registers `SIGINT` and `SIGTERM` handlers that close the HTTP server and call `await pool.end()` before exiting cleanly.

### 4.5 Migrations (`node-pg-migrate`)

- Configured to run plain `.sql` migration files from `apps/api/migrations/` using `DATABASE_URL`.
- `0001_enable_btree_gist.sql` runs `CREATE EXTENSION IF NOT EXISTS btree_gist;` (with corresponding `-- Down Migration` or reversible SQL comment convention supported by `node-pg-migrate`).

## 5. Edge Cases

1. **Invalid startup environment:** Missing `DATABASE_URL`, non-PostgreSQL URL, or invalid `PORT` (`0`, `-1`, `70000`, `"abc"`) throws synchronously in `loadEnv` and prevents startup.
2. **Database down during runtime:** `GET /health` catches query rejection and returns `503` JSON `{ "status": "error", "database": "down" }` without crashing the process or leaking connection strings.
3. **Malformed JSON request body:** Sending invalid JSON (e.g., `{bad`) to any endpoint returns `400` JSON `{ "error": "Invalid JSON payload" }` instead of a `500` or raw HTML error page.
4. **Transaction rollback safety:** If `work(client)` throws or rejects inside `withTransaction`, `ROLLBACK` runs and the connection is released back to the pool even if rollback succeeds or fails cleanly.
5. **Test isolation:** Integration tests target `simple_calendar_test` (never `simple_calendar`), run migrations cleanly, and close their `pg.Pool` on teardown.

## 6. Acceptance Criteria

- [x] **AC-1 (Monorepo & Configs):** Root `npm workspaces` resolves cleanly with lean `package.json` files, root tooling configs (`.prettierrc`, `eslint.config.mjs`, `tsconfig.base.json`, `.husky/{pre-commit,pre-push}`), and backend-scoped configs inside `apps/api/` (`vitest.config.ts`, `.env.example`, `docker-compose.yml`, `docker/postgres/init-databases.sql`).
- [x] **AC-2 (Quality Gates):** `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm run build` all pass with zero errors/warnings.
- [x] **AC-3 (Env Unit Tests):** Unit tests verify `loadEnv` accepts valid values, applies defaults for `NODE_ENV`/`PORT`, and throws on missing/invalid `DATABASE_URL` or invalid `PORT`.
- [x] **AC-4 (Transaction Unit/Integration Tests):** Tests verify `withTransaction` commits on success, rolls back on error, and releases the client in both cases.
- [x] **AC-5 (Migrations & PostgreSQL):** Running `node-pg-migrate` against `simple_calendar_test` in Docker Compose applies `0001_enable_btree_gist.sql` cleanly and enables the `btree_gist` extension.
- [x] **AC-6 (`GET /health` Integration Tests):**
  - `GET /health` returns `200` `{ "status": "ok", "database": "up" }` against live PostgreSQL.
  - `GET /health` returns `503` `{ "status": "error", "database": "down" }` when the database query fails.
  - Unknown route returns `404` `{ "error": "Not Found" }`.
  - Malformed JSON body returns `400` JSON error without leaking internals.
- [x] **AC-7 (English-Only Compliance):** All files, comments, migrations, tests, and documentation in the repository are written strictly in English.
