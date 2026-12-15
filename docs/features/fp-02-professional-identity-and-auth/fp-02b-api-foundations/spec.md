# Feature Phase Spec — `fp-02b-api-foundations`

## 1. Objective & Context

Second sub-phase of `fp-02` (see [`overview.md`](../overview.md)). It prepares the API for its first endpoint without adding one:

- **The composition model** (`tech-stack.md` §4, Composition & Wiring; ADR-014): `server.ts` keeps only the process lifecycle, and `composeApp` in `src/composition/` builds the app from already-built resources.
- **The Express conventions of ADR-015** that apply to existing code: `healthRouterBuilder`, the `BodyParserError` name, and the `{ error, message? }` error body.
- **Shared HTTP behaviour tested through the app**: the unit tests of `errorHandler` and `http-error.ts` move to `create-app.test.ts`.

The only changes a client can observe are the malformed-JSON body and the `413` status text. The app otherwise behaves as before.

**Depends on:** `fp-02a`.

## 2. Scope Boundaries

### In Scope

- `src/composition/composition-root.ts` with `composeApp({ database })`, and the `#composition/*` subpath import in `apps/api/package.json`.
- `server.ts` reduced to the process lifecycle: configuration, pool, `Database`, `composeApp`, listen, shutdown.
- `createApp({ database, routers })`: the routers parameter's first consumer is the test-only router of the generic 500 case; `composeApp` passes `routers: []`.
- `createHealthRouter(database)` renamed to `healthRouterBuilder({ database })`.
- The body-parser interface in `http-error.ts` renamed from `HttpError` to `BodyParserError`. The `HttpError` class arrives with its first use in `fp-02d`.
- Malformed JSON answered as `400 { "error": "Bad Request", "message": "Invalid JSON payload" }`.
- Every status text taken from `statusText(status)`, built on `http-status-codes` (`getReasonPhrase`), with an empty string for an unknown code (agreed in review).
- `create-app.test.ts` gains the oversized body (`413`) and the generic `500`, and `error-handler.spec.ts` and `http-error.spec.ts` are deleted.
- The ESLint exception for `src/server.ts` in the identity-internals rule is removed, not moved: `composeApp` imports only `#identity/infrastructure/*` (from `fp-02c`), which the rule allows.

### Out of Scope

- Any endpoint, the identity module and `IdGenerator` (`fp-02c`).
- `ValidationError`, `parseRequest` and the validation format (`fp-02c`, ADR-017).
- The `HttpError` class (`fp-02d`).
- The `test-support/` app helper (`fp-02c`, its first consumer).
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/api/
├── package.json                                     # + "#composition/*" subpath import
└── src/
    ├── composition/composition-root.ts              # composeApp({ database }) → createApp({ database, routers: [] })
    ├── server.ts                                    # configuration, pool, Database, composeApp, listen, shutdown
    └── shared/infrastructure/http/
        ├── create-app.ts                            # createApp({ database, routers })
        ├── create-app.test.ts                       # + 413, + generic 500 through a test-only router
        ├── error-handler.ts                         # malformed JSON → { error, message }
        ├── health-router.ts                         # createHealthRouter → healthRouterBuilder({ database })
        ├── not-found-handler.ts                     # notFoundHandler: the 404 fallback, out of createApp
        └── http-error.ts                            # HttpError interface → BodyParserError; predicates, statusText
```

`error-handler.spec.ts` and `http-error.spec.ts` are removed.

## 4. Detailed Flows & Contracts

### 4.1 Composition

- `#composition/*` resolves to `./src/composition/*` under the `development` condition and to `./dist/composition/*` otherwise, like the existing aliases.
- `composeApp({ database }: AppDeps): Express` (`composition/composition-root.ts`) returns `createApp({ database, routers: [] })`. It reads no environment and never listens. `fp-02c` adds `idGenerator` and the identity module.
- `server.ts` loads the configuration, builds the pool and its `Database`, calls `composeApp`, listens and keeps owning shutdown (`pool.end()`).
- `createApp({ database, routers }: { database: Database; routers: Router[] })` mounts the health router, then each router in order, then the 404 fallback and `errorHandler`.

### 4.2 Error Bodies

All bodies follow ADR-015: `{ "error": "<status text>", "message"?: "<cause>" }`, never a stack trace.

| Case                                                 | Status             | Body                                                                      |
| :--------------------------------------------------- | :----------------- | :------------------------------------------------------------------------ |
| Malformed JSON                                       | `400`              | `{ "error": "Bad Request", "message": "Invalid JSON payload" }` (changed) |
| Other body-parser client error (e.g. oversized body) | its status (`413`) | `{ "error": "Request Entity Too Large" }` (changed)                       |
| Unknown route                                        | `404`              | `{ "error": "Not Found" }` (unchanged)                                    |
| Unexpected error                                     | `500`              | `{ "error": "Internal Server Error" }`, with the stack logged (unchanged) |

## 5. Edge Cases

1. **Unexpected error:** a route that throws an unknown error gets the generic `500`. The error's message and stack are logged and never sent.
2. **Oversized body:** a body over the `express.json` limit keeps answering `413` with its status text, before any route runs.
3. **Database down:** `/health` keeps answering `503 { status: "error", database: "down" }` without leaking connection details.

## 6. Acceptance Criteria

Structural changes (the renames and the move to `src/composition/`) follow `tech-stack.md` §6, Refactoring: each one goes in its own `refactor(api):` commit, with the tests green before and after. Moved tests are written before the old ones are deleted, and may pass on their first run.

- [x] **AC-1 (Malformed JSON):** an integration test in `create-app.test.ts` expects `400 { "error": "Bad Request", "message": "Invalid JSON payload" }`, seen failing before `errorHandler` changes.
- [x] **AC-2 (Moved coverage):** `create-app.test.ts` covers the `413` body and the generic `500` (a test-only router passed to `createApp` that throws; the stack is logged, the body has no details). Then `error-handler.spec.ts` and `http-error.spec.ts` are deleted.
- [x] **AC-3 (Unchanged behaviour):** the existing `/health` (`200`, and `503` over an unreachable pool) and `404` tests pass unchanged, apart from building the app with `createApp({ database, routers: [] })`.
- [x] **AC-4 (Boundaries):** the `src/server.ts` exception is gone from `eslint.config.mjs`, and `shared/**` still imports nothing from `contexts/**`.
- [x] **AC-5 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [x] **AC-6 (Local end-to-end):** `npm run build` and `npm start` boot the API, `GET /health` answers `200`, and `SIGTERM` shuts it down cleanly.
- [x] **AC-7 (English-only):** All code, tests, comments and docs are in English.
