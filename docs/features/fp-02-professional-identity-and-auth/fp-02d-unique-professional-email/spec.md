# Feature Phase Spec — `fp-02d-unique-professional-email`

## 1. Objective & Context

Fourth sub-phase of `fp-02` (see [`overview.md`](../overview.md)). An email belongs to at most one professional (`mission.md` §5.7). Signing up with a registered email, including two simultaneous signups with the same email, answers `409 Conflict` instead of the generic `500` that `fp-02c` leaves.

It applies ADR-018 for the first time: the use case checks the rule explicitly, and the database constraint backs it for concurrent requests, translated by the repository into the same domain error. It also brings the first business error a controller maps, through a new `conflict` factory (ADR-015).

**Depends on:** `fp-02c`.

## 2. Scope Boundaries

### In Scope

- `EmailAlreadyRegisteredError` (`identity/domain/professional/errors/`).
- `IdAlreadyInUseError` (`modules/shared/domain/errors/`, next to `InvalidIdError`, since every entity shares the same id type).
- The explicit check in `RegisterProfessional`.
- `ProfessionalRepository.save`:
  - becomes a plain `INSERT` (the upsert by id existed only for the seed), so a repeated id is rejected;
  - documents with `@throws` that it rejects with `EmailAlreadyRegisteredError` when another professional has the email, and with `IdAlreadyInUseError` when the id is already stored;
  - the PostgreSQL adapter translates the violations of `professionals_email_unique` and `professionals_pkey`, and the in-memory fake rejects the same way.
- The `conflict(message)` factory in `src/shared/http/http-error.ts` (ADR-015).
- The signup controller mapping `EmailAlreadyRegisteredError` to `409`.

### Out of Scope

- Hiding whether an email is registered: it needs email verification, which is out of the MVP (`mission.md` §5.7).
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/backend/src/
├── shared/http/
│   └── http-error.ts                                # + conflict
├── modules/shared/domain/errors/
│   └── id-already-in-use-error.ts
└── modules/identity/
    ├── domain/professional/
    │   ├── errors/email-already-registered-error.ts
    │   ├── ports/professional-repository.ts          # @throws on save
    │   └── ports/professional-repository.contract.ts # + duplicate email and repeated id cases
    ├── application/commands/register-professional.ts # + explicit check
    └── infrastructure/
        ├── persistence/pg-professional-repository/pg-professional-repository.ts               # INSERT only; translates both constraint violations
        ├── persistence/in-memory-professional-repository/in-memory-professional-repository.fake.ts
        └── http/signup/signup-controller.ts          # + 409
```

## 4. Detailed Flows & Contracts

### 4.1 Domain errors

```ts
export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super('Email is already registered');
    this.name = 'EmailAlreadyRegisteredError';
  }
}

export class IdAlreadyInUseError extends Error {
  constructor() {
    super('Id is already in use');
    this.name = 'IdAlreadyInUseError';
  }
}
```

The messages are fixed and never carry the email, so no personal data reaches a response or the log.

### 4.2 Repository

- **Port:**

  ```ts
  export interface ProfessionalRepository {
    findByEmail(email: Email): Promise<Nullable<Professional>>;
    /**
     * @throws {EmailAlreadyRegisteredError} when another professional already has the email.
     * @throws {IdAlreadyInUseError} when a professional with the same id is already stored.
     */
    save(professional: Professional): Promise<void>;
  }
  ```

- **PostgreSQL adapter:** `INSERT` without `ON CONFLICT`. A violation of `professionals_email_unique` becomes `EmailAlreadyRegisteredError`, and one of `professionals_pkey` becomes `IdAlreadyInUseError`; any other error propagates unchanged.
  - **Recognised by the constraint's name** (`constraint` in `pg`'s `DatabaseError`), not by the code `23505`, which both violations share.
  - **Translated in the `catch` of `save`**, the lowest level that sees the error, so nothing above the adapter knows `pg`. When `fp-05` brings a second repository that recognises constraints, the check moves to `src/shared/database/`.
  - **Thrown without a `cause`:** nothing would read it, since a `409` is never logged and `errorLogger` prints only the error's own stack. The original error's `detail` also carries the email.
  - **Source:** Vladimir Khorikov, ["How to handle unique constraint violations"](https://enterprisecraftsmanship.com/posts/handling-unique-constraint-violations/) (2020), who also recognises the constraint by its name and catches the error at the lowest level.
- **Fake:** rejects a repeated id with `IdAlreadyInUseError` and a repeated email with `EmailAlreadyRegisteredError`.

### 4.3 Command — `RegisterProfessional`

1. Build the professional with `createProfessionalWithPassword` (unchanged; invalid fields still answer `400` first).
2. If `findByEmail(professional.email)` finds a professional, throw `EmailAlreadyRegisteredError`. This is where the rule is read (ADR-018).
3. Save it; under a race, `save` throws the same error.
4. Return `{ id }`.

A duplicate pays one password hash before it is detected: checking before building the professional would build the `Email` twice.

### 4.4 `conflict` and the controller

- `conflict(message)` builds `{ status: StatusCodes.CONFLICT, message }`, which `errorHandler` sends as `{ "error": <HttpError> }` (`tech-stack.md` §4, HTTP Adapters).
- The signup controller maps `EmailAlreadyRegisteredError` explicitly, next to `ValidationError` (ADR-015): `next(conflict(error.message))`. It does not map `IdAlreadyInUseError`, which goes on as an unexpected error (Edge Case 4).
- **Response:** `409 Conflict` → `{ "error": { "status": 409, "message": "Email is already registered" } }`.

## 5. Edge Cases

1. **Different casing:** with `owner@example.com` registered, signing up as `Owner@Example.com ` answers `409`.
2. **Concurrent signups:** simultaneous signups with the same email can all pass the check before any of them is stored; the database lets one insert through, and the rest answer `409`, never `500`. It has no HTTP test of its own: whether parallel requests reach the constraint depends on timing, so such a test can pass with the translation broken. AC-1 proves the translation against PostgreSQL on every run, and AC-3 proves that the error answers `409`.
3. **Invalid fields and a registered email:** answered with the `400` validation format. It has no test of its own: the use case has no `Email` to look up until every field is valid.
4. **Repeated id:** only a bug or a UUID collision can cause it (ADR-019). `save` rejects with `IdAlreadyInUseError`, even when the email is repeated too, since PostgreSQL reports `professionals_pkey` first. No controller maps it: it is a bug, so it answers the generic `500` and is logged. The upsert would have overwritten the existing account.

## 6. Acceptance Criteria

Each criterion names the seam its tests go through (ADR-016).

**Order:** AC-2 is built before AC-1. While the fake still accepts a repeated email, the command's test fails without the explicit check. Once the contract makes the fake's `save` reject it too, no test tells the check apart from the backstop, because both throw the same error. This gap is accepted: the check is there so the rule reads in the use case (ADR-018).

- [x] **AC-1 (Contract):** a contract case shows `save` rejecting with `EmailAlreadyRegisteredError` for a second professional with the same email and a different id, both passed explicitly, run against the in-memory fake (unit) and `PgProfessionalRepository` (integration). It fails first on both sides: the fake accepts the second professional, and the PostgreSQL adapter surfaces the raw `pg` error. It replaces the PostgreSQL-only unique-violation case; the other PostgreSQL-only case, "update by id", is deleted with the upsert. A second contract case shows `save` rejecting with `IdAlreadyInUseError` for a second professional with the same id and another email (Edge Case 4).
- [x] **AC-2 (Command, unit):** with a professional built with `aProfessional` already in the fake, under a different id from the generated one, registering the same email in another casing throws `EmailAlreadyRegisteredError`.
- [x] **AC-3 (`POST /auth/signup` integration):** over real PostgreSQL, checking the response only (`tech-stack.md` §6, pending decision on test levels): `409` for a registered email, with the body checked by shape: `{ error: { status: StatusCodes.CONFLICT, message: expect.any(String) } }`, since the message is the domain error's (`tech-stack.md` §6, Error Assertions). Casing is covered by AC-2 and `email.spec.ts`.
- [x] **AC-4 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [x] **AC-5 (English-only):** All code, tests, comments and docs are in English.
