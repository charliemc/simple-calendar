# Feature Phase Spec — `fp-02e-professional-login`

> **Draft.** Lines marked **Open decision** are still to be agreed with the user before this sub-phase starts.

## 1. Objective & Context

Fifth sub-phase of `fp-02` (see [`overview.md`](../overview.md)). A signed-up `Professional` authenticates with email and password through `POST /auth/login`. The response is a signed **JWT** (`HS256`, `jose`) that the client sends later as a `Bearer` token.

The tracer bullet runs through the whole chain: HTTP → Zod validation → `AuthenticateProfessional` command → repository → `argon2id` → token issuance.

It reuses what `fp-02b`–`fp-02d` established: `composeModules` and `composeApp` (ADR-021, ADR-023), `composeTestApp` for HTTP tests, the identity module, `ValidationError` and its format (ADR-017), `HttpError` and its factories (ADR-015), and the `ProfessionalRepository` and `PasswordHasher` fakes and contracts.

**Depends on:** `fp-02d`.

## 2. Scope Boundaries

### In Scope

- New environment variables `JWT_SECRET` and `JWT_EXPIRES_IN`, validated in `loadEnv`.
- `Clock` shared port (`interface Clock { now(): Date }`), its `systemClock` adapter, which returns `new Date()`, a fixed-value `Clock` fake, and the contract both pass (ADR-011).
- `TokenService` port with `issue`, and its adapter over `jose`, a new dependency of `apps/backend`.
- `AuthenticateProfessional` command with timing-safe handling of unknown emails.
- `DUMMY_PASSWORD_HASH`, a valid `argon2id` hash constant exported by the `argon2` adapter (`infrastructure/crypto/argon2-password-hasher/argon2-password-hasher.ts`) and matching no password.
- The `unauthorized(message)` factory in `src/shared/http/http-error.ts` (ADR-015).
- `POST /auth/login` in `authRouterBuilder`.
- Wiring in `http-server/server.ts` and `modules/compose-modules.ts`.
- The README's status line and a login example.

### Out of Scope

- Token verification, `requireAuth` and `GET /auth/me` (`fp-02f`).
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/backend/
├── .env.example                                        # + JWT_SECRET, JWT_EXPIRES_IN
├── package.json                                        # + jose
├── test-support/app.ts                                 # + systemClock and a test JWT config, both replaceable by a test
└── src/
    ├── http-server/server.ts                           # + systemClock and the JWT config from loadEnv into composeModules
    ├── shared/
    │   ├── config/env.ts                               # + JWT_SECRET, JWT_EXPIRES_IN
    │   └── http/http-error.ts                          # + unauthorized
    └── modules/
        ├── compose-modules.ts                          # + clock and config, passed on to the identity module
        ├── shared/
        │   ├── domain/ports/
        │   │   ├── clock.ts                            # Clock port
        │   │   └── clock.contract.ts
        │   └── infrastructure/system/
        │       ├── system-clock/system-clock.ts        # systemClock
        │       └── fixed-clock/fixed-clock.fake.ts     # fixed-value Clock fake
        └── identity/
            ├── domain/professional/
            │   ├── password.ts                         # + maximum-only check
            │   └── errors/invalid-credentials-error.ts # InvalidCredentialsError
            ├── application/
            │   ├── ports/token-service.ts              # TokenService port (issue)
            │   └── commands/authenticate-professional.ts
            └── infrastructure/
                ├── crypto/argon2-password-hasher/argon2-password-hasher.ts # + DUMMY_PASSWORD_HASH
                ├── crypto/jose-token-service/jose-token-service.ts
                ├── http/auth-router.ts                 # + mounts POST /auth/login
                ├── http/login/                         # login-controller.ts + login-request-schema.ts (ADR-015)
                └── identity-module.ts                  # + clock and JWT config; builds the token service; exposes authenticateProfessional
```

`composeTestApp` (`test-support/app.ts`) passes a fixed test secret, so no test reads `JWT_SECRET` from the environment.

**The `Clock` in HTTP tests:** `server.ts` chooses `systemClock` and `composeModules` only receives it (ADR-023), so a test replaces it like any other piece: `composeTestApp({ postgres, clock: fixedClock(…) })`.

## 4. Detailed Flows & Contracts

### 4.1 Environment (`loadEnv`)

| Variable         | Rule                                                                   | Default |
| :--------------- | :--------------------------------------------------------------------- | :------ |
| `JWT_SECRET`     | Required string, **at least 32 characters**. Never logged.             | —       |
| `JWT_EXPIRES_IN` | Duration matching `^[1-9]\d*[smhd]$` (e.g. `900s`, `30m`, `8h`, `7d`). | `8h`    |

- `.env.example` gains both variables (with an obvious placeholder secret).
- Invalid or missing values fail fast at startup, like the existing variables. Errors report variable names only, never values.

### 4.2 Tokens — `TokenService.issue`

- **Port** (`application/ports/token-service.ts`):
  - `issue(professionalId: ProfessionalId): Promise<IssuedToken>`
  - `interface IssuedToken { token: string; expiresAt: Date }`
- **Adapter** `joseTokenServiceBuilder({ config, clock })`, with `interface JoseTokenServiceConfig { secret: string; expiresIn: number }` (`tech-stack.md` §4, Ports & Code Style):
  - Signs a JWT with the header `{ alg: 'HS256', typ: 'JWT' }`.
  - Claims: `sub` (professional UUID), `iat = floor(clock.now() / 1000)`, and `exp = iat + config.expiresIn` (in seconds).
  - Returns `{ token, expiresAt }`, where `expiresAt` corresponds to `exp`.
  - Passes `iat` and `exp` to `jose` as numbers: `setExpirationTime('8h')` adds the span to the system time, not to the injected `Clock`.

**Open decision — `TokenService` double:** an in-memory fake with a contract shared with the `jose` adapter (ADR-011), or the real `jose` adapter with a fixed `Clock` in the command's unit tests, since it is pure, fast and does no I/O. With only `issue` in this sub-phase the contract would be thin; `fp-02f` adds `verify`.

### 4.3 Command — `AuthenticateProfessional`

- **Factory**: `authenticateProfessionalBuilder({ professionalRepository, passwordHasher, tokenService, dummyPasswordHash })`.
  - `dummyPasswordHash` is `DUMMY_PASSWORD_HASH` from the `argon2` adapter, injected so the application layer does not know the hash format.
- **Input**: `{ email: string, password: string }`.
- **Steps**:
  1. Reject a password longer than `MAX_PASSWORD_LENGTH` (`domain/professional/password.ts`) with a `ValidationError` for `password`, before any lookup or `argon2id` work.
  2. Build the `Email` and look the professional up with `findByEmail`.
     - If the input is not a valid `Email`, treat it like an unknown email.
  3. If no professional is found, still run `verify(password, dummyPasswordHash)`. This keeps the response time from revealing whether an email is registered.
  4. A wrong password or an unknown email throws `InvalidCredentialsError`.
  5. On success, issue a token and return the `IssuedToken`.

**Open decision — the maximum-length check:** the shape of the domain function that applies only `MAX_PASSWORD_LENGTH` (for example a second creation function in `domain/password.ts`), since `createPassword` also enforces the signup minimum.

**Open decision — proving the dummy verification:** ADR-011 allows an interaction assertion only when the spec names the call as required behavior. Recommended: name it here and assert it with `vi.spyOn` on the `PasswordHasher` fake.

### 4.4 Identity Module

Follows `tech-stack.md` §4, Composition & Wiring (ADR-014, ADR-023).

- `identityModuleBuilder` gains `clock` and `config`, which holds the JWT configuration (`JWT_SECRET`, `JWT_EXPIRES_IN`), in its deps. It builds `joseTokenServiceBuilder` itself and adds `authenticateProfessional` to `IdentityModule`.
- `authRouterBuilder` gains `authenticateProfessional` and `POST /auth/login`.
- `server.ts` passes `systemClock` and the JWT configuration from `loadEnv` to `composeModules`, which hands both to `identityModuleBuilder` (ADR-023).

**Open decision — who supplies `DUMMY_PASSWORD_HASH`:** under ADR-014 the identity module already builds the `argon2` adapter, so it can import the constant from it and pass it to the command; or `composeModules` passes it into the module. Recommended: the module, since `composeModules` does not know identity's adapters.

### 4.5 `POST /auth/login`

- **Request body (Zod)**: `{ email: string, password: string }`, types only (ADR-017).
- **Responses**:
  - `200 OK` → `{ "token": "<jwt>", "tokenType": "Bearer", "expiresAt": "<ISO-8601 UTC>" }`
  - `400 Bad Request` → validation error format (`details[{ field, message }]`, ADR-017): a missing field or a non-string value, and a password over `MAX_PASSWORD_LENGTH`.
  - `401 Unauthorized` → `{ "error": { "status": 401, "message": "Invalid credentials" } }`, built by a new `unauthorized(message)` factory with the message of `InvalidCredentialsError` (`next(unauthorized(error.message))`). The response is identical for an unknown email and a wrong password.

## 5. Edge Cases

1. **Email casing and whitespace:** A professional saved as `owner@example.com` can log in with `Owner@Example.com`.
2. **Unknown email vs. wrong password:** Both return the same `401` body. Both run an `argon2id` verification, so neither path short-circuits.
3. **Oversized password (> 128 characters):** Rejected with `400` (`field: "password"`) before any lookup or verification. Only the maximum applies: the minimum is a signup rule (`mission.md` §5.7). This prevents a CPU-exhaustion DoS through `argon2id`.
4. **Missing or malformed body:** Missing fields, a non-string value or a missing body return `400` in the validation format. A malformed email is not a validation error here: it is treated as an unknown email (`401`), so login never reveals which emails are well-formed accounts.
5. **Corrupted stored hash:** `verify` returns `false`, so login answers `401`, never `500`.
6. **Secrets hygiene:** `JWT_SECRET`, passwords and hashes never appear in logs, error responses or validation details.

## 6. Acceptance Criteria

- [ ] **AC-1 (Env):** `loadEnv` unit tests cover:
  - a valid `JWT_SECRET`, and the `JWT_EXPIRES_IN` default `8h`;
  - rejection of a missing or short (< 32) secret;
  - rejection of malformed durations (`0h`, `8`, `8w`, `abc`);
  - that error messages never contain the secret value.
- [ ] **AC-2 (Token issuance):** Tests of the `jose` adapter with a fixed `Clock` verify:
  - the `HS256` header;
  - the `sub`, `iat` and `exp` claims;
  - that `expiresAt` matches `JWT_EXPIRES_IN` for `s`, `m`, `h` and `d` units.
- [ ] **AC-3a (Dummy hash):** A test shows `DUMMY_PASSWORD_HASH` is a well-formed `argon2id` hash that the adapter verifies as `false`.
- [ ] **AC-3 (Command):** Unit tests build the command through a local `setUp` (ADR-022) and save the professional, built with `aProfessional`, through the `ProfessionalRepository` fake. They cover:
  - success: the result is the token issued for the professional's id;
  - unknown email: `InvalidCredentialsError`, and the dummy hash is verified (as agreed in 4.3);
  - wrong password: `InvalidCredentialsError`;
  - an input that is not a valid `Email`: `InvalidCredentialsError`;
  - a password over `MAX_PASSWORD_LENGTH`: `ValidationError`.
- [ ] **AC-4 (`POST /auth/login` integration):** Against real PostgreSQL, through `composeTestApp`, with a professional saved through `pgProfessionalRepositoryBuilder` (built with `aProfessional`, its hash from the `argon2` adapter):
  - `200` with `{ token, tokenType: "Bearer", expiresAt }` for valid credentials, including a mixed-case email; with a fixed `Clock`, `expiresAt` is the exact expected time;
  - a `401` for an unknown email and for a wrong password, checked by shape (`{ error: { status: StatusCodes.UNAUTHORIZED, message: expect.any(String) } }`) and equal to each other;
  - `400` validation format for an invalid body and for a password over 128 characters, with no submitted values echoed;
  - `401` for a malformed email, identical to an unknown one.
- [ ] **AC-5 (Boundaries):** Only `modules/compose-modules.ts` assembles the identity module, and only `http-server/compose-app.ts` its HTTP adapter; `test-support/` reuses both.
- [ ] **AC-6 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [ ] **AC-7 (English-only):** All code, tests, comments and docs are in English.

There is no manual local check (ADR-020).
