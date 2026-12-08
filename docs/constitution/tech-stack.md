# Tech Stack & Engineering Constitution — simple-calendar

## 1. Core Engineering Principles

1. **English-Only Repository Rule:** Every persistent repository artifact—documentation under `docs/`, source code, SQL migrations, tests, code comments, configuration files, and commit messages—must be written strictly in **English**.
2. **Backend-First Monorepo Delivery:** Complete and validate the `apps/api` backend core before building the `apps/web` portal, while keeping repository layout and boundaries ready for both apps from day one.
3. **Explicitness Over Framework Magic:** Prefer plain parameterized SQL, clear layered boundaries, and dedicated configuration files over heavy abstractions or implicit ORM behavior.
4. **Test-Driven Development (TDD):** Build each vertical slice using **Red-Green-Refactor** with fast domain unit tests and real HTTP + PostgreSQL integration tests.

## 2. Monorepo Structure & Dependency Governance

The repository uses **npm workspaces** (`"workspaces": ["apps/*", "packages/*"]` in the root `package.json`).

```text
simple-calendar/
├── package.json              # Minimal root workspace manifest & global scripts
├── tsconfig.base.json        # Shared TypeScript compiler baseline
├── eslint.config.mjs         # Dedicated ESLint configuration
├── .prettierrc               # Dedicated Prettier configuration
├── .husky/                   # Git hooks (pre-commit, pre-push)
├── docs/
│   ├── constitution/         # mission.md, tech-stack.md, roadmap.md
│   └── features/             # fp-XX-<name>/spec.md per Feature Phase
├── apps/
│   ├── api/                  # Backend HTTP API & scheduling core (built first)
│   │   ├── package.json      # Backend-only dependencies & scripts
│   │   ├── .env.example      # Backend environment template
│   │   ├── docker-compose.yml # Local & test PostgreSQL service for api
│   │   ├── docker/postgres/  # Database init scripts (dev & test DBs)
│   │   ├── vitest.config.ts
│   │   ├── migrations/       # Plain .sql migrations managed by node-pg-migrate
│   │   └── src/
│   │       ├── contexts/     # Pragmatic DDD bounded contexts (identity, scheduling)
│   │       └── shared/       # Cross-cutting kernel & infra (pg pool, Express app, clock, errors)
│   └── web/                  # Lightweight web portal (built after backend core)
│       └── package.json      # Frontend-only dependencies & scripts
└── packages/
    └── shared/               # Optional; created only when apps/api & apps/web share contracts
```

### Dependency & Config Rules

- Each app/package maintains its own `package.json` declaring **only** its own dependencies so `apps/api` and `apps/web` remain decoupled and independently deployable.
- Keep all `package.json` files lean: tool configurations (`tsconfig`, `eslint`, `prettier`, `vitest`) live in dedicated configuration files rather than inside `package.json`.
- Scope configurations to where they belong: monorepo-wide tooling lives at the root, while app-specific infrastructure and environment configs (such as Docker Compose, PostgreSQL init scripts, and `.env.example` for `apps/api`) live inside their corresponding app directory.

## 3. Technology Stack

### 3.1 Backend (`apps/api`)

- **Runtime & Language:** Node.js (v26+ / LTS), TypeScript (`strict: true`, native ESM).
- **HTTP Framework:** **Express 5** (native async error propagation, minimal middleware model).
- **HTTP Status Codes:** Use the `StatusCodes` constants from **`http-status-codes`** instead of numeric literals.
- **Boundary Input Validation:** **Zod** at the HTTP boundary for payload shape, primitive types, and syntactic limits (see Section 4 for the validation boundary rule).
- **Database:** **PostgreSQL** (managed locally and for tests via Docker Compose).
- **Data Access:** **`pg` (`node-postgres`)** with plain parameterized SQL queries and explicit transaction helpers (`BEGIN` / `COMMIT` / `ROLLBACK`). No ORM.
- **Migrations:** **`node-pg-migrate`** configured with **plain `.sql` migration files** tracked in PostgreSQL.
- **Date & Timezone Handling:** **`date-fns` + `@date-fns/tz`** for DST-safe IANA timezone evaluation (e.g., `Europe/Madrid`). All persisted timestamps use `timestamptz` (UTC).
- **Authentication (`Professional`):** Single `professionals` table provisioned with the sole owner via a CLI seed script (no public registration endpoint). Passwords hashed with Node's native `crypto.scrypt` (salted, constant-time verification); owner sessions authenticated via a stateless `HS256` JWT signed with **`jose`** and sent as `Authorization: Bearer <token>` (configurable expiration, default `8h`; no refresh tokens or server-side revocation in the MVP).
- **Cancellation Tokens:** Cryptographically random opaque tokens generated via Node's `crypto.randomBytes`.

### 3.2 Future Web Portal (`apps/web`)

- **Stack Baseline:** Lightweight Single-Page Application (SPA) in **React + Vite + TypeScript**, consuming `apps/api` over HTTP/JSON.
- **Deferred Decisions:** UI component/CSS approach and client routing/state libraries will be decided when entering the web feature phases.

### 3.3 Tooling & Quality Gates

- **Test Runner:** **Vitest** (Jest-compatible API with native TypeScript and ESM support).
- **Static Checks:** `tsc --noEmit`, ESLint, Prettier.
- **Git Hooks:** **Husky** + `lint-staged` (`pre-commit` lint/format on staged files; `pre-push` workspace typecheck + affected unit tests via `vitest run --changed`).
- **Continuous Integration:** **GitHub Actions** (`.github/workflows/ci.yml`) runs lint, format check, typecheck, build, and the full test suite against PostgreSQL on every pull request and push to `main`.

## 4. Architecture & Validation Boundaries (`apps/api`)

`apps/api` follows a **pragmatic DDD modular monolith** architecture with explicit Bounded Contexts. Each bounded context encapsulates its own `domain/`, `application/`, and `infrastructure/` layers:

```text
apps/api/src/
├── contexts/
│   ├── identity/            # Owner authentication & session management
│   │   ├── domain/          # ProfessionalAccount entity, credentials & auth rules
│   │   ├── application/     # Login / session verification use cases
│   │   └── infrastructure/  # Express auth routes, Zod DTOs, scrypt/JWT, pg repository
│   └── scheduling/          # Core calendar & appointment domain
│       ├── domain/          # CalendarSettings, Availability, BlockedPeriod, AvailableSlot, Appointment
│       ├── application/     # Use cases, transaction boundaries, repository ports
│       └── infrastructure/  # Express routes, Zod DTOs, pg repositories
└── shared/                  # Cross-cutting technical utilities (Express bootstrap, pg pool/tx, Clock, HTTP error mapper)
```

### Layer Responsibilities

- **`domain/` (per context)**: Zero dependencies on Express, Zod, or `pg`. Owns the context's entities, value objects, domain errors, and business invariants (e.g., in `scheduling`: slot generation, `scheduled` → `cancelled` transition, `slot.startAt > now`, 365-day horizon, overlap invariants).
- **`application/` (per context)**: Orchestrates use cases (`GetAvailableSlots`, `CreateAppointment`, `CancelAppointment`, `CreateBlockedPeriod`, `AuthenticateProfessional`, etc.) using repository interfaces and explicit transaction boundaries.
- **`infrastructure/` (per context)**: Implements HTTP transport (Express 5 routers), boundary DTO validation (Zod), PostgreSQL persistence (`pg` queries + SQL locking), password hashing, and token generation.

### Cross-Context Isolation Rule (How `Professional` Spans Contexts)

- Concepts that appear in multiple contexts must **not** become a shared monolithic entity.
- In **`identity`**, `Professional` is modeled strictly for authentication and ownership (`id`, login identifier, `passwordHash`). It has no knowledge of schedules or appointments.
- In **`scheduling`**, `Professional` is referenced solely via a **`ProfessionalId` value object** (passed in from the authenticated boundary) and owns `CalendarSettings`, `Availability`, `BlockedPeriod`, and `Appointment`. `scheduling` must never import `identity` domain classes or query credential data.
- Contexts communicate by primitive/value-object IDs at application/HTTP boundaries (and optional auth guard injection) with zero circular dependencies.

### Validation Separation Rule

- **HTTP Boundary (`infrastructure/http`)**: Zod validates **only request shape, primitive types, and basic syntactic constraints** (required fields, string formats, bounded lengths).
- **Domain & Application (`domain/`, `application/`)**: Value objects, entities, and use cases enforce **all business invariants** (slot alignment, past/active-slot rejection, 1-year horizon, zero overlaps, cancellation authority). Business rules must not live exclusively in HTTP middleware.

## 5. Concurrency & Data Integrity Strategy

- Preventing double-bookings and `BlockedPeriod` / `Appointment` overlaps **must not** rely solely on application-level "check-then-insert" reads.
- Write use cases (`CreateAppointment`, `CreateBlockedPeriod`) must enforce atomicity inside a PostgreSQL transaction using database-level concurrency control (e.g., PostgreSQL `EXCLUDE USING gist` range constraints on active `scheduled` appointments and/or transactional advisory/row locks) so concurrent requests for the same time window fail deterministically with a conflict error.

## 6. Testing Strategy (TDD)

Test files live next to the source file they test, and the suffix sets their type: `*.spec.ts` for unit tests and `*.test.ts` for integration tests. Shared integration setup lives in `apps/api/test-support/`. Test files are excluded from the build.

1. **Unit Tests (`domain/` & pure `application/`):**
   - Fast, in-memory, deterministic (injected clock `now` for time-sensitive rules).
   - Must cover DST transitions, multi-interval daily availability, slot boundary edge cases (e.g., active slot at `10:35` for `10:30–11:00`), 365-day horizon, overlap rules, and cancellation authorization.
2. **Integration Tests (`infrastructure/` + HTTP API):**
   - Executed with Vitest against a real PostgreSQL instance (Docker Compose) with migrations applied and isolated test state between cases.
   - Must verify HTTP status codes, Zod error responses, auth enforcement, SQL persistence, and concurrent double-booking protection.

## 7. Git Workflow & Branching

- **`main` branch:** Always stays green and releasable; receives only validated documentation updates or completed Feature Phases.
- **Feature Phase branches:** Each `fp-XX-<name>` phase is implemented on a dedicated branch created from `main` (e.g., `feat/fp-01-monorepo-and-api-bootstrap`, `feat/fp-02-professional-identity-and-auth`), and merged into `main` once Validation passes. Out-of-band fixes or docs updates use `fix/...` or `docs/...`.
- **Pull requests:** Every change reaches `main` through a GitHub pull request (one per Feature Phase), which also carries the phase closing updates (spec and roadmap). Merging requires the owner's approval and green CI.
- **Squash and merge:** `main` receives one commit per pull request, with a Conventional Commits subject and a body listing the branch commits for traceability.
- **Commit messages:** Written strictly in English using Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`).

## 8. Lightweight Architecture Decision Records (ADRs)

| ID          | Decision                                                                       | Rationale                                                                                                                                                                                                                                                                                                                       |
| :---------- | :----------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **ADR-001** | TypeScript end-to-end with `npm workspaces`                                    | Single language across API and future web portal without extra monorepo tooling; per-app `package.json` keeps dependencies isolated.                                                                                                                                                                                            |
| **ADR-002** | Express 5 + Zod at HTTP boundary                                               | Familiar, minimal HTTP layer with native async error handling; Zod handles boundary shape/primitive validation and TypeScript type inference while domain invariants stay in `domain/`/`application/`.                                                                                                                          |
| **ADR-003** | PostgreSQL + plain SQL (`pg`) + `node-pg-migrate` (`.sql`)                     | Transparent SQL, zero ORM magic, direct access to PostgreSQL transactions and exclusion/locking features for overlap safety, and plain SQL migrations without external binaries.                                                                                                                                                |
| **ADR-004** | `date-fns` + `@date-fns/tz` with UTC `timestamptz`                             | Reliable DST-aware IANA timezone calculations for weekly availability rules paired with unambiguous UTC storage.                                                                                                                                                                                                                |
| **ADR-005** | Seeded single `professionals` record + `scrypt` + `jose` JWT as `Bearer` token | Fits the single-owner MVP without public signup flows or raw passwords in production environment variables. `Bearer` transport keeps auth explicit and simple to test; `jose` is ESM-native, dependency-free, and requires explicit algorithms. Cookie transport may be revisited in `fp-08` without changing JWT verification. |
| **ADR-006** | Vitest + dedicated root/workspace config files                                 | Jest-compatible ergonomics with native ESM/TypeScript speed and lean `package.json` manifests.                                                                                                                                                                                                                                  |
| **ADR-007** | Pragmatic DDD bounded contexts (`identity`, `scheduling`)                      | Encapsulates `domain/`, `application/`, and `infrastructure/` inside each context; contexts reference cross-boundary actors solely by `ProfessionalId` without sharing monolithic entities.                                                                                                                                     |
