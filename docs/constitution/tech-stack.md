# Tech Stack & Engineering Constitution — simple-calendar

## 1. Core Engineering Principles

1. **English-Only Repository Rule:** Every persistent repository artifact—documentation under `docs/`, source code, SQL migrations, tests, code comments, configuration files, and commit messages—must be written strictly in **English**.
2. **Backend-First Monorepo Delivery:** Complete and validate the `apps/backend` core before building the `apps/web` portal, while keeping repository layout and boundaries ready for both apps from day one.
3. **Explicitness Over Framework Magic:** Prefer plain parameterized SQL, clear layered boundaries, and dedicated configuration files over heavy abstractions or implicit ORM behavior.
4. **Test-Driven Development (TDD):** Build each vertical slice test-first in a **red → green** loop, with fast domain unit tests and real HTTP + PostgreSQL integration tests. Refactoring happens in review, outside the loop (ADR-016).

## 2. Monorepo Structure & Dependency Governance

The repository uses **npm workspaces** (`"workspaces": ["apps/*", "packages/*"]` in the root `package.json`).

```text
simple-calendar/
├── package.json              # Minimal root workspace manifest & global scripts
├── tsconfig.base.json        # Shared TypeScript compiler baseline
├── eslint.config.mjs         # Dedicated ESLint configuration
├── commitlint.config.mjs     # Dedicated commitlint configuration
├── .prettierrc               # Dedicated Prettier configuration
├── .husky/                   # Git hooks (pre-commit, pre-push, commit-msg)
├── docs/
│   ├── constitution/         # mission.md, tech-stack.md, roadmap.md
│   └── features/             # fp-XX-<name>/spec.md per Feature Phase (or overview.md + fp-XXa-<name>/spec.md sub-phases)
├── apps/
│   ├── backend/              # Domain modules and their entrypoints, scheduling core (built first)
│   │   ├── package.json      # Backend-only dependencies & scripts
│   │   ├── .env.example      # Backend environment template
│   │   ├── docker-compose.yml # Local & test PostgreSQL service (Compose project simple-calendar-backend)
│   │   ├── docker/postgres/  # Database init scripts (dev & test DBs)
│   │   ├── vitest.config.ts
│   │   ├── migrations/       # Plain .sql migrations managed by node-pg-migrate
│   │   ├── test-support/     # Shared integration test setup and the test app
│   │   └── src/
│   │       ├── modules/      # Pragmatic DDD bounded contexts as modules (identity, scheduling) and their shared kernel
│   │       ├── http-server/  # REST entrypoint: process lifecycle, composeApp, Express app and middlewares
│   │       └── shared/       # Imported from anywhere in src: configuration, database, HTTP errors, utilities
│   └── web/                  # Lightweight web portal (built after backend core)
│       └── package.json      # Frontend-only dependencies & scripts
└── packages/
    └── shared/               # Optional; created only when apps/backend & apps/web share contracts
```

### Dependency & Config Rules

- Each app/package maintains its own `package.json` declaring **only** its own dependencies so `apps/backend` and `apps/web` remain decoupled and independently deployable.
- Keep all `package.json` files lean: tool configurations (`tsconfig`, `eslint`, `prettier`, `vitest`) live in dedicated configuration files rather than inside `package.json`. Fields Node reads to resolve modules (`type`, `imports`, `exports`) stay in `package.json`, as Node offers no other place for them.
- Scope configurations to where they belong: monorepo-wide tooling lives at the root, while app-specific infrastructure and environment configs (such as Docker Compose, PostgreSQL init scripts, and `.env.example` for `apps/backend`) live inside their corresponding app directory.

## 3. Technology Stack

### 3.1 Backend (`apps/backend`)

- **Runtime & Language:** Node.js (v26+ / LTS), TypeScript (`strict: true`, native ESM).
- **HTTP Framework:** **Express 5** (native async error propagation, minimal middleware model).
- **HTTP Status Codes:** Use the `StatusCodes` constants from **`http-status-codes`** instead of numeric literals, in code and tests.
- **Boundary Input Validation:** **Zod** at the HTTP boundary for payload shape and primitive types only; every rule on values lives in the domain (see Section 4 for the validation boundary rule, ADR-017).
- **Database:** **PostgreSQL** (managed locally and for tests via Docker Compose).
- **Data Access:** **`pg` (`node-postgres`)** with plain parameterized SQL queries and explicit transaction helpers (`BEGIN` / `COMMIT` / `ROLLBACK`). No ORM.
- **Migrations:** **`node-pg-migrate`** configured with **plain `.sql` migration files** tracked in PostgreSQL.
- **Date & Timezone Handling:** **`date-fns` + `@date-fns/tz`** for DST-safe IANA timezone evaluation (e.g., `Europe/Madrid`). All persisted timestamps use `timestamptz` (UTC).
- **Authentication (`Professional`):** `professionals` table; professionals self-register through a public signup endpoint. Passwords hashed with **`argon2`** (`argon2id` with the library defaults; salt and parameters travel inside the hash); owner sessions authenticated via a stateless `HS256` JWT signed with **`jose`** and sent as `Authorization: Bearer <token>` (configurable expiration, default `8h`; no refresh tokens or server-side revocation in the MVP).
- **Cancellation Tokens:** Cryptographically random opaque tokens generated via Node's `crypto.randomBytes`.

**Pending decision — logging:** whether `console` is replaced by an asynchronous `Logger` port, with an in-memory fake and a contract (ADR-011), so tests assert on the fake instead of spying on `console`. To debate when logging needs grow (structured logs, levels) as the MVP does.

### 3.2 Future Web Portal (`apps/web`)

- **Stack Baseline:** Lightweight Single-Page Application (SPA) in **React + Vite + TypeScript**, consuming the REST API of `apps/backend` over HTTP/JSON.
- **Deferred Decisions:** UI component/CSS approach and client routing/state libraries will be decided when entering the web feature phases.

### 3.3 Tooling & Quality Gates

- **Test Runner:** **Vitest** (Jest-compatible API with native TypeScript and ESM support).
- **Static Checks:** `tsc --noEmit`, ESLint, Prettier.
- **Import Order:** enforced by ESLint `simple-import-sort` and fixed with `eslint --fix`. Imports form groups separated by a blank line: side-effect imports, `node:` built-ins, external packages, subpath aliases (`#…`), then same-folder relative imports (`./`), alphabetical within each group. Exports are sorted too.
- **Import Aliases:** code outside the current folder is imported through Node subpath imports declared in `apps/backend/package.json`, one per top-level folder: `#modules/*`, `#http-server/*`, `#shared/*` and `#test-support/*` (ADR-021). A new module adds no alias, and the path shows the level, so `#modules/shared/…` and `#shared/…` read apart. Never `../`: ESLint rejects parent-relative imports. Aliases resolve to `src/` under the `development` condition (`tsc` via `customConditions`, Vitest) and to `dist/` at runtime.
- **Git Hooks:** **Husky** + `lint-staged` (`pre-commit` auto-fixes lint and formatting on staged files with `eslint --fix` and `prettier --write`; `pre-push` workspace typecheck + affected unit tests via `vitest run --changed`; `commit-msg` validates the message with commitlint).
- **Commit Linting:** **commitlint** with `@commitlint/config-conventional` (`commitlint.config.mjs`). Enforced locally by the `commit-msg` hook and in CI by `.github/workflows/commitlint.yml`, which validates the pull request's commits and title on every pull request change, including title edits, because the title becomes the squash commit's subject.
- **Continuous Integration:** **GitHub Actions** (`.github/workflows/ci.yml`) runs lint, format check, typecheck, build, and the full test suite against PostgreSQL on every pull request and push to `main`.

## 4. Architecture & Validation Boundaries (`apps/backend`)

`apps/backend` follows a **pragmatic DDD modular monolith** architecture with explicit Bounded Contexts. Each bounded context is a module under `src/modules/` that encapsulates its own `domain/`, `application/`, and `infrastructure/` layers, and the entrypoints live apart from the modules (ADR-021, full record in [`docs/adr/0021-folder-structure.md`](../adr/0021-folder-structure.md)):

```text
apps/backend/src/
├── modules/
│   ├── compose-modules.ts   # composeModules({ database }): shared ports and every module, once per process
│   ├── identity/            # Professional provisioning & authentication
│   │   ├── domain/          # professional/: Professional entity, Email, ProfessionalName, Password; ports/ (ProfessionalRepository, PasswordHasher); errors/
│   │   ├── application/     # commands/ (register, authenticate), queries/ (read ports + DTOs), ports/ (tokens)
│   │   └── infrastructure/  # http/ (Express auth routes & requireAuth, Zod DTOs); crypto/ and persistence/, one folder per adapter (argon2, JWT, pg, in-memory fakes); module builder
│   ├── scheduling/          # Core calendar & appointment domain
│   │   ├── domain/          # CalendarSettings, Availability, BlockedPeriod, AvailableSlot, Appointment, grouped by aggregate
│   │   ├── application/     # commands/, queries/, ports/
│   │   └── infrastructure/  # http/ (Express routes, Zod DTOs), persistence/ (one folder per adapter), module builder
│   └── shared/              # Shared kernel, imported only inside modules/
│       ├── domain/          # Id<Entity>, ProfessionalId, validateFields; ports/ (Clock, IdGenerator); errors/ (ValidationError…)
│       └── infrastructure/  # http/ (parseRequest), system/ (one folder per clock and id adapter, fakes included)
├── http-server/             # REST entrypoint
│   ├── server.ts            # Process lifecycle: configuration, pool, composeModules, composeApp, listen, shutdown
│   ├── compose-app.ts       # composeApp({ database, modules }): HTTP adapters from the built modules, then the app
│   ├── create-app.ts        # The Express app: JSON body parsing, /health, routers, error middlewares
│   ├── middlewares/         # Error middlewares (body parser errors, route 404, logging, 500, sending)
│   └── health/              # GET /health
└── shared/                  # Imported from anywhere in src, grouped by topic
    ├── config/              # Environment loading
    ├── database/            # Database port, pg adapter, pool
    ├── http/                # HttpError and its status factories
    └── utils/               # Pure, dependency-free helpers grouped by family (type-checkers, string, date, array)
```

### Folder Boundaries

- **`src/` has three kinds of top-level folder:** `modules/`, one folder per entrypoint (`http-server/`; another entrypoint, such as a WebSocket server, is its sibling) and `shared/`.
- **A `shared/` folder is imported only by its siblings and their descendants**, never from above or outside: `modules/shared/` only inside `modules/`, `src/shared/` from anywhere in `src`. `domain/` and `infrastructure/` layers exist only inside `modules/`; `src/shared/` is grouped by topic.
- **Dependencies point one way:** an entrypoint imports `modules/` and `src/shared/`, `modules/` imports `src/shared/`, and `src/shared/` imports neither. Nothing in `modules/` or `src/shared/` imports an entrypoint, tests included: a module's HTTP test reaches the app through `test-support/` ([Composition & Wiring](#composition--wiring)). ESLint `no-restricted-imports` enforces these rules.
- **Controllers stay inside their module** (`infrastructure/http/`), so an endpoint's code lives next to its use cases and changing a feature touches one module.

### Inside a Module

Files are grouped by what owns them first and by kind second (ADR-021):

```text
modules/identity/
├── domain/
│   ├── professional/                         # One folder per aggregate, named after its root; never one per entity
│   │   ├── professional.ts (+ .spec, .mother)  # The model at the root: root entity, inner entities, value objects
│   │   ├── email.ts · password.ts · professional-name.ts (+ .spec)
│   │   ├── ports/                            # The repository and the ports its domain functions consume, each with its contract
│   │   └── errors/                           # The aggregate's domain errors
│   └── shared/                               # Only when several aggregates of the module share a concept; same layout
└── infrastructure/
    ├── persistence/
    │   ├── pg-professional-repository/        # One folder per adapter: the adapter, its own pieces (row types, DTOs) and its tests
    │   └── in-memory-professional-repository/ # Fakes are adapters too (Section 6, Test Doubles)
    ├── crypto/                               # argon2-password-hasher/, in-memory-password-hasher/
    ├── http/                                 # One folder per endpoint (HTTP Adapters)
    └── identity-module.ts
```

- **`domain/` has one folder per aggregate.** The aggregate's model sits at the folder's root; what it uses or throws goes in subfolders by kind, `ports/` and `errors/`, and another kind (such as `events/`) gets its own subfolder when it appears.
- **Concepts shared by several aggregates** of a module go in `domain/shared/`, with the same layout, under the level rule of [Folder Boundaries](#folder-boundaries). The kernel's `modules/shared/domain/` follows the same layout.
- **When a phase brings an inner entity with value objects of its own,** its spec decides between a subfolder inside the aggregate and splitting the aggregate.
- **`infrastructure/` has one folder per adapter of a port,** real or fake, inside its category (`persistence/`, `crypto/`, the kernel's `system/`). `http/` keeps one folder per endpoint, and the module builder stays at the root of `infrastructure/`.

### Layer Responsibilities

- **`domain/` (per module)**: Zero dependencies on Express, Zod, `pg` or `jose`, which ESLint rejects in every `modules/*/domain/`. Owns the module's entities, value objects, domain errors, and business invariants (e.g., in `scheduling`: slot generation, `scheduled` → `cancelled` transition, `slot.startAt > now`, 365-day horizon, overlap invariants).
- **`application/` (per module)**: Orchestrates use cases following a pragmatic CQS split (ADR-008):
  - `commands/`: operations that need the aggregate to enforce rules (`CreateAppointment`, `CancelAppointment`, `CreateBlockedPeriod`, `AuthenticateProfessional`, etc.). They load and save through domain repositories and own explicit transaction boundaries when more than one write must be atomic.
  - `queries/`: read ports returning DTOs shaped for a use (`GetAvailableSlots`, agenda listings, `findProfileById`, etc.).
  - `ports/`: technical ports consumed by the use cases (password hashing, token issuance, etc.).
- **`infrastructure/` (per module)**: Implements transport adapters under `http/` (Express 5 routers and boundary DTO validation with Zod), PostgreSQL persistence (`pg` queries + SQL locking), password hashing, token generation, and the module's builder.

### Cross-Context Isolation Rule (How `Professional` Spans Contexts)

- Concepts that appear in multiple contexts must **not** become a shared monolithic entity.
- In **`identity`**, `Professional` is modeled strictly for authentication and ownership (`id`, login identifier, `passwordHash`). It has no knowledge of schedules or appointments.
- In **`scheduling`**, `Professional` is referenced solely via a **`ProfessionalId` value object** (passed in from the authenticated boundary) and owns `CalendarSettings`, `Availability`, `BlockedPeriod`, and `Appointment`. `scheduling` must never import `identity` domain classes or query credential data.
- Contexts communicate by primitive/value-object IDs at application/HTTP boundaries (and optional auth guard injection) with zero circular dependencies.
- Each module exposes a framework-free module builder (see [Composition & Wiring](#composition--wiring)). Nothing outside a module imports its `domain/` or `application/`, and the [Folder Boundaries](#folder-boundaries) hold (enforced with ESLint `no-restricted-imports`).

### Ports & Code Style

- **A port lives in the innermost layer that consumes it, one file per port:**
  - repository ports live in their aggregate's `ports/` (`domain/professional/ports/professional-repository.ts`);
  - ports a domain function consumes live there too (`domain/professional/ports/password-hasher.ts`, used by `createProfessionalWithPassword`);
  - technical ports used only by use cases live in `application/ports/`;
  - read ports and their DTOs live in `application/queries/`;
  - cross-module ports (`Clock`, `IdGenerator`) live in `modules/shared/domain/ports/`.
- **Repositories are minimal and domain-oriented**: `findBy…` for what commands need, plus `save(entity)`. Data needed only for display goes through query services instead.
- **Functional style** (ADR-010):
  - value objects are branded types built by `createX(raw)`, which validates and throws one shared `InvalidValueError(message)` (`modules/shared/domain/errors/`) stating the rule; a value object gets its own error class only when some code must tell it apart. A value object does not know the field it fills (ADR-017);
  - entity ids share one value object: `type FooId = Id<'Foo'>`, a UUID built with `createId(raw)` (`modules/shared/domain/id.ts`), which infers the entity from the target type (`{ id: createId(raw) }` in a `Foo`). There is no per-entity validator or error, and ids of different entities still cannot be swapped;
  - entities are immutable `interface`s with pure functions; `createX(props)` takes raw primitive values and builds the entity's value objects itself, so the entity encapsulates its own validation. It builds them in one `validateFields({ field: () => createY(raw) })` call (`modules/shared/domain/validate-fields.ts`), which collects every `InvalidValueError` and throws one `ValidationError` listing `{ field, message }` for each invalid field. Ids are not aggregated: the application generates them, so an invalid id is a bug (ADR-017);
  - a domain function that needs a port receives it directly as an argument, never holds it or looks it up: `createProfessionalWithPassword(props, passwordHasher)` validates every field, including the password, and hashes it (double dispatch, ADR-017). Such a function may be `async`;
  - use cases and adapters (services) are built by functions that close over their dependencies and are named with a `Builder` suffix (`pgProfessionalRepositoryBuilder({ database })`, `authenticateProfessionalBuilder(deps)`). A builder with dependencies always takes a single destructured `deps` object typed by its own `XDeps` interface, even for one dependency, never positional parameters. Express routers, controllers and guards close over their dependencies too, so they are builders (`authRouterBuilder`, `signupControllerBuilder`, `healthRouterBuilder`; Section 4, HTTP Adapters). `createX` is reserved for entities and value objects (`createEmail`, `createProfessional`) and for plain factories of framework or infrastructure objects (`createApp`, `createPool`);
  - domain errors are classes, one per file in their owner's `errors/` folder: the aggregate's (`domain/professional/errors/`) or the kernel's (`modules/shared/domain/errors/validation-error.ts`), so every defined error is visible at a glance;
  - test fakes follow Section 6, Test Doubles;
  - named functions are `function` declarations, returned closures included (`return async function authenticateProfessional(…)`); arrow functions are for callbacks only. ESLint `func-style` enforces the assignment case.
- **Naming:** a dependency is named after its role, not its contents: `professionalRepository`, not `professionals` (which reads as a collection).
- **Type order in a use case file:** input, result and the use case signature first; the dependencies interface last, right before the factory.
- **Persistence rows:** a repository's row type and its row ↔ entity mappers live in their own file next to the adapter (`persistence/professional-row.ts`).
- **Database access:** everything that runs queries (repositories, the health check) receives a `Database` (`src/shared/database/database.ts`), a single `query<T>(sql, values?)` that returns the rows, for reads and writes alike. It is built with `pgDatabaseBuilder({ pool })` over the one pool. Only the code that creates the pool (`http-server/server.ts`, other entrypoints) knows `Pool`.
- `interface` is preferred over `type` wherever the language allows it.
- **Shared utilities over inline checks**: recurring checks and helpers live in `src/shared/utils/`, one file per family (`type-checkers.ts`, `nullable.ts`, `string.ts`, `array.ts`, and `date.ts` when needed), named in the singular. Text lengths are counted with `countCodePoints` from `string.ts`, never with `String#length` or an inline `[...value].length`. Types that may be absent are written `Nullable<T>` rather than `T | null`. Code calls them instead of repeating explicit comparisons (e.g. `!isNil(value)` rather than `value !== undefined` or `value === null`). Utilities are pure and dependency-free, so any layer, `domain/` included, may import them. They move to `packages/shared` once `apps/web` needs them.
- **Comments only for the non-obvious**: no file headers and no comments that restate the code, its names or the spec. A comment is written only when it adds information the implementation cannot show (a library quirk, a non-obvious constraint, a port contract).
- **Non-deterministic sources are injected**: current time (`Clock`) and new ids (`IdGenerator`) enter the domain and use cases only through ports.
- **Entity ids** are UUID v4, generated by the application through `IdGenerator` (`randomUuidIdGenerator`, `crypto.randomUUID()`) before the entity is built; never by the client or by database defaults. A creation request never carries an id (ADR-019, full record in [`docs/adr/0019-entity-ids.md`](../adr/0019-entity-ids.md)).

**Pending decision — Result types for expected errors:** whether expected failures (validation, duplicates, invalid credentials) are returned as typed `Result` values instead of thrown errors, so the compiler forces callers to handle them. To debate once the `identity` context is complete (after `fp-02f`); if adopted, `identity` is refactored first.

### Validation Separation Rule

Full record in [ADR-017](../adr/0017-validation.md).

- **HTTP Boundary (`infrastructure/http`)**: Zod validates **only the request's structure and primitive types** (which fields exist and whether each is a string, number, boolean, object or array). No lengths, formats, regexes, enums, ranges or transformations such as trimming: those are domain rules, and repeating them in Zod creates a second source of truth.
- **Domain & Application (`domain/`, `application/`)**: Value objects, entities, and use cases enforce **every rule on values and all business invariants** (lengths, formats, normalization, slot alignment, past/active-slot rejection, 1-year horizon, zero overlaps, cancellation authority). Entities report every invalid field at once through `ValidationError`. Business rules must not live exclusively in HTTP middleware.
- **Database (`migrations/`)**: The schema carries **only integrity and concurrency constraints** (`PRIMARY KEY`, `NOT NULL`, `FOREIGN KEY`, `UNIQUE`, `EXCLUDE`). Format and business rules on values (email normalization, name length, ranges, etc.) live only in the domain; no `CHECK` constraint duplicates them.

### HTTP Adapters (Express)

How an endpoint is written inside a module's `infrastructure/http/` (ADR-015, full record in [`docs/adr/0015-express-api-conventions.md`](../adr/0015-express-api-conventions.md)). Wiring is settled in [Composition & Wiring](#composition--wiring).

- **One folder per endpoint, from the first one.** It holds the endpoint's controller (`signup/signup-controller.ts`, `signupControllerBuilder({ registerProfessional })`) and its request schema (`signup/signup-request-schema.ts`). One router per resource (`auth-router.ts`, `authRouterBuilder(deps)`) only mounts controllers. Guards are files of their own in `http/` (`require-auth.ts`, `requireAuthBuilder`).
- **The controller owns its endpoint:** it parses the request, calls its use case, shapes the response and maps errors.
- **Explicit error mapping in each controller.** The controller's body is one `try/catch`. Every error it knows, `ValidationError` (from `parseRequest` or the domain, ADR-017) and each business error its use case can throw (`EmailAlreadyRegisteredError`, `InvalidCredentialsError`, …), is translated with a status factory and passed on with `next`: `next(badRequest(error.message, error.issues))`, `next(conflict(error.message))`. Anything else goes on with `next(error)`. A mapping is repeated even when another controller maps the same error the same way; there are no shared mapping helpers or tables.
- **`HttpError`** (`src/shared/http/http-error.ts`) is a plain interface, `{ status: number; message: string; details?: HttpErrorDetail[] }`, where `HttpErrorDetail` is `{ field: string; message: string }`, the response body's own contract (`src/shared/` cannot import the domain's `FieldIssue`, which has the same shape; ADR-021). It is built by one factory per status (`badRequest(message, details?)`, `notFound(message)`, `conflict(message)`, …), each added when a phase first needs it. Every `HttpError` is created through a factory, never as an object literal. `message` is the translated error's own `message`; a fixed message is written where it is used (`notFound('Route not found')` in `notFoundHandler`), and `internalServerError()` holds its own.
- **Errors are translated where they are known, and each error middleware has one job** (`http-server/middlewares/`). Every error reaches the end of the chain as `next(<factory>(...))`:
  - controllers translate the domain errors they know (above);
  - `bodyParserErrorHandler`, mounted right after `express.json()` so it sees only the parser's errors, translates a malformed JSON body as `badRequest('Invalid JSON payload')`, since `JSON.parse` messages quote the body, and another client error (`BodyParserError`, `413`, `415`, …) as `httpError(status, message)` with the library's status and message. `httpError(status, message)` is only for a status decided outside our code; everything else uses a named factory;
  - the route fallback `notFoundHandler` passes on `notFound('Route not found')`, so a missing route reads apart from a missing resource;
  - `errorLogger` only logs: an error that is not an `HttpError` is unexpected, so its stack is logged; client errors are not;
  - `serverErrorHandler` only converts: an error that is not an `HttpError` becomes `internalServerError()`;
  - `errorHandler` only sends: the `HttpError` with its status as `{ "error": <HttpError> }`.
- **Validation on the controller's first line:** `parseRequest(schema, request.body)` (`modules/shared/infrastructure/http/parse-request.ts`), inside the controller's `try`, returns the typed, parsed data or throws `ValidationError`, with `field` set to the Zod issue's path joined with `.`. An absent body is parsed as `{}`. No validation middleware.
- **Request schemas** live in their own file in the endpoint folder and declare only structure and primitive types (`z.object({ email: z.string() })`). Unknown keys are stripped (Zod's default).
- **Response bodies are always JSON objects:**
  - a single resource is the plain object;
  - a collection is `{ "data": [...] }`, plus `"meta"` once pagination exists; never a bare top-level array;
  - an error is the `HttpError` inside an `error` wrapper, `{ "error": { "status": <code>, "message": "<cause>", "details"?: [{ "field", "message" }] } }`; a validation error is `400` with `"message": "Validation failed"` and one detail per invalid field, never echoing submitted values;
  - stack traces and original errors never appear in a response, in any environment; they go to the log.

### Composition & Wiring

Pure DI, with no container, decorators or module-level construction (ADR-014, amended by ADR-021; full records in [`docs/adr/0014-wiring-and-composition-root.md`](../adr/0014-wiring-and-composition-root.md) and [`docs/adr/0021-folder-structure.md`](../adr/0021-folder-structure.md)).

- **One composition root per process, at its entry point.** Each CLI is its own. The REST API's root is split in three files:
  - `http-server/server.ts` owns the process lifecycle: it reads the configuration, builds the pool and its `Database`, calls `composeModules` and then `composeApp`, listens and owns shutdown (`pool.end()`);
  - `modules/compose-modules.ts` exports `composeModules({ database })`: it builds the shared ports (`randomUuidIdGenerator`, later the `Clock`) and every module, once per process, and returns `interface Modules` with one field per module (`identity: IdentityModule`). It is the only code that builds modules, so another entrypoint in the same process reuses the same ones;
  - `http-server/compose-app.ts` exports `composeApp({ database, modules })`: it builds the HTTP adapters from the built modules and returns `createApp({ database, routers })`. It builds no module, reads no environment and never listens.
- **One PostgreSQL pool per process**, shared by every entry point in that process. Separate processes have one pool each, and the sum of their `max` values fits PostgreSQL's `max_connections`.
- **Modules are framework-free.** `<module>ModuleBuilder(deps)` (`modules/<module>/infrastructure/<module>-module.ts`):
  - receives only process-wide resources and shared ports, and builds the module's own adapters and use cases;
  - returns an explicit `interface <Module>Module` (`IdentityModule`) with one field per exposed use case, typed by the use case's signature type (`registerProfessional: RegisterProfessional`);
  - exposes a use case only once an adapter or another module uses it, and keeps everything else it builds (repositories, adapters) private;
  - never receives or returns framework objects, and ESLint rejects `express` imports in `modules/*/infrastructure/*-module.ts`. Another module gets what it needs as plain functions.
- **Transport adapters live in `modules/<module>/infrastructure/http/`**, apart from the module builder, and are built from the use cases they need (`authRouterBuilder({ registerProfessional })`). Express guards are built the same way (`requireAuthBuilder`). Another transport gets its own folder and reuses the same module builder.
- **Hierarchical composition when a module grows:** a module builder starts as one file. When it becomes hard to read, it splits by kind into `infrastructure/composition/` (`build-repositories.ts`, `build-queries.ts`, `build-commands.ts`, …), and the module file only combines them. A module that keeps growing after the split signals a context boundary to review.
- **Tests compose their own graph:** use cases with fakes (Section 6). HTTP integration tests reach the app through `test-support/app.ts`, the only bridge from a module's tests to the entrypoint: `composeTestApp({ database })` runs `composeApp({ database, modules: composeModules({ database }) })` over the test `Database`, so they run the real modules and the real `IdGenerator` (concurrent creations never collide on the id) without duplicating the wiring.

**Pending decision — fixed shared ports in HTTP tests:** `composeModules` builds the shared ports itself, so an HTTP test cannot pass a fixed one, such as a `Clock`, through `composeTestApp`. To settle in the spec of the first phase with a `Clock` (`fp-02e`, token expiration).

## 5. Concurrency & Data Integrity Strategy

- Preventing double-bookings and `BlockedPeriod` / `Appointment` overlaps **must not** rely solely on application-level "check-then-insert" reads.
- Write use cases (`CreateAppointment`, `CreateBlockedPeriod`) must enforce atomicity inside a PostgreSQL transaction using database-level concurrency control (e.g., PostgreSQL `EXCLUDE USING gist` range constraints on active `scheduled` appointments and/or transactional advisory/row locks) so concurrent requests for the same time window fail deterministically with a conflict error.
- **Rules over a set of entities** (a unique email, no overlapping appointments) are checked explicitly in the use case, so the rule reads where the use case is written (`findByEmail` → `EmailAlreadyRegisteredError`). The database constraint (`UNIQUE`, `EXCLUDE`) is the backstop for concurrent requests: the repository translates its violation into **the same domain error**, documents it on the port method (`@throws`), and the port's contract suite requires it from the fake and the real adapter. Nothing above the repository knows PostgreSQL error codes (ADR-018).
- Repositories insert new entities with a plain `INSERT`, never an upsert, and reject a repeated id with the shared `IdAlreadyInUseError` (`modules/shared/domain/errors/`), which the port's contract requires. No controller maps it: a repeated id is a bug, so it answers the generic `500` and is logged. An update gets its own method when a phase first needs one.

## 6. Testing Strategy (TDD)

Test files live next to the source file they test, and the suffix sets their type: `*.spec.ts` for unit tests and `*.test.ts` for integration tests. Shared integration setup lives in `apps/backend/test-support/`. Test files are excluded from the build.

Vitest globals (`describe`, `it`, `expect`, `vi`, hooks) are enabled and test files do not import them, a deliberate exception to the explicitness principle (Section 1) that keeps tests short. Only test code may use them, that is test files, contracts and `test-support/`: ESLint `no-restricted-globals` rejects them elsewhere, and `tsconfig.build.json` leaves out their types, so production code using one fails to compile.

1. **Unit Tests (`domain/` & pure `application/`):**
   - Fast, in-memory, deterministic (injected clock `now` for time-sensitive rules).
   - Must cover DST transitions, multi-interval daily availability, slot boundary edge cases (e.g., active slot at `10:35` for `10:30–11:00`), 365-day horizon, overlap rules, and cancellation authorization.
2. **Integration Tests (`infrastructure/` + HTTP API):**
   - Executed with Vitest against a real PostgreSQL instance (Docker Compose) with migrations applied. Every test that writes to the database empties the tables it uses in `beforeEach`, so no case depends on data another case left.
   - Must verify HTTP status codes, Zod error responses, auth enforcement, SQL persistence, and concurrent double-booking protection.
   - Repository tests verify the port's contract (what goes in through `save` comes back out through `findBy…`), not storage details the entity does not expose, such as database-managed audit columns.
   - Guarantees that only PostgreSQL provides (`EXCLUDE` overlaps, concurrency, transactions, constraints) are proven against the real database, with integration acceptance criteria agreed in each feature's spec (e.g. N parallel bookings of one slot: exactly one `201`, the rest `409`). A concurrency test forces the race on every run, for example by holding a lock until every request waits on it. One that depends on timing can pass with the guarantee broken, so it is not written.
   - Adapters (`pg`, `argon2`, `jose`) are tested against the real library, never against a double of it.
   - **HTTP layer** (ADR-015): each endpoint is tested only through HTTP, over the real module and the test database: its success, its mapped errors and its validation format. Behaviour shared by every route (route 404, malformed JSON, oversized body, generic `500`) is tested once through the app in `create-app.test.ts`, which holds nothing else: each endpoint, `/health` included, has its own test file next to its router or controller; the generic `500` through a dedicated test-only router that throws, since no endpoint throws an unexpected error on demand. Shared HTTP pieces (the error middlewares, `notFoundHandler`, `parseRequest`, the `HttpError` factories) have no unit tests of their own, and routers are never tested with fake use cases.

**No manual local checks** (ADR-020): a phase is validated by its automated tests, and nobody boots the API by hand to try an endpoint. Each endpoint is covered by its HTTP contract test; flows that chain endpoints wait for the decision below.

**Pending decision — test levels:** whether tests split into adapter integration tests (against real components such as PostgreSQL), HTTP contract tests (one endpoint's request and response) and end-to-end flow tests that chain operations (signup → login → `GET /auth/me`). Until it is settled, an HTTP test checks only its endpoint's contract and never reads back what the endpoint stored. It also settles where a command's state change is verified: until then, a command's unit test checks input → output only (`registerProfessional` returns `{ id }` or throws `ValidationError`), so nothing verifies that a registration is saved. Khorikov places such orchestrating code in integration tests that check the database's final state. To debate after `fp-02e`, once login gives a flow to chain.

### Test Doubles

The reasoning, the options considered and the sources are in [ADR-011](../adr/0011-test-doubles.md).

- **Only ports are replaced.** Domain and application code is never doubled, and modules are never mocked (`vi.mock`).
- **Use cases are tested with fakes:** one hand-written, reusable fake per port, created fresh inside each test (no module-level fakes, no reset in `beforeEach`). Ports for non-deterministic sources (`Clock`, `IdGenerator`) get trivial fixed-value fakes.
- **Every fake passes a contract suite shared with the real adapter.** `<port>.contract.ts` exports a function that takes a factory and declares the port's tests. The fake's `*.spec.ts` and the real adapter's `*.test.ts` both call it. Behaviour any implementation of the port should share goes in the contract, even when PostgreSQL is what enforces it (a repeated id, a repeated email). What only the real adapter does, such as concurrency, transactions or the format of an `argon2` hash, stays in a separate block of its test.
- **No doubles of third-party code.** A path that cannot be triggered with the real library (e.g. a failing `ROLLBACK`) stays untested and is accepted as a known gap.
- **Assert on outputs and state.** A test states the expected result, never only what must not happen: `rejects.not.toThrow(X)` passes with any other failure. When the expected error has no name yet, the port declares it first. Interaction assertions (`toHaveBeenCalledWith`, spies) are only for a call that is itself the required observable behavior, or one the spec names. `vi.spyOn(console)` to silence an expected log is allowed.
- **Naming and placement:** a fake is an adapter of its port, so it lives in `infrastructure/`, in its own adapter folder beside the real adapter's ([Inside a Module](#inside-a-module)), and is named like the real adapter with an `in-memory` prefix and a `.fake.ts` suffix (`infrastructure/persistence/in-memory-professional-repository/in-memory-professional-repository.fake.ts`, beside `persistence/pg-professional-repository/`). The contract stays next to its port (`domain/professional/ports/professional-repository.contract.ts`). Fixed-value fakes of non-deterministic ports are named after their behavior instead (`modules/shared/infrastructure/system/fixed-id-generator/fixed-id-generator.fake.ts`); their contract holds what both sides guarantee ("returns a valid UUID"), and what only the real adapter does ("returns distinct ids") stays in the adapter's own block. A real adapter that needs no external service (`argon2`) runs its contract in a `*.spec.ts`. `*.fake.ts`, `*.contract.ts` and `*.mother.ts` files are excluded from the build (`tsconfig.build.json`), and ESLint lets only test files, fakes, contracts and mothers import them.
- Fakes and contracts are written when a test first needs them, not ahead of time.

### Test Data

The reasoning, the options considered and the sources are in [ADR-013](../adr/0013-test-data.md).

- **One creation function per entity**, `a<Entity>(overrides)` / `an<Entity>(overrides)`, with fixed defaults. It always returns `createX({ ...defaults, ...overrides })`, so every value goes through domain validation.
- **Overrides are typed as the entity's creation props** (`Partial<CreateProfessionalProps>`), never as the entity, so state that creation does not accept cannot be overridden. Overrides carry only what is relevant to the test; a test that needs every field calls `createX` directly.
- **States are reached through domain behavior, never written.** A test applies the domain's transitions (`cancelAppointment(anAppointment(), …)`). Repetition inside a file becomes a local helper; a state needed by a second file moves to the mother (`aCancelledAppointment()`), still built with transitions.
- **Defaults are fixed literals; no faker.** Randomness, if ever needed, comes through property-based testing in its own debate.
- **A test never relies on a default:** a value it asserts on or depends on is passed explicitly or read from the created object (`professional.email`).
- **No mothers for value objects**, except composite ones that are costly to build. **No `createMany`** until a test needs it; the differences between items stay visible in the test.
- **Naming and placement:** `<entity>.mother.ts` next to the entity, in its aggregate folder (`domain/professional/professional.mother.ts`). Like `*.fake.ts`, it is excluded from the build and only test files, fakes, contracts and other mothers import it.
- Mothers are written when a test first needs them. An entity's own spec keeps literal props, since there every value is relevant.

**Pending decision — property-based testing:** whether invariant-heavy rules, such as slot generation in `scheduling` (no overlaps, alignment, past and 365-day bounds across DST), add `fast-check` property tests alongside example tests. To debate before that phase's spec.

### Error Assertions

- **Value objects are tested in full:** their spec asserts the error class and its exact message, written as a literal taken from the feature spec, plus that no submitted value appears in it. The message is the value object's contract, unlike a response's `message`, which is checked by shape only.
- **Everywhere else, the error type is enough:** entities, use cases and adapters assert the class they throw (`ValidationError`, `EmailAlreadyRegisteredError`, …) without inspecting messages. HTTP tests check the status, then the body's `error`: its `status` through `StatusCodes`, its `message` by shape only (`expect.any(String)`), since the message is for people and clients act on the status, and the fields in `details` when the spec names them; per-field messages are never inspected. Where a message exists to hide something, the test asserts that it stays hidden: a malformed JSON body is not echoed, and a `500` does not carry the original error's message.

### Refactoring

Refactoring is not part of the red → green loop: it comes from the `code-review` findings the user accepts, applied during Validation. The loop and the review step are defined by the `sdd-workflow` skill; the reasoning, the options considered and the sources are in [ADR-016](../adr/0016-refactoring-in-the-tdd-loop.md).

A **structural change the spec agrees** (renaming a function or type, moving a file, moving existing test coverage to another file) is not a behavior, so it has no red step: the tests stay green before and after, and it goes in its own `refactor:` commit when the slice first needs it. Moved tests are written before the old ones are deleted, and may pass on their first run.

## 7. Lightweight Architecture Decision Records (ADRs)

| ID          | Decision                                                                                   | Rationale                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| :---------- | :----------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ADR-001** | TypeScript end-to-end with `npm workspaces`                                                | Single language across API and future web portal without extra monorepo tooling; per-app `package.json` keeps dependencies isolated.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **ADR-002** | Express 5 + Zod at HTTP boundary                                                           | Familiar, minimal HTTP layer with native async error handling; Zod handles boundary shape/primitive validation and TypeScript type inference while domain invariants stay in `domain/`/`application/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **ADR-003** | PostgreSQL + plain SQL (`pg`) + `node-pg-migrate` (`.sql`)                                 | Transparent SQL, zero ORM magic, direct access to PostgreSQL transactions and exclusion/locking features for overlap safety, and plain SQL migrations without external binaries.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **ADR-004** | `date-fns` + `@date-fns/tz` with UTC `timestamptz`                                         | Reliable DST-aware IANA timezone calculations for weekly availability rules paired with unambiguous UTC storage.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **ADR-005** | Professional self-signup + `argon2id` + `jose` JWT as `Bearer` token                       | Professionals register themselves with email and password; passwords are hashed with `argon2id`, so no raw password is ever stored or configured. `Bearer` transport keeps auth explicit and simple to test; `jose` is ESM-native, dependency-free, and requires explicit algorithms. Cookie transport may be revisited in `fp-08` without changing JWT verification.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **ADR-006** | Vitest + dedicated root/workspace config files                                             | Jest-compatible ergonomics with native ESM/TypeScript speed and lean `package.json` manifests.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **ADR-007** | Pragmatic DDD bounded contexts (`identity`, `scheduling`)                                  | Encapsulates `domain/`, `application/`, and `infrastructure/` inside each context; contexts reference cross-boundary actors solely by `ProfessionalId` without sharing monolithic entities. Amended by ADR-021: contexts live in `src/modules/` as modules, with the shared kernel in `modules/shared/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **ADR-008** | Pragmatic CQS: minimal domain repositories + read-side query services                      | Commands load and save aggregates through repositories limited to `findBy…` and `save`, so ports stay small and domain-oriented. Reads for display go through query services returning DTOs (e.g. a profile never loads the password hash). Same tables and pool: no projections or separate read stores until a real need appears.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **ADR-009** | Superseded by ADR-014: contexts exposed as modules assembled by the composition root       | `createApp({ pool, routers })` stays generic and `shared/` never depends on contexts. Each context exposes a module factory (routers plus guards such as `requireAuth`) that `server.ts` wires, so contexts reuse each other only through what modules expose.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **ADR-010** | Functional style, `interface` over `type`, injected non-determinism                        | Branded value objects with `createX`, immutable entities with pure functions, and factory closures for dependency injection continue the `fp-01` style and keep fakes trivial. `Clock` and `IdGenerator` ports keep the domain pure and tests deterministic; ids are generated by the application, not by database defaults. Amended by ADR-017: value-object errors extend `InvalidValueError`, and entities aggregate them into one `ValidationError`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **ADR-011** | Fakes verified by shared contract suites; no doubles of third-party code                   | Use-case tests stay fast and run in `pre-push` without Docker, contract suites shared with the real adapter keep each fake faithful, and guarantees only PostgreSQL provides are proven against it. Amended by ADR-021: a fake lives in its own adapter folder in `infrastructure/`. Amended on 2026-12-22: behaviour any implementation should share goes in the contract, even when PostgreSQL enforces it. Full record: [`docs/adr/0011-test-doubles.md`](../adr/0011-test-doubles.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **ADR-012** | Rejected: dropping the `Builder` suffix from service factories                             | Without the suffix, a use-case factory (`authenticateProfessional(deps)`) collides with the function it returns and with the variable that holds it. Adapters would not collide, since their instances are named by role, but a `makeX` prefix or a suffix kept only on use cases would bring back two conventions. Section 4 keeps the suffix.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **ADR-013** | Test data through `a<Entity>(overrides)` creation functions that go through the domain     | Overrides typed as creation props keep every test entity valid and make state impossible to write; states are reached through domain transitions, so the mother does not grow a method per state. Fixed literals over faker for reproducible tests. Full record: [`docs/adr/0013-test-data.md`](../adr/0013-test-data.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **ADR-014** | Framework-free context modules assembled by one composition root per process               | Each module builds its own adapters and use cases and exposes only use cases through an explicit interface. Transport adapters live in `infrastructure/http/`, so another entry point reuses the same module, and one pool serves the whole process. Pure DI, no container. Supersedes ADR-009. Full record: [`docs/adr/0014-wiring-and-composition-root.md`](../adr/0014-wiring-and-composition-root.md). Amended by ADR-021: `composeModules` builds every module once per process and `composeApp({ database, modules })` builds only the HTTP side; module tests reach the app through `test-support/`.                                                                                                                                                                                                                                                                                                                                  |
| **ADR-015** | Express conventions: one controller per endpoint, explicit error mapping, typed validation | Each endpoint folder keeps request parsing, use case call, response and error mapping together; mappings are repeated per controller rather than hidden in shared helpers. `parseRequest` on the controller's first line makes the validated type visible to the compiler. Controllers map every error they know with `next(<status factory>(error.message))`; errors are `{ error: { status, message, details? } }`, a plain `HttpError` interface, with no stack traces (amended 2026-12-16 to follow the user's earlier backend); endpoints are tested only through HTTP with the real module. Full record: [`docs/adr/0015-express-api-conventions.md`](../adr/0015-express-api-conventions.md).                                                                                                                                                                                                                                         |
| **ADR-016** | Refactoring happens in review, outside the red → green loop                                | Agents rarely refactor inside the loop, and spec and plan mode settle the design up front, so the loop only proves each behavior (test seen failing, then minimal code). `code-review` findings the user accepts are applied, each in its own commit. The loop lives in `sdd-workflow`, which no longer cites the `tdd` skill. Full record: [`docs/adr/0016-refactoring-in-the-tdd-loop.md`](../adr/0016-refactoring-in-the-tdd-loop.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **ADR-017** | Validation: shape at the boundary, rules aggregated in the domain                          | Zod checks only structure and primitive types, so no rule has two sources of truth. Entities build their value objects in one `validateFields` call and throw one `ValidationError` listing every invalid field, which each controller maps to `400` with `details[{ field, message }]` (amended 2026-12-16). A domain function receives a port it needs as an argument (`createProfessionalWithPassword(props, passwordHasher)`). Passwords: 15–128 printable ASCII characters (NIST SP 800-63B-4). Amends ADR-010 and ADR-015. Full record: [`docs/adr/0017-validation.md`](../adr/0017-validation.md).                                                                                                                                                                                                                                                                                                                                    |
| **ADR-018** | Rules over a set: explicit check in the use case, database constraint as backstop          | Uniqueness cannot be checked by one entity, and only the database guarantees it under concurrency. The use case checks it explicitly so the rule reads there (Khorikov: domain purity over completeness); the repository translates the constraint's violation into the same domain error for the race, documented with `@throws` on the port and required by its contract. The common practice in Rails, Django and Laravel: a validation for the message, a unique index for the guarantee.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **ADR-019** | Entity ids generated by the application as UUID v4                                         | Collisions are negligible (about n²/2¹²³), while client ids bring repeated or chosen ids to defend against on every endpoint, database ids arrive too late for a domain that builds complete entities, UUID v7 reveals creation time for no gain at this scale, and prefixes duplicate the compile-time `Id<Entity>` brand. Full record: [`docs/adr/0019-entity-ids.md`](../adr/0019-entity-ids.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **ADR-020** | No manual local end-to-end checks; endpoints are validated by their HTTP contract tests    | The HTTP test already runs the production composition (`composeApp`) over real PostgreSQL, so booting the API by hand to call one endpoint adds only process startup and `.env` loading, checked once in `fp-02b`, and leaves rows in the development database. Flows that chain endpoints are left to the pending decision on test levels (§6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **ADR-021** | Backend folders: modules, entrypoints and shared code by level                             | `src/` splits into `modules/` (bounded contexts with their own HTTP adapters, plus the `modules/shared/` kernel), one folder per entrypoint (`http-server/`) and `shared/` (configuration, database, HTTP errors, utilities), so the Express app no longer mixes with what modules use. A `shared/` folder is imported only by its siblings and their descendants, and entrypoints import modules but never the reverse, enforced by ESLint. Controllers stay in their module for cohesion. `composeModules` builds every module once per process; `composeApp` only adapts them to HTTP. Inside a module, `domain/` has one folder per aggregate (its model at the root, `ports/` and `errors/` beside it) and `infrastructure/` one folder per adapter, fakes included. The workspace is renamed `apps/backend`. Amends ADR-007, ADR-011 and ADR-014. Full record: [`docs/adr/0021-folder-structure.md`](../adr/0021-folder-structure.md). |

Phase names in ADR-011 to ADR-016 predate the split of `fp-02` on 2026-12-14 (ADR-015's Consequences were realigned in `fp-02b`): their `fp-02b` (signup) is now `fp-02c`, their `fp-02c` (login) is `fp-02e`, and their `fp-02d` (access) is `fp-02f`. The test infrastructure they assign to the signup phase arrives with `fp-02c`.

Specs and ADR bodies written before ADR-021 (the phases up to `fp-02c`, ADR-011 to ADR-020) cite the earlier layout: `apps/api`, `src/contexts/`, `src/composition/`, `src/server.ts`, `shared/domain/` and `shared/infrastructure/`. ADR-021 maps each one to its new place.

**Pending decision — ADR layout:** full ADRs live in `docs/adr/` from ADR-011 on. Open: whether ADR-001 to ADR-010 move there too, and whether domain vocabulary moves from `mission.md` to a `GLOSSARY.md` as the `domain-modeling` skill expects.
