# Feature Phase Spec — `fp-02b-professional-signup`

> **Draft.** Lines marked **Open decision** are still being agreed with the user. Nothing here is final until they are closed.

## 1. Objective & Context

Second sub-phase of `fp-02` (see [`overview.md`](../overview.md)). A professional registers themselves with name, email and password through `POST /auth/signup` (`mission.md` §3: independent professionals self-register). The temporary `seed:professional` script from `fp-02a` is removed.

The tracer bullet runs through the whole chain: HTTP → Zod validation → `RegisterProfessional` command → `argon2id` → repository → PostgreSQL.

`POST /auth/signup` is the project's first real endpoint, so this sub-phase also establishes the pieces every later endpoint reuses:

- **The composition model** (`tech-stack.md` §4, Composition & Wiring; ADR-014):
  - `composition-root.ts` (`composeApp`) builds the identity module and, from it, the identity HTTP adapter; `server.ts` keeps only the process lifecycle;
  - `createApp` mounts the resulting routers and knows nothing about any context.
- **The validation error format**, used by every Zod-validated endpoint.
- **The first fakes, contract suites and mother** (ADR-011, ADR-013), and the build and lint rules that keep them out of production code.

**Depends on:** `fp-02a`.

## 2. Scope Boundaries

### In Scope

- `IdGenerator` shared port and its `randomUUID` adapter.
- `RegisterProfessional` command.
- Shared HTTP error pieces (ADR-015): `parseRequest` and `RequestValidationError`, the `HttpError` class, the body-parser interface renamed to `BodyParserError`, and the `errorHandler` mapping with the `{ error, message?, details? }` body.
- `createApp({ database, routers })`, the framework-free identity module `identityModuleBuilder(deps)`, and the identity HTTP adapter `authRouterBuilder(deps)` with the signup controller.
- `createHealthRouter(database)` renamed to `healthRouterBuilder({ database })` (ADR-015).
- `MAX_EMAIL_LENGTH` and `MAX_NAME_LENGTH` exported from their value objects, for the request schema.
- `POST /auth/signup`.
- Wiring split between `server.ts` (process resources, `composeApp`, listen, shutdown) and `composition-root.ts` (`composeApp`: the identity module, its HTTP adapter and the app). The ESLint boundary exception for `src/server.ts` (`fp-02a` §4.7) moves to `src/composition-root.ts`.
- Test infrastructure first needed here:
  - `tsconfig.build.json` excludes `*.fake.ts`, `*.contract.ts` and `*.mother.ts`, and an ESLint rule lets only test files (and other fakes, contracts and mothers) import them;
  - `ProfessionalRepository` contract and in-memory fake; `pg-professional-repository.test.ts` becomes the contract plus its PostgreSQL-only cases;
  - `PasswordHasher` contract and in-memory fake, the contract shared with the `argon2` adapter;
  - fixed-value `IdGenerator` fake;
  - `domain/professional.mother.ts` (`aProfessional`).
- Removal of the `seed:professional` script, its `package.json` entry and its README section.

### Out of Scope

- Login and tokens (`fp-02c`); token verification, `requireAuth` and `GET /auth/me` (`fp-02d`).
- Email verification, password reset and signup rate limiting.
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/api/src/
├── composition-root.ts                              # composeApp({ database, idGenerator }): modules, HTTP adapters, app
├── server.ts                                        # Process lifecycle: configuration, pool, shared ports, composeApp, listen, shutdown
├── shared/domain/id-generator.ts                    # IdGenerator port
├── shared/infrastructure/
│   ├── system/random-uuid-id-generator.ts           # randomUUID adapter
│   └── http/
│       ├── create-app.ts                            # createApp({ database, routers })
│       ├── error-handler.ts                         # errorHandler: HttpError, RequestValidationError, BodyParserError, unknown → 500
│       ├── health-router.ts                         # createHealthRouter → healthRouterBuilder({ database })
│       ├── http-error.ts                            # HttpError class; BodyParserError interface and predicates
│       └── validation.ts                            # parseRequest + RequestValidationError
└── contexts/identity/
    ├── application/commands/register-professional.ts
    └── infrastructure/
        ├── http/
        │   ├── auth-router.ts                       # authRouterBuilder({ registerProfessional }): mounts POST /auth/signup
        │   └── signup/
        │       ├── signup-controller.ts             # signupControllerBuilder({ registerProfessional })
        │       └── signup-request-schema.ts         # signupRequestSchema + SignupRequest
        └── identity-module.ts                       # identityModuleBuilder(deps) → IdentityModule
```

`apps/api/test-support/` gains a helper that calls `composeApp` with the test `Database` and a fixed `IdGenerator`, so integration tests run the real identity module without duplicating the wiring.

The HTTP adapter follows `tech-stack.md` §4, HTTP Adapters (ADR-015): one folder per endpoint, the controller maps its own domain errors explicitly, and `parseRequest` runs on its first line.

## 4. Detailed Flows & Contracts

### 4.1 `IdGenerator`

- **Port** (`shared/domain/id-generator.ts`): `interface IdGenerator { generate(): string }`, returning a UUID.
- **Adapter:** `randomUuidIdGenerator`, backed by `node:crypto` `randomUUID()`.
- **Fake:** a fixed-value generator for tests.

### 4.2 Command — `RegisterProfessional`

- **Factory**: `registerProfessionalBuilder({ professionalRepository, passwordHasher, idGenerator })`.
- **Input**: `{ name: string, email: string, password: string }`.
- **Steps**:
  1. Build the `Email` and `ProfessionalName`. Invalid values throw their domain errors.
  2. If a professional already has that email, throw `EmailAlreadyRegisteredError`.
  3. Hash the password, build the `Professional` with a new id and save it.
  4. Return the new professional's id.

**Open decision — duplicate email:** whether the response reveals that an email is registered (`409`), and how a concurrent duplicate that passes step 2 but hits `professionals_email_unique` on `save` is reported (the repository translating the constraint into `EmailAlreadyRegisteredError`, or the command catching it).

**Open decision — domain validation errors over HTTP:** the signup controller maps `InvalidEmailError` and `InvalidProfessionalNameError` explicitly (ADR-015). Open: which status and body they get when Zod accepts a value the domain rejects (for example, a name that is only whitespace).

**Open decision — password policy:** minimum length (and whether anything beyond length is checked). The maximum stays `128`, as in login, to bound `argon2id` cost; also open is whether it is a domain constant the schema imports or an HTTP-only limit.

### 4.3 Shared Validation Error Format

- `parseRequest(schema, data)` (`shared/infrastructure/http/validation.ts`):
  - It returns the parsed data, or throws `RequestValidationError`.
  - An absent body is parsed as `{}`.
- `errorHandler` maps `RequestValidationError` to `400`, in the error body of ADR-015 (`{ error, message?, details? }`):

```json
{
  "error": "Bad Request",
  "message": "Validation failed",
  "details": [{ "path": "email", "message": "Invalid email address" }]
}
```

- `path` joins the Zod issue path with `.`.
- `details` never echoes submitted values (passwords included).
- Unknown body keys are ignored (Zod's default stripping), not rejected.
- Malformed JSON becomes `400 { "error": "Bad Request", "message": "Invalid JSON payload" }`, aligned with the same body.

### 4.4 Composition & Wiring

Follows `tech-stack.md` §4, Composition & Wiring (ADR-014).

- `createApp({ database, routers }: { database: Database; routers: Router[] })` mounts the health router, then each given router, then the 404 fallback and `errorHandler`.
  - It stays pure: no `listen()`, no environment reads and no knowledge of any context.
- `identityModuleBuilder({ database, idGenerator })` (`identity/infrastructure/identity-module.ts`):
  - It builds `pgProfessionalRepositoryBuilder({ database })`, `argon2PasswordHasherBuilder()` and `registerProfessionalBuilder(…)` itself.
  - It returns `IdentityModule`, an explicit interface: `{ registerProfessional: RegisterProfessional }`. It holds no Express objects.
  - `fp-02c` adds login to it.
- `authRouterBuilder({ registerProfessional })` (`identity/infrastructure/http/auth-router.ts`) returns the Express router and mounts `POST /auth/signup` on `signupControllerBuilder({ registerProfessional })`.
- `composeApp({ database, idGenerator })` (`composition-root.ts`) builds `identityModuleBuilder({ database, idGenerator })` and returns `createApp({ database, routers: [authRouterBuilder(identity)] })`. It reads no environment and never listens.
- `server.ts` owns the process lifecycle:
  - It builds the configuration, the pool, the `Database` and `randomUuidIdGenerator`, and calls `composeApp`.
  - It listens and keeps owning shutdown (`pool.end()`).

### 4.5 `POST /auth/signup`

- **Request body (Zod)**: `{ name: string (max MAX_NAME_LENGTH code points), email: string (email format, max MAX_EMAIL_LENGTH), password: string (max 128) }`. The limits come from the value objects; the name is measured with `countCodePoints`.
- **Responses**:
  - `201 Created` → body to agree.
  - `400 Bad Request` → validation error format (4.3).
  - Duplicate email → per the open decision in 4.2.

**Open decision — success response:** the `201` body (for example `{ id, email, name }`), and whether signup also logs the professional in. Login arrives in `fp-02c`, so returning a token here would pull token issuance forward.

## 5. Edge Cases

1. **Email casing and whitespace:** `Owner@Example.com ` is stored as `owner@example.com`, and a later signup with `owner@example.com` is a duplicate.
2. **Concurrent signups with the same email:** exactly one succeeds; see the open decision in 4.2.
3. **Oversized password (> 128 characters):** Rejected with `400` before hashing, preventing a CPU-exhaustion DoS through `argon2id`.
4. **Missing or malformed body:** Missing fields, non-string values, a malformed email or a missing body all return `400` in the validation format.
5. **Secrets hygiene:** passwords and hashes never appear in logs, error responses or validation details.

## 6. Acceptance Criteria

- [ ] **AC-1 (IdGenerator):** A unit test shows the adapter returns distinct, valid UUIDs.
- [ ] **AC-2 (Contracts and fakes):**
  - the `ProfessionalRepository` contract runs against the in-memory fake (unit) and `PgProfessionalRepository` (integration), which keeps its PostgreSQL-only cases in a separate block;
  - the `PasswordHasher` contract runs against the in-memory fake and the `argon2` adapter;
  - `*.fake.ts`, `*.contract.ts` and `*.mother.ts` are excluded from the build, and importing one from production code fails lint.
- [ ] **AC-3 (Command):** Unit tests with fakes cover success (the professional is saved with the generated id and a hash that verifies the password), a duplicate email, and invalid email and name values.
- [ ] **AC-4 (Error format through HTTP):** With no unit tests of the shared HTTP pieces (ADR-015), `error-handler.spec.ts` and `http-error.spec.ts` are removed and their behaviour is covered through the app:
  - the signup integration tests cover the `400` validation format (no echoed values, absent body);
  - `create-app.test.ts` covers the oversized body (`413`) and the generic `500` (an endpoint over an unreachable pool, logged with its stack and answered without details).
- [ ] **AC-5 (`POST /auth/signup` integration):** Against real PostgreSQL:
  - `201` for a valid signup, with the professional stored (its email normalized);
  - the agreed duplicate response, including for two concurrent signups with the same email (`Promise.all`: one success, one duplicate, a single stored row);
  - `400` validation format for an invalid body and for a password over 128 characters, with no submitted values echoed;
  - the existing `/health` and 404 behaviour still holds with `createApp({ database, routers })`, and malformed JSON answers the aligned body (4.3).
- [ ] **AC-6 (Seed removal):** `seed-professional.ts`, the `seed:professional` script and its README section are gone.
- [ ] **AC-7 (Boundaries):** `shared/**` imports nothing from `contexts/**` (lint rule from `fp-02a`). Only `composition-root.ts` and `test-support/` assemble the identity module and its HTTP adapter, and `identity-module.ts` imports nothing from Express.
- [ ] **AC-8 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [ ] **AC-9 (English-only):** All code, tests, comments and docs are in English.
