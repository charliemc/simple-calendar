# Feature Phase Spec — `fp-02d-unique-professional-email`

## 1. Objective & Context

Fourth sub-phase of `fp-02` (see [`overview.md`](../overview.md)). An email belongs to at most one professional (`mission.md` §5.7). Signing up with a registered email, including two simultaneous signups with the same email, answers `409 Conflict` instead of the generic `500` that `fp-02c` leaves.

It applies ADR-018 for the first time: the use case checks the rule explicitly, and the database constraint backs it for concurrent requests, translated by the repository into the same domain error. It also brings the `HttpError` class (ADR-015), the first business error a controller maps.

**Depends on:** `fp-02c`.

## 2. Scope Boundaries

### In Scope

- `EmailAlreadyRegisteredError` (`identity/domain/errors/`).
- The explicit check in `RegisterProfessional`.
- `ProfessionalRepository.save`:
  - becomes a plain `INSERT` (the upsert by id existed only for the seed);
  - documents with `@throws` that it rejects with `EmailAlreadyRegisteredError` when another professional has the email;
  - the PostgreSQL adapter translates the violation of `professionals_email_unique` (`23505`), and the in-memory fake rejects the same way.
- The `HttpError` class in `shared/infrastructure/http/http-error.ts`, mapped by `errorHandler`.
- The signup controller mapping `EmailAlreadyRegisteredError` to `409`.

### Out of Scope

- Hiding whether an email is registered: it needs email verification, which is out of the MVP (`mission.md` §5.7).
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/api/src/
├── shared/infrastructure/http/
│   ├── http-error.ts                                # + class HttpError
│   └── error-handler.ts                             # + HttpError → its status, { error, message }
└── contexts/identity/
    ├── domain/
    │   ├── errors/email-already-registered-error.ts
    │   ├── professional-repository.ts               # @throws on save
    │   ├── professional-repository.contract.ts      # + duplicate email case
    │   └── in-memory-professional-repository.fake.ts
    ├── application/commands/register-professional.ts # + explicit check
    └── infrastructure/
        ├── persistence/pg-professional-repository.ts # INSERT only; 23505 → EmailAlreadyRegisteredError
        └── http/signup/signup-controller.ts          # + 409
```

## 4. Detailed Flows & Contracts

### 4.1 Repository

- **Port:**

  ```ts
  export interface ProfessionalRepository {
    findByEmail(email: Email): Promise<Nullable<Professional>>;
    /** @throws {EmailAlreadyRegisteredError} when another professional already has the email. */
    save(professional: Professional): Promise<void>;
  }
  ```

- **PostgreSQL adapter:** `INSERT` without `ON CONFLICT`. A unique violation on `professionals_email_unique` becomes `EmailAlreadyRegisteredError`; any other error propagates unchanged.
- **Fake:** rejects a professional whose email is already stored.

### 4.2 Command — `RegisterProfessional`

1. Build the professional with `createProfessionalWithPassword` (unchanged; invalid fields still answer `400` first).
2. If `findByEmail(professional.email)` finds a professional, throw `EmailAlreadyRegisteredError`. This is where the rule is read (ADR-018).
3. Save it; under a race, `save` throws the same error.
4. Return `{ id }`.

A duplicate pays one password hash before it is detected: checking before building the professional would build the `Email` twice.

### 4.3 `HttpError` and the controller

- `class HttpError extends Error { constructor(readonly status: StatusCodes, message: string) }`. `errorHandler` answers it with its status and `{ "error": statusText(status), "message": "<message>" }` (`tech-stack.md` §4, HTTP Adapters).
- The signup controller maps `EmailAlreadyRegisteredError` explicitly (ADR-015): `throw new HttpError(StatusCodes.CONFLICT, error.message)`.
- **Response:** `409 Conflict` → `{ "error": "Conflict", "message": "Email is already registered" }`.

## 5. Edge Cases

1. **Different casing:** with `owner@example.com` registered, signing up as `Owner@Example.com ` answers `409`.
2. **Concurrent signups:** two simultaneous signups with the same email both pass the check; the database lets one insert through, and the other answers `409`, never `500`.
3. **Invalid fields and a registered email:** answered with the `400` validation format, since validation runs first.

## 6. Acceptance Criteria

Turning `save` into a plain `INSERT` removes the PostgreSQL-only "update by id" case; replacing the raw unique-violation case with the contract case is a structural change (`tech-stack.md` §6, Refactoring).

- [ ] **AC-1 (Contract):** a contract case shows `save` rejecting with `EmailAlreadyRegisteredError` for a second professional with the same email, run against the in-memory fake (unit) and `PgProfessionalRepository` (integration).
- [ ] **AC-2 (Command, unit):** with a professional built with `aProfessional` already in the fake, registering the same email (in another casing) throws `EmailAlreadyRegisteredError` and saves nothing.
- [ ] **AC-3 (`POST /auth/signup` integration):** over real PostgreSQL:
  - `409` for a registered email, including another casing, with the body checked by shape: `{ error: ReasonPhrases.CONFLICT, message: expect.any(String) }`, since the message is the domain error's (`tech-stack.md` §6, Error Assertions);
  - two concurrent signups with the same email (`Promise.all`): one `201`, one `409`, and a single stored row.
- [ ] **AC-4 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [ ] **AC-5 (English-only):** All code, tests, comments and docs are in English.
