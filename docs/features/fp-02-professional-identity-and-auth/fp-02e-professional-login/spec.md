# Feature Phase Spec — `fp-02e-professional-login`

## 1. Objective & Context

Fifth sub-phase of `fp-02` (see [`overview.md`](../overview.md)). A signed-up `Professional` authenticates with email and password through `POST /auth/login`. The response is a signed **JWT** (`HS256`, `jose`) that the client sends later as a `Bearer` token.

The tracer bullet runs through the whole chain: HTTP → Zod validation → `AuthenticateProfessional` command → repository → `argon2id` → token issuance.

It reuses what `fp-02b`–`fp-02d` established: `composeModules` and `composeApp` (ADR-021, ADR-023), `composeTestApp` for HTTP tests, the identity module, `ValidationError` and its format (ADR-017), `HttpError` and its factories (ADR-015), and the `ProfessionalRepository` and `PasswordHasher` fakes and contracts.

**Depends on:** `fp-02d`.

## 2. Scope Boundaries

### In Scope

- New environment variables `JWT_SECRET` and `JWT_EXPIRES_IN_HOURS`, validated in `loadEnv`.
- `Clock` shared port (`interface Clock { now(): Date }`), its `systemClock` adapter, which returns `new Date()`, a fixed-value fake, `fixedClock(date)`, and the contract both pass: `now()` returns a valid `Date`. The adapter's own block checks that it is the current time (ADR-011).
- `TokenService` port with `issue`, its adapter over `jose`, a new dependency of `apps/backend`, a fixed-value fake, and the contract both pass (ADR-011).
- `AuthenticateProfessional` command and `InvalidCredentialsError`.
- The `unauthorized(message)` factory in `src/shared/http/http-error.ts` (ADR-015).
- `POST /auth/login` in `authRouterBuilder`.
- Wiring in `http-server/server.ts` and `modules/compose-modules.ts`, with `clock` and `config` as required fields.
- `tech-stack.md` §4, Composition & Wiring: the new signature of `composeModules`.
- `tech-stack.md` §6, Test Data: a value used by a single test is declared inside that test. `OTHER_ID` in `register-professional.spec.ts`, the only one that breaks it today, moves into its test in its own `refactor:` commit.
- The README's status line and a login example.

### Out of Scope

- Token verification, `requireAuth` and `GET /auth/me` (`fp-02f`).
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/backend/
├── .env.example                                        # + JWT_SECRET, JWT_EXPIRES_IN_HOURS
├── package.json                                        # + jose
├── test-support/app.ts                                 # + systemClock and a test JWT config
└── src/
    ├── http-server/server.ts                           # + systemClock and the JWT config from loadEnv into composeModules
    ├── shared/
    │   ├── config/env.ts                               # + JWT_SECRET, JWT_EXPIRES_IN_HOURS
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
            │   └── errors/invalid-credentials-error.ts # InvalidCredentialsError
            ├── application/
            │   ├── ports/token-service.ts              # TokenService port (issue)
            │   ├── ports/token-service.contract.ts
            │   └── commands/authenticate-professional.ts
            └── infrastructure/
                ├── crypto/jose-token-service/jose-token-service.ts
                ├── crypto/fixed-token-service/fixed-token-service.fake.ts # returns the IssuedToken it was given
                ├── http/auth-router.ts                 # + mounts POST /auth/login
                ├── http/login/                         # login-controller.ts + login-request-schema.ts (ADR-015)
                └── identity-module.ts                  # + clock and JWT config; builds the token service; exposes authenticateProfessional
```

`composeTestApp` (`test-support/app.ts`) passes a fixed test secret, so no test reads `JWT_SECRET` from the environment.

**The `Clock` in HTTP tests:** `composeTestApp({ postgres })` keeps its signature and uses `systemClock`, as `server.ts` does (ADR-023). HTTP tests check `expiresAt` by shape only, so no test of this sub-phase needs to fix the time through HTTP; the exact time is tested in the `jose` adapter with `fixedClock` (AC-2).

## 4. Detailed Flows & Contracts

### 4.1 Environment (`loadEnv`)

| Variable               | Rule                                                                                                                                | Default |
| :--------------------- | :---------------------------------------------------------------------------------------------------------------------------------- | :------ |
| `JWT_SECRET`           | Required string, **at least 32 characters**. Never logged.                                                                          | —       |
| `JWT_EXPIRES_IN_HOURS` | Positive integer, coerced from the string like `PORT`. The unit is in the name, and nothing outside the `jose` adapter converts it. | `8`     |

- `.env.example` gains both variables: a placeholder secret long enough to start the API locally, with a comment on how to generate a real one.
- Invalid or missing values fail fast at startup, like the existing variables. Errors report variable names only, never values.

### 4.2 Tokens — `TokenService.issue`

- **Port** (`application/ports/token-service.ts`):
  - `issue(professionalId: ProfessionalId): Promise<IssuedToken>`
  - `interface IssuedToken { token: string; expiresAt: Date }`
- **Adapter** `joseTokenServiceBuilder({ config, clock })`, with `interface JoseTokenServiceConfig { secret: string; expiresInHours: number }` (`tech-stack.md` §4, Ports & Code Style):
  - Signs a JWT with the header `{ alg: 'HS256', typ: 'JWT' }`.
  - Claims: `sub` (professional UUID), `iat = floor(clock.now() / 1000)`, and `exp = iat + config.expiresInHours * 3600`. The adapter is the only place that turns hours into the seconds a JWT needs.
  - Returns `{ token, expiresAt }`, where `expiresAt` corresponds to `exp`.
  - Passes `iat` and `exp` to `jose` as numbers: a span such as `setExpirationTime('8h')` is added to the system time, not to the injected `Clock`.
- **Fake** `fixedTokenService(issuedToken)`: `issue` returns the `IssuedToken` it was given, as `fixedIdGenerator(id)` does with its id, so the command's test compares its result with that value and knows nothing about JWT.
- **Contract:** `issue` returns a non-empty `token` and an `expiresAt` date. Everything specific to a JWT is tested in depth in the `jose` adapter's own block (AC-2).

### 4.3 Command — `AuthenticateProfessional`

- **Factory**: `authenticateProfessionalBuilder({ professionalRepository, passwordHasher, tokenService })`.
- **Input**: `{ email: string, password: string }`.
- **Steps**, each one failing fast:
  1. Validate the input: `validateFields({ email: () => createEmail(email) })`, so a malformed email throws `ValidationError`. The password policy is not applied (`mission.md` §5.7).
  2. Look the professional up with `findByEmail`. If there is none, throw `InvalidCredentialsError`.
  3. Verify the password against the professional's hash. If it is wrong, throw `InvalidCredentialsError`.
  4. Issue a token for the professional's id and return the `IssuedToken`.

**Accepted for now:** an unknown email answers sooner than a wrong password, so response times reveal which emails are registered. The signup's `409` already reveals it, and both are closed together before any production deployment ([`overview.md`](../overview.md) Section 3).

### 4.4 Identity Module

Follows `tech-stack.md` §4, Composition & Wiring (ADR-014, ADR-023).

- `composeModules` and `identityModuleBuilder` gain `clock` and `config` as required fields (`tech-stack.md` §4, Ports & Code Style). `config` is `IdentityModuleConfig`, `{ jwt: JoseTokenServiceConfig }`, exported by `identity-module.ts`.
- The identity module builds its token service itself, `joseTokenServiceBuilder({ config: config.jwt, clock })`, as it does with its repository and its password hasher, and adds `authenticateProfessional` to `IdentityModule`. Outside the module only the two JWT settings are known, never the service or its library.
- `authRouterBuilder` gains `authenticateProfessional` and `POST /auth/login`.
- `server.ts`, the only place that reads the environment, passes `clock: systemClock` and `config: { jwt: { secret: env.JWT_SECRET, expiresInHours: env.JWT_EXPIRES_IN_HOURS } }` to `composeModules`, which hands both to `identityModuleBuilder` (ADR-023).

### 4.5 `POST /auth/login`

- **Request body (Zod)**: `{ email: string, password: string }`, types only (ADR-017).
- **Responses**:
  - `200 OK` → `{ "token": "<jwt>", "expiresAt": "<ISO-8601 UTC>" }`. The client sends the token as `Authorization: Bearer <token>` (`fp-02f`).
  - `400 Bad Request` → validation error format (`details[{ field, message }]`, ADR-017): a missing field, a non-string value or a malformed email.
  - `401 Unauthorized` → `{ "error": { "status": 401, "message": "Invalid credentials" } }`, built by a new `unauthorized(message)` factory with the message of `InvalidCredentialsError` (`next(unauthorized(error.message))`). The response is identical for an unknown email and a wrong password. It carries no `WWW-Authenticate` header: that one tells a client how to authenticate on a protected route, so `requireAuth` sends it (`fp-02f`).

## 5. Edge Cases

1. **Email casing and whitespace:** A professional saved as `owner@example.com` can log in with `Owner@Example.com`.
2. **Unknown email vs. wrong password:** Both return the same `401` body.
3. **Password outside the signup policy** (14 characters, or 129): It is a wrong password like any other, `401`. No length check is needed to protect the server: `argon2id` takes the same time for 15 characters as for 100,000 (measured, about 23 ms), and the JSON body limit already answers `413` above 100 kB.
4. **Missing or malformed body:** Missing fields, a non-string value or a missing body return `400` in the validation format. So does a malformed email, which reveals nothing about who is registered.
5. **Corrupted stored hash:** `verify` returns `false`, so login answers `401`, never `500`.
6. **Secrets hygiene:** `JWT_SECRET`, passwords and hashes never appear in logs, error responses or validation details.

## 6. Acceptance Criteria

- [x] **AC-1 (Env):** `loadEnv` unit tests cover:
  - a valid `JWT_SECRET`, and the `JWT_EXPIRES_IN_HOURS` default `8`;
  - rejection of a missing or short (< 32) secret;
  - rejection of an invalid `JWT_EXPIRES_IN_HOURS` (`0`, `-1`, `1.5`, `8h`);
  - that error messages never contain the secret value.
- [x] **AC-2 (Token issuance):** Tests of the `jose` adapter with a fixed `Clock` verify:
  - the `HS256` header;
  - the `sub`, `iat` and `exp` claims;
  - that `expiresAt` is `expiresInHours` after the fixed time, and matches `exp`.
- [x] **AC-3 (Command):** Unit tests build the command through a local `setUp` (ADR-022) and save the professional, built with `aProfessional`, through the `ProfessionalRepository` fake. They cover:
  - success, with the email in another casing than the saved one: the result equals the `IssuedToken` given to `fixedTokenService`;
  - unknown email: `InvalidCredentialsError`;
  - wrong password: `InvalidCredentialsError`;
  - a malformed email: `ValidationError`.
- [x] **AC-4 (`POST /auth/login` integration):** Against real PostgreSQL, through `composeTestApp`, with a professional registered through `POST /auth/signup`:
  - `200` with `{ token, expiresAt }` for valid credentials, with `token` and `expiresAt` checked by shape only. That the token identifies the professional who logged in is proven in use by `fp-02f` (AC-3: `GET /auth/me` with a token from `POST /auth/login`);
  - a `401` for an unknown email and for a wrong password, checked by shape (`{ error: { status: StatusCodes.UNAUTHORIZED, message: expect.any(String) } }`) and equal to each other;
  - `400` validation format for an invalid body and for a malformed email, with no submitted values echoed.
- [x] **AC-5 (Boundaries):** Only `modules/compose-modules.ts` assembles the identity module, and only `http-server/compose-app.ts` its HTTP adapter; `test-support/` reuses both.
- [x] **AC-6 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [x] **AC-7 (English-only):** All code, tests, comments and docs are in English.

There is no manual local check (ADR-020).
