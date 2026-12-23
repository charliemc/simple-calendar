# Feature Phase Spec — `fp-02c-professional-signup`

## 1. Objective & Context

Third sub-phase of `fp-02` (see [`overview.md`](../overview.md)). A professional registers themselves with name, email and password through `POST /auth/signup` (`mission.md` §3 and §5.7). The temporary `seed:professional` script from `fp-02a` is removed.

The tracer bullet runs through the whole chain: HTTP → Zod (shape) → `RegisterProfessional` command → domain validation and `argon2id` → repository → PostgreSQL.

`POST /auth/signup` is the project's first real endpoint, so this sub-phase also creates the pieces every later endpoint reuses:

- **Validation** (ADR-017): Zod checks shape only, entities report every invalid field at once through `ValidationError`, and the controller maps it to `400`.
- **Error responses** (ADR-015, amended 2026-12-16): the `HttpError` interface and its status factories, controllers that map every error they know with `next`, and one error body, `{ "error": { status, message, details? } }`, which every existing error response adopts.
- **Entity ids** (ADR-019): the `IdGenerator` port and its UUID v4 adapter.
- **The first context module and HTTP adapter** (ADR-014, ADR-015), wired by `composeApp`.
- **The first fakes, contracts and mother** (ADR-011, ADR-013), and the build and lint rules that keep them out of production code.

A duplicate email is not handled yet: it fails on the database's unique constraint with a generic `500` until `fp-02d`.

**Depends on:** `fp-02b`.

## 2. Scope Boundaries

### In Scope

- `IdGenerator`: port, `randomUuidIdGenerator` adapter, `fixed-id-generator.fake.ts` and `id-generator.contract.ts`.
- Validation pieces in `shared/`: `InvalidValueError`, `ValidationError` with `FieldIssue`, `validateFields` and `parseRequest`.
- Error responses in `shared/infrastructure/http/` (4.8): the `HttpError` interface with `isHttpError` and its factories; `bodyParserErrorHandler`, `notFoundHandler`, `errorLogger`, `serverErrorHandler` and `errorHandler` answering the new body; `statusText()` removed.
- `createEmail` and `createProfessionalName` throw `InvalidValueError`; `createProfessional` aggregates its fields with `validateFields`.
- `domain/password.ts` (`createPassword`) and `createProfessionalWithPassword`.
- `PasswordHasher` moved from `application/ports/` to `domain/`; `hash` takes a `Password`, so only a validated password can be hashed, while `verify` keeps taking a plain `string`.
- `RegisterProfessional` command.
- `identityModuleBuilder({ database, idGenerator })`, `authRouterBuilder({ registerProfessional })`, the signup controller and its request schema.
- `composeApp({ database, idGenerator })` builds the identity module and mounts its router; `server.ts` builds `randomUuidIdGenerator`.
- `POST /auth/signup`.
- Test infrastructure first needed here:
  - `tsconfig.build.json` excludes `*.fake.ts`, `*.contract.ts` and `*.mother.ts`. An ESLint rule lets only test files, fakes, contracts and mothers import them, and `*.contract.ts` joins the files allowed to use the Vitest globals;
  - `PasswordHasher` contract and in-memory fake; `argon2-password-hasher.spec.ts` becomes the contract plus its `argon2`-only cases;
  - `ProfessionalRepository` contract and in-memory fake; `pg-professional-repository.test.ts` becomes the contract plus its PostgreSQL-only cases;
  - `domain/professional.mother.ts` (`aProfessional`);
  - a `test-support/` helper that calls `composeApp` with the test `Database` and the real `IdGenerator`.
- An ESLint rule that rejects `express` imports in `contexts/*/infrastructure/*-module.ts` (ADR-014).
- Removal of the `seed:professional` script, its `package.json` entry, and its README section and status line.

### Out of Scope

- Duplicate emails: the explicit check, the constraint translation and `409` (`fp-02d`).
- Login and tokens (`fp-02e`); token verification, `requireAuth` and `GET /auth/me` (`fp-02f`).
- Email verification, a blocklist of breached passwords, and signup rate limiting.
- Everything listed in [`overview.md`](../overview.md) Section 3.

## 3. Architecture & File Layout

```text
apps/api/
├── test-support/app.ts                              # composeTestApp({ database }) → composeApp with the real IdGenerator
└── src/
    ├── composition/composition-root.ts              # + idGenerator; identity module and its router
    ├── server.ts                                    # + randomUuidIdGenerator
    ├── shared/domain/
    │   ├── errors/invalid-value-error.ts            # InvalidValueError (base of value-object errors)
    │   ├── errors/validation-error.ts               # ValidationError, FieldIssue
    │   ├── validate-fields.ts                       # validateFields
    │   ├── id-generator.ts                          # IdGenerator port
    │   ├── id-generator.contract.ts
    │   └── fixed-id-generator.fake.ts
    ├── shared/infrastructure/
    │   ├── system/random-uuid-id-generator.ts       # crypto.randomUUID()
    │   └── http/
    │       ├── http-error.ts                        # HttpError, isHttpError, factories; − statusText
    │       ├── body-parser-error.ts                 # BodyParserError, isInvalidJson, isClientError
    │       ├── body-parser-error-handler.ts         # parser errors → badRequest / httpError
    │       ├── not-found-handler.ts                 # next(notFound('Route not found'))
    │       ├── error-logger.ts                      # logs unexpected errors only
    │       ├── server-error-handler.ts              # unexpected → internalServerError()
    │       ├── error-handler.ts                     # sends { error: HttpError }
    │       └── parse-request.ts                     # parseRequest
    └── contexts/identity/
        ├── domain/
        │   ├── password.ts                          # createPassword, MIN_/MAX_PASSWORD_LENGTH
        │   ├── password-hasher.ts                   # moved from application/ports/
        │   ├── password-hasher.contract.ts
        │   ├── in-memory-password-hasher.fake.ts
        │   ├── professional.ts                      # createProfessional aggregates; + createProfessionalWithPassword
        │   ├── professional.mother.ts               # aProfessional
        │   ├── professional-repository.contract.ts
        │   └── in-memory-professional-repository.fake.ts
        ├── application/commands/register-professional.ts
        └── infrastructure/
            ├── identity-module.ts                   # identityModuleBuilder({ database, idGenerator })
            └── http/
                ├── auth-router.ts                   # authRouterBuilder({ registerProfessional })
                └── signup/
                    ├── signup-controller.ts         # signupControllerBuilder({ registerProfessional })
                    └── signup-request-schema.ts     # signupRequestSchema
```

## 4. Detailed Flows & Contracts

### 4.1 `IdGenerator` (ADR-019)

- **Port** (`shared/domain/id-generator.ts`): `interface IdGenerator { generate(): string }`, returning a UUID.
- **Adapter:** `randomUuidIdGenerator`, backed by `node:crypto` `randomUUID()` (UUID v4).
- **Fake:** `fixedIdGenerator(id)` returns the given id on every call.
- **Contract:** "returns a valid UUID" (accepted by `createId`), run against the fake and the adapter. "Returns distinct ids" is an adapter-only case.

### 4.2 Validation (ADR-017)

- Every value object throws `InvalidValueError(message)`, whose message states the rule. Value objects do not know the field they fill.
- `validateFields(builders)` takes an object of field name → builder function. It runs every builder and collects each `InvalidValueError` as `{ field, message }`. If any failed, it throws one `ValidationError(issues)`; otherwise it returns the built values, typed per field. Any other error propagates unchanged.
- `createProfessional({ id, email, name, passwordHash })` builds `email` and `name` with one `validateFields` call. `createId` stays outside: an invalid id is a bug, not user input.
- `parseRequest(schema, data)` (`shared/infrastructure/http/parse-request.ts`):
  - returns the parsed, typed data, or throws `ValidationError` with one issue per Zod issue (`field` = the issue path joined with `.`, `message` = Zod's message, which never contains the value);
  - parses an absent body as `{}`.
- `ValidationError(issues)` carries the message `Validation failed` and its `issues: FieldIssue[]`. The signup controller maps it (4.7), so the response reads:

```json
{
  "error": {
    "status": 400,
    "message": "Validation failed",
    "details": [
      { "field": "email", "message": "Email must be a valid address of at most 254 characters" }
    ]
  }
}
```

### 4.3 Password (`domain/password.ts`)

- `createPassword(raw)` returns a branded `Password`, or throws `InvalidValueError` unless:
  - its length, counted with `countCodePoints`, is between `MIN_PASSWORD_LENGTH = 15` and `MAX_PASSWORD_LENGTH = 128`;
  - every character is printable ASCII or the space (U+0020–U+007E).
- The password is not trimmed: spaces are characters like any other.
- The error message states the rule and never contains the password: `Password must have between 15 and 128 printable ASCII characters`.

### 4.4 `createProfessionalWithPassword`

```ts
export async function createProfessionalWithPassword(
  { id, email, name, password }: CreateProfessionalWithPasswordProps,
  passwordHasher: PasswordHasher,
): Promise<Professional>;
```

- Validates `email`, `name` and `password` in one `validateFields` call, so every invalid field is reported at once.
- Then hashes the password with the given port and returns the `Professional`. Nothing is hashed if validation fails.

### 4.5 Command — `RegisterProfessional`

- **Factory:** `registerProfessionalBuilder({ professionalRepository, passwordHasher, idGenerator })`.
- **Input:** `{ name: string, email: string, password: string }`.
- **Steps:**
  1. Build the professional with `createProfessionalWithPassword({ id: idGenerator.generate(), ...input }, passwordHasher)`. A `ValidationError` propagates.
  2. Save it.
  3. Return `{ id }`.

### 4.6 Composition & Wiring (ADR-014)

- `identityModuleBuilder({ database, idGenerator })` builds `pgProfessionalRepositoryBuilder({ database })`, `argon2PasswordHasherBuilder()` and `registerProfessionalBuilder(…)`, and returns `IdentityModule { registerProfessional: RegisterProfessional }`. It holds no Express objects.
- `authRouterBuilder({ registerProfessional })` mounts `POST /auth/signup` on `signupControllerBuilder({ registerProfessional })`.
- `composeApp({ database, idGenerator })` builds the identity module and returns `createApp({ database, routers: [authRouterBuilder(identity)] })`.
- `server.ts` passes `randomUuidIdGenerator`. The `test-support/` helper passes the real generator too, so concurrent signups never collide on the id (ADR-019).

### 4.7 `POST /auth/signup`

- **Request schema (Zod, shape only):** `z.object({ name: z.string(), email: z.string(), password: z.string() })`. Unknown keys, including any `id`, are stripped.
- **Controller:** one `try/catch` (ADR-015, amended 2026-12-16). Inside, `parseRequest` on its first line, then `registerProfessional`, then `201`. It maps `ValidationError` with `next(badRequest(error.message, error.issues))` and passes anything else on with `next(error)`.
- **Responses:**
  - `201 Created` → `{ "id": "<uuid>" }`.
  - `400 Bad Request` → the validation format (4.2), from Zod (wrong or missing types) or from the domain (every invalid field).

### 4.8 Error responses (ADR-015, amended 2026-12-16)

- `HttpError` (`shared/infrastructure/http/http-error.ts`) is `interface HttpError { status: number; message: string; details?: FieldIssue[] }`, recognized by `isHttpError`: a plain object, not an `Error`, with a `status` and a `message`, so a body-parser error, which has both, is never taken for one. Every `HttpError` is created through a factory. This sub-phase adds the factories it uses: `badRequest(message, details?)`, `notFound(message)`, `internalServerError()` with its own message `'Something went wrong'`, and `httpError(status, message)` for a status decided outside our code.
- `statusText()` is removed: no body carries a status text any more.
- Each error middleware has one job, and every error reaches the end of the chain as `next(<factory>(...))`. Fixed messages are written where they are used.
- `bodyParserErrorHandler`, mounted right after `express.json()` so it sees only the parser's errors, passes on:
  - `badRequest('Invalid JSON payload')` for a malformed JSON body, since `JSON.parse` messages quote the body;
  - `httpError(status, message)` for another body-parser client error (`BodyParserError`), with the library's status and message;
  - any other error as is.
- `notFoundHandler` passes on `notFound('Route not found')`, so a missing route reads apart from a missing resource.
- `errorLogger` logs the stack of an error that is not an `HttpError`, and passes every error on.
- `serverErrorHandler` turns an error that is not an `HttpError` into `internalServerError()`.
- `errorHandler` takes an `HttpError` and answers `{ "error": <HttpError> }` with its status.
- Existing responses keep their status and become:

| Case                | Body                                                                    |
| :------------------ | :---------------------------------------------------------------------- |
| Unknown route       | `{ "error": { "status": 404, "message": "Route not found" } }`          |
| Malformed JSON body | `{ "error": { "status": 400, "message": "Invalid JSON payload" } }`     |
| Oversized body      | `{ "error": { "status": 413, "message": "request entity too large" } }` |
| Unexpected error    | `{ "error": { "status": 500, "message": "Something went wrong" } }`     |

## 5. Edge Cases

1. **Email casing and whitespace:** `Owner@Example.com ` is stored as `owner@example.com`.
2. **Several invalid fields:** `{ "name": "   ", "email": "bad", "password": "short" }` returns one `400` with three details: `email`, `name` and `password`.
3. **Wrong types:** a number as `name` or a missing `email` is rejected by Zod before the domain runs, with one detail per failing field.
4. **Missing body:** treated as `{}`, so the three fields are reported as missing.
5. **Password limits:** 14 characters are rejected, 15 and 128 are accepted, and 129 are rejected before hashing (bounding `argon2id` cost). A password with `ñ`, an accented letter or an emoji is rejected; one with spaces is accepted.
6. **Client-sent id:** an `id` in the body is ignored, and the response carries the generated one.
7. **Duplicate email:** not handled in this sub-phase (`500`); `fp-02d` answers `409`.
8. **Secrets hygiene:** passwords and hashes never appear in logs, responses or validation details.

## 6. Acceptance Criteria

Each criterion names the seam its tests go through (ADR-016). The removed seed, the moved `PasswordHasher` port and the reshaped repository test are structural changes (`tech-stack.md` §6, Refactoring).

- [x] **AC-1 (IdGenerator, unit):** the `IdGenerator` contract runs against the fixed fake and the adapter; an adapter-only case shows two calls return distinct ids.
- [x] **AC-2 (Domain validation, unit):**
  - `password.spec.ts` covers the length limits (14, 15, 128, 129) and the ASCII range (rejecting `ñ`, `é` and an emoji, accepting spaces and symbols);
  - each value-object spec (`email`, `professional-name`, `password`) asserts its error in full: an `InvalidValueError` with the exact message of this spec or of `fp-02a`, written as a literal, and no submitted value in it (`tech-stack.md` §6, Error Assertions). Superseded in `fp-02e`: the error class is enough, and AC-5 covers that no submitted value is echoed;
  - `professional.spec.ts` shows `createProfessional` reporting `email` and `name` together in one `ValidationError`, checked by its fields only;
  - `createProfessionalWithPassword` reports the three fields together and, when valid, stores a hash the `PasswordHasher` fake verifies against the password.

  `validateFields` is tested through these specs, with no spec of its own. Its "other errors propagate" branch cannot be reached from an entity, and stays an accepted gap (ADR-011).

- [x] **AC-3 (Contracts and fakes):**
  - the `PasswordHasher` contract runs against the in-memory fake and the `argon2` adapter (both unit); the `argon2`-only cases (random salt, `$argon2id$` prefix, unusable stored hashes) stay in their own block;
  - the `ProfessionalRepository` contract (save then find by email; `null` when absent) runs against the in-memory fake (unit) and `PgProfessionalRepository` (integration); its PostgreSQL-only cases (update by id, unique violation) stay in their own block until `fp-02d`;
  - `*.fake.ts`, `*.contract.ts` and `*.mother.ts` are excluded from the build, and importing one from production code fails lint.
- [x] **AC-4 (Command, unit):** with the in-memory fakes and the fixed `IdGenerator`:
  - valid input returns `{ id }` with the generated id;
  - invalid input throws a `ValidationError`; its fields are not inspected here.

  The test checks input → output only. That the registration is saved is not verified until the pending decision on test levels (`tech-stack.md` §6) settles where a command's state change is checked.

- [x] **AC-5 (`POST /auth/signup` integration):** through the `test-support/` helper over real PostgreSQL:
  - `201 { id }`, checked by status and response shape only. The test checks the endpoint's contract only and does not read back what was stored (`tech-stack.md` §6, pending decision on test levels): normalization is covered by AC-2, and persistence waits for that decision (AC-4);
  - `400` for invalid values (Edge Case 2), wrong types and a missing body: `error.status` expected through `StatusCodes.BAD_REQUEST`, `error.message` by shape (it is the `ValidationError`'s), and `error.details` checked by the fields that failed, not by their messages;
  - `400` for a 129-character password;
  - no submitted value appears anywhere in a `400` response.
- [x] **AC-5a (Error responses, integration):** `create-app.test.ts` shows the bodies of 4.8 for an unknown route, a malformed JSON body, an oversized body and an unexpected error: `status` through `StatusCodes` and every `message` by shape; the malformed JSON body does not appear in its response, and the `500` does not carry the original error's message.
- [x] **AC-6 (Seed removal):** `seed-professional.ts`, the `seed:professional` script and its README section are gone.
- [x] **AC-7 (Boundaries):**
  - `shared/**` imports nothing from `contexts/**`;
  - importing `express` in `identity-module.ts` fails lint;
  - only `composition/composition-root.ts` and `test-support/` assemble the identity module and its HTTP adapter (checked in review).
- [x] **AC-8 (Quality gates):** `npm run lint`, `format:check`, `typecheck`, `build` and the full test suite pass.
- [x] **AC-9 (English-only):** All code, tests, comments and docs are in English.
