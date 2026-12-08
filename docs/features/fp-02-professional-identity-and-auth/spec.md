# Feature Phase Spec — `fp-02-professional-identity-and-auth`

## 1. Objective & Context

Implement the **`identity` bounded context**: persist the `Professional` owner, provision it through a CLI seed script (no public registration), authenticate it with email + password (`scrypt`), issue a signed **JWT transported as a `Bearer` token**, and protect routes with an auth middleware that exposes a `ProfessionalId` to downstream handlers.

`GET /auth/me` is the tracer bullet that proves the whole chain end-to-end: seed → login → token → middleware → protected handler → PostgreSQL.

`scheduling` (`fp-03`+) will consume only the `ProfessionalId` value object and the auth middleware; it must never import `identity` domain classes.

## 2. Scope Boundaries

### In Scope

- Migration `0002_create_professionals.sql` (table, unique normalized email).
- `identity` context layers (`domain/`, `application/`, `infrastructure/`) per `tech-stack.md` Section 4.
- `scrypt` password hashing with a self-describing hash format and constant-time verification.
- JWT issuance and verification with **`jose`** (`HS256`), configurable expiration.
- `POST /auth/login`, `GET /auth/me`, and the reusable `requireAuth` middleware.
- Shared `ProfessionalId` value object and injectable `Clock`.
- Shared Zod validation error response format (first Zod-validated endpoint in the project).
- CLI seed script `seed:professional` (upsert by email).
- New environment variables `JWT_SECRET` and `JWT_EXPIRES_IN` validated in `loadEnv`.

### Out of Scope (recorded as backlog / later hardening)

- **Login rate limiting / brute-force lockout** — mitigated in this phase only by generic `401` responses and constant-time credential checks. Must be revisited before any production deployment.
- Refresh tokens, server-side token revocation, and a logout endpoint (logout = the client discards the token).
- Cookie-based session transport (revisitable in `fp-08`; only the transport would change, not the JWT verification).
- Password change / email change endpoints (password reset is done by re-running the seed script).
- CORS configuration (decided with `apps/web` in `fp-07`).

## 3. Architecture & File Layout

```text
apps/api/
├── migrations/
│   └── 0002_create_professionals.sql
└── src/
    ├── server.ts                                   # Wires identity into createApp
    ├── shared/
    │   ├── domain/
    │   │   ├── professional-id.ts                  # ProfessionalId value object (shared kernel)
    │   │   └── clock.ts                            # Clock port + systemClock
    │   └── infrastructure/
    │       ├── config/env.ts                       # + JWT_SECRET, JWT_EXPIRES_IN
    │       └── http/
    │           ├── create-app.ts                   # Mounts auth router; accepts identity deps
    │           └── validation.ts                   # Zod parse helper → 400 response format
    └── contexts/
        └── identity/
            ├── domain/
            │   ├── email.ts                        # Email VO (normalized)
            │   ├── password-policy.ts              # 12..128 chars rule (provisioning)
            │   ├── professional.ts                 # Professional entity (id, email, passwordHash)
            │   └── errors.ts                       # InvalidCredentialsError, etc.
            ├── application/
            │   ├── ports.ts                        # ProfessionalRepository, PasswordHasher, TokenService
            │   ├── authenticate-professional.ts
            │   ├── get-current-professional.ts
            │   └── provision-professional.ts       # Upsert used by the seed CLI
            └── infrastructure/
                ├── crypto/scrypt-password-hasher.ts
                ├── crypto/jose-token-service.ts
                ├── persistence/pg-professional-repository.ts
                ├── http/auth-router.ts             # POST /auth/login, GET /auth/me
                ├── http/require-auth.ts            # Bearer middleware → res.locals.professionalId
                └── cli/seed-professional.ts
```

Unit tests (`*.spec.ts`) and integration tests (`*.test.ts`) live next to each file per `tech-stack.md` Section 6.

## 4. Detailed Flows & Contracts

### 4.1 Database — `0002_create_professionals.sql`

```sql
CREATE TABLE professionals (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text        NOT NULL,
  password_hash text        NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT professionals_email_normalized CHECK (email = lower(btrim(email))),
  CONSTRAINT professionals_email_unique UNIQUE (email)
);
```

The down migration drops the table. The schema deliberately allows several rows so a future multi-professional phase needs no migration; the MVP single-owner rule lives in the `ProvisionProfessional` use case (4.10).

### 4.2 Environment (`loadEnv`)

| Variable         | Rule                                                                   | Default |
| :--------------- | :--------------------------------------------------------------------- | :------ |
| `JWT_SECRET`     | Required string, **at least 32 characters**. Never logged.             | —       |
| `JWT_EXPIRES_IN` | Duration matching `^[1-9]\d*[smhd]$` (e.g. `900s`, `30m`, `8h`, `7d`). | `8h`    |

- `.env.example` gains both variables (with an obvious placeholder secret).
- Invalid or missing values fail fast at startup like the existing variables, reporting names only, never values.

### 4.3 Domain

- **`Email`**: trims and lowercases its input and rejects values that are not a syntactically valid email. Equality is by normalized value.
- **`PasswordPolicy`**: a new password must have between **12 and 128** characters (inclusive, counted as Unicode code points). There are no composition rules. Applied only when provisioning a password, never at login.
- **`ProfessionalId`** (`shared/domain`): wraps a UUID string and rejects non-UUID input. This is the only identity artifact other contexts may depend on.
- **`Professional`** (identity): `{ id: ProfessionalId, email: Email, passwordHash: string }`. It knows nothing about scheduling.

### 4.4 Password Hashing (`ScryptPasswordHasher`)

- `hash(plain)`: a random 16-byte salt, `crypto.scrypt` with `N=16384, r=8, p=1`, and a 64-byte key.
- Stored format: `scrypt$<N>$<r>$<p>$<saltBase64>$<keyBase64>`. Parameters are read back from the hash, so they can be raised later without breaking existing hashes.
- `verify(plain, storedHash)`: recomputes the key with the stored parameters and compares with `crypto.timingSafeEqual`. A malformed stored hash yields `false` and never throws to the caller.

### 4.5 Tokens (`JoseTokenService`)

- `issue(professionalId)`: signs a JWT with `{ alg: 'HS256', typ: 'JWT' }` and claims `sub` (professional UUID), `iat`, and `exp` (`iat + JWT_EXPIRES_IN`). Returns `{ token, expiresAt }`, where `expiresAt` is a `Date`.
- `verify(token)`: calls `jwtVerify` with `algorithms: ['HS256']` and `currentDate` from the injected `Clock`. It returns the `ProfessionalId` from `sub`.
- Any failure throws one `InvalidTokenError`. That covers a bad signature, an expired token, `alg: none` or a different algorithm, a malformed token, and a missing or non-UUID `sub`.

### 4.6 `POST /auth/login`

- **Request body (Zod):** `{ email: string (email format, max 254), password: string (min 1, max 128) }`. Unknown keys are ignored.
- **Use case `AuthenticateProfessional`:**
  1. Normalize the email and look the professional up by email.
  2. If no professional exists, still run `verify` against a fixed dummy hash, so response time does not reveal whether an email is registered.
  3. A wrong password or an unknown email raises `InvalidCredentialsError`.
  4. On success, issue a token.
- **Responses:**
  - `200 OK` → `{ "token": "<jwt>", "tokenType": "Bearer", "expiresAt": "<ISO-8601 UTC>" }`
  - `400 Bad Request` → validation error format (4.9).
  - `401 Unauthorized` → `{ "error": "Invalid credentials" }`, identical for an unknown email and a wrong password.

### 4.7 `requireAuth` Middleware

- Expects the header `Authorization: Bearer <token>`. The scheme is case-insensitive and is followed by exactly one token.
- On success, it sets `res.locals.professionalId: ProfessionalId` (typed via `Locals` augmentation) and calls `next()`. It is stateless: no database lookup.
- On any failure it returns `401` with `{ "error": "Unauthorized" }` and the header `WWW-Authenticate: Bearer`. Failures include a missing header, a wrong scheme, an empty token, and an invalid or expired token.
- It is exported as a factory `createRequireAuth(tokenService)` so `scheduling` routes in `fp-03`+ can reuse it.

### 4.8 `GET /auth/me` (protected)

- Runs `requireAuth`, then the `GetCurrentProfessional` use case loads the professional by `ProfessionalId`.
- `200 OK` → `{ "id": "<uuid>", "email": "<normalized email>" }`. The password hash is never serialized.
- `401 Unauthorized` → `{ "error": "Unauthorized" }` if the token is valid but the professional no longer exists.

### 4.9 Shared Validation Error Format

Zod failures at any HTTP boundary respond with:

```json
{
  "error": "Validation failed",
  "details": [{ "path": "email", "message": "Invalid email address" }]
}
```

`details` never echoes submitted values (passwords included). Unknown body keys are ignored (Zod's default stripping), not rejected.

### 4.10 Seed CLI — `npm run seed:professional -w @simple-calendar/api -- --email <email>`

- Runs from the compiled output and uses `DATABASE_URL` from `.env` or the environment.
- **Password source:**
  - If `SEED_PROFESSIONAL_PASSWORD` is set, it is used (for CI and scripted setups).
  - Otherwise, an interactive TTY prompts for the password twice with hidden input. The two entries must match.
  - With no TTY and no variable, the script exits with an error.
- **Validation:** `Email` rules and `PasswordPolicy` (12–128). On violation, the script exits `1` with a descriptive message.
- **Use case `ProvisionProfessional`** (inside one transaction):
  - If no professional exists, insert one. The script prints `Created professional <email>`.
  - If a professional exists with the **same** email, replace `password_hash` and bump `updated_at`. This is the password reset path. The script prints `Updated password for <email>`.
  - If a professional exists with a **different** email, reject. The script prints `A different professional already exists` and exits `1`. Rows are never silently overwritten. This application-level rule enforces the MVP single owner (`mission.md`); the database does not. Two seed runs executed concurrently with different emails could both insert; this race is accepted because the script is run manually by the owner only, so no table lock is taken.
- It never prints the password or the hash. It closes the pool before exiting.

### 4.11 Composition Root

- `server.ts` builds the repository, hasher, token service (with `JWT_SECRET`, `JWT_EXPIRES_IN` and `systemClock`), and use cases, then passes them to `createApp`.
- `createApp` stays pure: no `listen()` and no environment reads. Integration tests can inject a fixed `Clock` and secret.

## 5. Edge Cases

1. **Email casing/whitespace:** Seeding `Owner@Example.com ` and logging in with `owner@example.com` succeeds, and vice versa.
2. **Unknown email vs. wrong password:** Both return the same `401` body. Both run a `scrypt` verification, so neither path short-circuits.
3. **Oversized password at login (> 128 chars):** Rejected with `400` before hashing, which prevents a CPU-exhaustion DoS through `scrypt`.
4. **Missing/malformed body:** Missing fields, a non-string password, or a malformed email return `400` with the validation format. Malformed JSON keeps the existing `400 { "error": "Invalid JSON payload" }`.
5. **Expired token:** A token checked one second after `exp` (via the injected `Clock`) is rejected with `401`.
6. **Tampered token:** A modified payload or signature, a token signed with another secret, or an `alg: none` token is rejected with `401`.
7. **Malformed `Authorization` header:** `Bearer` with no token, `Basic xxx`, a bare token without a scheme, or extra segments are all rejected with `401` and `WWW-Authenticate: Bearer`.
8. **Deleted professional:** A valid token whose `sub` no longer exists gets `401` on `GET /auth/me`.
9. **Second owner:** The seed CLI refuses a different email while a professional already exists. The database itself does not limit the number of rows.
10. **Corrupted stored hash:** `verify` returns `false` and login answers `401`, never `500`.
11. **Secrets hygiene:** `JWT_SECRET`, passwords and hashes never appear in logs, error responses or CLI output.

## 6. Acceptance Criteria

- [ ] **AC-1 (Migration):** `0002_create_professionals.sql` applies and reverts cleanly on `simple_calendar_test`. Integration tests prove that the unique email and the normalized-email check reject violating inserts.
- [ ] **AC-2 (Env):** `loadEnv` unit tests cover:
  - a valid `JWT_SECRET` and the `JWT_EXPIRES_IN` default `8h`
  - rejection of a missing or short (< 32) secret and of malformed durations (`0h`, `8`, `8w`, `abc`)
  - that error messages never contain the secret value
- [ ] **AC-3 (Domain):** Unit tests cover:
  - `Email` normalization and rejection
  - `PasswordPolicy` boundaries (11 / 12 / 128 / 129 code points)
  - `ProfessionalId` UUID validation
- [ ] **AC-4 (Hasher):** Unit tests verify:
  - a hash/verify round-trip
  - that a wrong password fails
  - that two hashes of the same password differ (random salt)
  - the stored format and that parameters are read back from it
  - that a malformed hash returns `false`
- [ ] **AC-5 (Tokens):** Unit tests with an injected `Clock` verify:
  - that issue → verify returns the same `ProfessionalId`
  - that `expiresAt` matches `JWT_EXPIRES_IN`
  - rejection of expired, tampered, wrong-secret and `alg: none` tokens, and of tokens with a missing or invalid `sub`
- [ ] **AC-6 (Use cases):** Unit tests with in-memory fakes cover:
  - `AuthenticateProfessional`: success, unknown email (dummy verification still runs) and wrong password
  - `ProvisionProfessional`: create, same-email update, and different-email rejection
  - `GetCurrentProfessional`: found and not found
- [ ] **AC-7 (`POST /auth/login` integration):** Against real PostgreSQL:
  - `200` with `{ token, tokenType: "Bearer", expiresAt }` for valid credentials, including mixed-case email input
  - an identical `401 { "error": "Invalid credentials" }` for an unknown email and for a wrong password
  - `400` validation format for an invalid body and for a password over 128 characters, with no submitted values echoed
- [ ] **AC-8 (`requireAuth` + `GET /auth/me` integration):**
  - `200 { id, email }` with a token obtained from `/auth/login`
  - `401 { "error": "Unauthorized" }` with `WWW-Authenticate: Bearer` for each case in Edge Case 7, and for expired, tampered and deleted-professional tokens
  - `passwordHash` never appears in any response
- [ ] **AC-9 (Seed CLI):** Integration tests run the provisioning entry point against `simple_calendar_test` using `SEED_PROFESSIONAL_PASSWORD`. They cover create, same-email password reset (the old password stops working and the new one works), different-email rejection with exit code `1`, and policy violations with exit code `1`. Output never contains the password or the hash.
- [ ] **AC-10 (Boundaries):**
  - `identity/domain` has zero imports from Express, Zod, `pg` or `jose`.
  - Nothing outside `identity` imports `identity/domain` or `identity/application`; other contexts may use only `shared/domain/professional-id.ts` and the exported `createRequireAuth` factory.
- [ ] **AC-11 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass. CI provides `JWT_SECRET` to integration tests.
- [ ] **AC-12 (English-only):** All code, tests, migrations, comments and docs are in English.
