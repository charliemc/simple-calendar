# Feature Phase Spec — `fp-02b-professional-login`

## 1. Objective & Context

Second sub-phase of `fp-02` (see [`overview.md`](../overview.md)). A provisioned `Professional` authenticates with email and password through `POST /auth/login`. The response is a signed **JWT** (`HS256`, `jose`) that the client sends later as a `Bearer` token.

The tracer bullet runs through the whole chain: HTTP → Zod validation → `AuthenticateProfessional` command → repository → `argon2id` → token issuance.

This sub-phase also establishes two shared pieces:

- **The HTTP composition model**: `createApp` mounts routers that the contexts expose as modules, and knows nothing about any context (`tech-stack.md` ADR-009).
- **The validation error format**, used by every Zod-validated endpoint. This is the first such endpoint in the project.

**Depends on:** `fp-02a`.

## 2. Scope Boundaries

### In Scope

- New environment variables `JWT_SECRET` and `JWT_EXPIRES_IN`, validated in `loadEnv`.
- `Clock` shared port (`interface Clock { now(): Date }`) and its `systemClock` adapter, which returns `new Date()`.
- `TokenService` port with `issue`, and its `JoseTokenService` adapter.
- `AuthenticateProfessional` command with timing-safe handling of unknown emails.
- `DUMMY_PASSWORD_HASH`, a valid `argon2id` hash constant exported by the `argon2` adapter (`infrastructure/crypto/argon2-password-hasher.ts`) and matching no password.
- Shared validation helper and error format (`parseRequest`, `RequestValidationError`, `errorHandler` mapping).
- `createApp({ pool, routers })` and the identity module `createIdentityModule(deps)`.
- `POST /auth/login`.
- Wiring in `server.ts` and `JWT_SECRET` in CI.

### Out of Scope

- Token verification, `requireAuth` and `GET /auth/me` (`fp-02c`).
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/api/src/
├── server.ts                                       # Composition root: builds modules, passes routers
├── shared/domain/clock.ts                          # Clock port
├── shared/infrastructure/
│   ├── system/system-clock.ts                      # systemClock
│   ├── config/env.ts                               # + JWT_SECRET, JWT_EXPIRES_IN
│   └── http/
│       ├── create-app.ts                           # createApp({ pool, routers })
│       ├── error-handler.ts                        # errorHandler maps RequestValidationError
│       └── validation.ts                           # parseRequest + RequestValidationError
└── contexts/identity/
    ├── domain/errors/invalid-credentials-error.ts  # InvalidCredentialsError
    ├── application/
    │   ├── ports/token-service.ts                  # TokenService port (issue)
    │   └── commands/authenticate-professional.ts
    └── infrastructure/
        ├── crypto/jose-token-service.ts
        ├── http/auth-router.ts                     # POST /auth/login
        └── identity-module.ts                      # createIdentityModule(deps) → { router }
```

`apps/api/test-support/` gains a helper that builds the app with a fixed `Clock` and test secret, for integration tests.

## 4. Detailed Flows & Contracts

### 4.1 Environment (`loadEnv`)

| Variable         | Rule                                                                   | Default |
| :--------------- | :--------------------------------------------------------------------- | :------ |
| `JWT_SECRET`     | Required string, **at least 32 characters**. Never logged.             | —       |
| `JWT_EXPIRES_IN` | Duration matching `^[1-9]\d*[smhd]$` (e.g. `900s`, `30m`, `8h`, `7d`). | `8h`    |

- `.env.example` gains both variables (with an obvious placeholder secret).
- Invalid or missing values fail fast at startup, like the existing variables. Errors report variable names only, never values.
- The CI workflow provides a `JWT_SECRET` for the test run.

### 4.2 Tokens — `TokenService.issue`

- **Port** (`application/ports/token-service.ts`):
  - `issue(professionalId: ProfessionalId): Promise<IssuedToken>`
  - `interface IssuedToken { token: string; expiresAt: Date }`
- **`JoseTokenService`**, built with `{ secret, expiresIn, clock }`:
  - Signs a JWT with the header `{ alg: 'HS256', typ: 'JWT' }`.
  - Claims: `sub` (professional UUID), `iat = floor(clock.now() / 1000)`, and `exp = iat + expiresIn` (in seconds).
  - Returns `{ token, expiresAt }`, where `expiresAt` corresponds to `exp`.

### 4.3 Command — `AuthenticateProfessional`

- **Factory**: `authenticateProfessionalBuilder({ professionalRepository, passwordHasher, tokenService, dummyPasswordHash })`.
  - `dummyPasswordHash` is `DUMMY_PASSWORD_HASH` from the `argon2` adapter, injected so the application layer does not know the hash format.
- **Input**: `{ email: string, password: string }`.
- **Steps**:
  1. Build the `Email` and look the professional up with `findByEmail`.
     - If the input is not a valid `Email`, treat it like an unknown email.
  2. If no professional is found, still run `verify(password, dummyPasswordHash)`. This keeps the response time from revealing whether an email is registered.
  3. A wrong password or an unknown email throws `InvalidCredentialsError`.
  4. On success, issue a token and return the `IssuedToken`.

### 4.4 Shared Validation Error Format

- `parseRequest(schema, data)` (`shared/infrastructure/http/validation.ts`):
  - It returns the parsed data, or throws `RequestValidationError`.
  - An absent body is parsed as `{}`.
- `errorHandler` maps `RequestValidationError` to `400`:

```json
{
  "error": "Validation failed",
  "details": [{ "path": "email", "message": "Invalid email address" }]
}
```

- `path` joins the Zod issue path with `.`.
- `details` never echoes submitted values (passwords included).
- Unknown body keys are ignored (Zod's default stripping), not rejected.
- Malformed JSON keeps the existing `400 { "error": "Invalid JSON payload" }`.

### 4.5 HTTP Composition

- `createApp({ pool, routers }: { pool: Pool; routers: Router[] })` mounts the health router, then each given router, then the 404 fallback and `errorHandler`.
  - It stays pure: no `listen()`, no environment reads and no knowledge of any context.
- `createIdentityModule({ professionalRepository, passwordHasher, tokenService })` (`identity/infrastructure/identity-module.ts`):
  - It builds the identity commands and returns `{ router }`.
  - `fp-02c` adds `requireAuth` to its result.
- `server.ts` is the composition root:
  - It builds the pool, `PgProfessionalRepository`, `Argon2PasswordHasher`, and `JoseTokenService` (with `JWT_SECRET`, `JWT_EXPIRES_IN` and `systemClock`).
  - It builds the identity module and passes `[identity.router]` to `createApp`.

### 4.6 `POST /auth/login`

- **Request body (Zod)**: `{ email: string (email format, max 254), password: string (min 1, max 128) }`.
- **Responses**:
  - `200 OK` → `{ "token": "<jwt>", "tokenType": "Bearer", "expiresAt": "<ISO-8601 UTC>" }`
  - `400 Bad Request` → validation error format (4.4).
  - `401 Unauthorized` → `{ "error": "Invalid credentials" }`. The response is identical for an unknown email and a wrong password.

## 5. Edge Cases

1. **Email casing and whitespace:** A professional saved as `owner@example.com` can log in with `Owner@Example.com`.
2. **Unknown email vs. wrong password:** Both return the same `401` body. Both run an `argon2id` verification, so neither path short-circuits.
3. **Oversized password (> 128 characters):** Rejected with `400` before hashing. This prevents a CPU-exhaustion DoS through `argon2id`.
4. **Missing or malformed body:** Missing fields, a non-string password, a malformed email or a missing body all return `400` in the validation format.
5. **Corrupted stored hash:** `verify` returns `false`, so login answers `401`, never `500`.
6. **Secrets hygiene:** `JWT_SECRET`, passwords and hashes never appear in logs, error responses or validation details.

## 6. Acceptance Criteria

- [ ] **AC-1 (Env):** `loadEnv` unit tests cover:
  - a valid `JWT_SECRET`, and the `JWT_EXPIRES_IN` default `8h`;
  - rejection of a missing or short (< 32) secret;
  - rejection of malformed durations (`0h`, `8`, `8w`, `abc`);
  - that error messages never contain the secret value.
- [ ] **AC-2 (Token issuance):** Unit tests with a fixed `Clock` verify:
  - the `HS256` header;
  - the `sub`, `iat` and `exp` claims;
  - that `expiresAt` matches `JWT_EXPIRES_IN` for `s`, `m`, `h` and `d` units.
- [ ] **AC-3a (Dummy hash):** A unit test shows `DUMMY_PASSWORD_HASH` is a well-formed `argon2id` hash that the adapter verifies as `false`.
- [ ] **AC-3 (Command):** Unit tests with in-memory fakes cover:
  - success (a token is issued for the professional's id);
  - unknown email, where a spy shows the dummy hash is verified and no token is issued;
  - wrong password;
  - an input that is not a valid `Email`.
- [ ] **AC-4 (Validation helper):** Unit tests cover the `400` format: joined paths, no echoed values, absent body, and unknown keys stripped.
- [ ] **AC-5 (`POST /auth/login` integration):** Against real PostgreSQL, with a professional saved through `PgProfessionalRepository` (its hash built with `Argon2PasswordHasher`):
  - `200` with `{ token, tokenType: "Bearer", expiresAt }` for valid credentials, including a mixed-case email;
  - an identical `401 { "error": "Invalid credentials" }` for an unknown email and for a wrong password;
  - `400` validation format for an invalid body and for a password over 128 characters, with no submitted values echoed;
  - the existing `/health`, 404 and malformed-JSON behaviour still holds with `createApp({ pool, routers })`.
- [ ] **AC-6 (Boundaries):** `shared/**` imports nothing from `contexts/**` (lint rule from `fp-02a`). Only `server.ts` and `test-support/` assemble identity modules.
- [ ] **AC-7 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass. CI provides `JWT_SECRET`.
- [ ] **AC-8 (English-only):** All code, tests, comments and docs are in English.
