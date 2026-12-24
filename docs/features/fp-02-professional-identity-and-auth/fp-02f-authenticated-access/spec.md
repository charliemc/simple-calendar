# Feature Phase Spec — `fp-02f-authenticated-access`

## 1. Objective & Context

Sixth and last sub-phase of `fp-02` (see [`overview.md`](../overview.md)). It adds two things:

- **Token verification**, through the reusable **`requireAuth`** middleware, which exposes the authenticated `ProfessionalId` to downstream handlers.
- **The first read-side query service**, used by `GET /auth/me`.

`GET /auth/me` proves the whole chain end to end: signup → login → token → middleware → query → PostgreSQL.

`scheduling` (`fp-03`+) consumes only two things from `identity`: the `ProfessionalId` value object and the `requireAuth` middleware, which identity's HTTP adapter builds and `composeApp` (`http-server/compose-app.ts`) hands to `scheduling`'s HTTP adapter (ADR-014, ADR-021). It never imports `identity` domain or application code.

**Depends on:** `fp-02e`.

## 2. Scope Boundaries

### In Scope

- `TokenService.verify` in the port and in the `jose` adapter.
- `requireAuth` middleware, built by `requireAuthBuilder` in `identity/infrastructure/http/` from the token check the identity module exposes.
- `ProfessionalQueries` read port, its PostgreSQL adapter (`pgProfessionalQueriesBuilder({ postgres })`), and the `ProfessionalProfile` DTO.
- `GET /auth/me`.

### Out of Scope

- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/backend/src/modules/identity/
├── domain/professional/errors/invalid-token-error.ts  # InvalidTokenError
├── application/
│   ├── ports/token-service.ts                      # + verify
│   └── queries/professional-queries.ts             # ProfessionalQueries port + ProfessionalProfile DTO
└── infrastructure/
    ├── crypto/token-service/jose-token-service/jose-token-service.ts # + verify
    ├── persistence/professional-queries/pg-professional-queries/pg-professional-queries.ts
    ├── http/require-auth.ts                        # Bearer middleware → res.locals.professionalId
    ├── http/auth-router.ts                         # + mounts GET /auth/me
    ├── http/me/me-controller.ts                    # meControllerBuilder (ADR-015)
    └── identity-module.ts                          # + token check and findProfileById in IdentityModule
```

## 4. Detailed Flows & Contracts

### 4.1 Tokens — `TokenService.verify`

- **Port**: `verify(token: string): Promise<ProfessionalId>`.
- **`jose` adapter `verify`**:
  - Calls `jwtVerify` with `algorithms: ['HS256']` and `currentDate: clock.now()`.
  - It returns `createId(sub)`; the declared `ProfessionalId` return type sets the entity.
- **Any failure** throws a single `InvalidTokenError`. That covers:
  - a bad signature, or a token signed with another secret;
  - an expired token;
  - `alg: none` or any other algorithm;
  - a malformed token;
  - a missing or non-UUID `sub`.

**Open decision — `verify` in the fake:** `fixedTokenService` (`fp-02e`) only knows `issue`. Agree what its `verify` does and what the contract gains, or whether a use case needs that fake at all.

### 4.2 `requireAuth` Middleware

- Expects the header `Authorization: Bearer <token>`. The scheme is case-insensitive and is followed by exactly one token.
- **On success**:
  - It sets `res.locals.professionalId: ProfessionalId`, typed through an `Express.Locals` augmentation, and calls `next()`.
  - It is stateless: no database lookup.
- **On any failure** it sets the header `WWW-Authenticate: Bearer` and passes on `next(unauthorized(<message>))`, answered as `{ "error": { "status": 401, "message": "<message>" } }` (ADR-015). Failures include:
  - a missing header;
  - a wrong scheme;
  - an empty token;
  - extra segments;
  - an invalid or expired token.
- `requireAuthBuilder` (`http/require-auth.ts`) builds it from the token check that `IdentityModule` exposes (ADR-014). The identity module holds no Express objects.
- `composeApp` (`http-server/compose-app.ts`) hands the middleware to other modules' HTTP adapters (`fp-03`+), never to the modules themselves.

**Open decision — the `401` message:** `HttpError` requires a `message` (ADR-015, amended 2026-12-16). Agree the text for a missing or invalid token and for a deleted professional, and whether both use the same text.

**Open decision — the token check exposed by the module:** a dedicated application query (for example `verifyAccessToken(token) → ProfessionalId`) or `TokenService.verify` exposed as is.

### 4.3 Query — `ProfessionalQueries` (CQS read side, `tech-stack.md` ADR-008)

- **Port** (`application/queries/professional-queries.ts`):
  - `findProfileById(id: ProfessionalId): Promise<ProfessionalProfile | null>`
  - `interface ProfessionalProfile { id: string; email: string; name: string }`
- **`pgProfessionalQueriesBuilder`** selects only `id` and `email`. The password hash is never loaded on the read side.
- It reads from the same `professionals` table and `PostgresDatabase` as the repository: there are no projections and no separate read store.

### 4.4 `GET /auth/me` (protected)

- Runs `requireAuth`, then `findProfileById(res.locals.professionalId)`.
- **Responses**:
  - `200 OK` → `{ "id": "<uuid>", "email": "<normalized email>" }`
  - `401 Unauthorized` → `{ "error": { "status": 401, "message": "<message>" } }` with `WWW-Authenticate: Bearer`, when the token is valid but the professional no longer exists.

## 5. Edge Cases

1. **Expired token:** A token checked one second after `exp` (through the injected `Clock`) is rejected with `401`.
2. **Tampered token:** A modified payload or signature, a token signed with another secret, and an `alg: none` token are all rejected with `401`.
3. **Malformed `Authorization` header:** `Bearer` with no token, `Basic xxx`, a bare token without a scheme, and extra segments are all rejected with `401` and `WWW-Authenticate: Bearer`.
4. **Scheme casing:** `bearer <token>` is accepted.
5. **Deleted professional:** A valid token whose `sub` no longer exists gets `401` on `GET /auth/me`.
6. **Secrets hygiene:** The password hash never appears in any response; tokens and secrets are never logged.

## 6. Acceptance Criteria

- [ ] **AC-1 (Token verification):** Unit tests with a fixed `Clock` verify:
  - that issue → verify returns the same `ProfessionalId`;
  - rejection of an expired token (`exp` + 1 s), and acceptance just before `exp`;
  - rejection of tampered payloads and signatures, wrong-secret tokens and `alg: none` tokens;
  - rejection of tokens with a missing or non-UUID `sub`.
- [ ] **AC-2 (Query service):** Integration tests cover `findProfileById` (found, and not found), and show that the result has exactly `id`, `email` and `name`.
- [ ] **AC-3 (`requireAuth` + `GET /auth/me` integration):** Against real PostgreSQL:
  - `200 { id, email, name }` with a token obtained from `POST /auth/login`;
  - `401 { error: { status: StatusCodes.UNAUTHORIZED, message } }` with `WWW-Authenticate: Bearer` for each case in Edge Case 3, the message checked as agreed in 4.2;
  - the same `401` for expired, tampered and deleted-professional tokens;
  - `passwordHash` (and the stored hash value) never appears in any response.
- [ ] **AC-4 (Boundaries):** Nothing outside `identity` imports `identity/domain` or `identity/application`. Other modules may use only `modules/shared/domain/professional-id.ts` and the `requireAuth` middleware `composeApp` hands to their HTTP adapters (lint rule from `fp-02a`).
- [ ] **AC-5 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [ ] **AC-6 (English-only):** All code, tests, comments and docs are in English.

**Open decision — expired tokens over HTTP:** AC-3 asks for an expired token through HTTP, which needs `...overrides` in `composeTestApp` to replace the `Clock` (ADR-023). `fp-02e` left them out because none of its tests uses them. The alternative is to test expiry only in the `jose` adapter (AC-1), and any invalid token through HTTP.

There is no manual local check (ADR-020). Signup → login → `GET /auth/me` gets no flow test of its own for now (ADR-024): the `200` of AC-3 already goes through the three endpoints. How HTTP tests prepare their state is a pending decision (`tech-stack.md` §6), to debate before `fp-03`; until then AC-3 stays as it is.
