# Project Roadmap — simple-calendar

## 1. Delivery Strategy

`simple-calendar` follows **vertical incremental delivery** with a **backend-first** sequence:

1. Complete and validate the entire backend scheduling core (`apps/backend`) across `fp-01` through `fp-06`.
2. Build and validate the lightweight web portal (`apps/web`) across `fp-07` and `fp-08`.
3. Every `fp-XX-<name>` phase is planned in `docs/features/fp-XX-<name>/spec.md`, implemented test-first in a red → green loop with refactoring in review (ADR-016), and validated before moving to the next phase.

## 2. Functional Blocks

| Block       | Name                                             | Purpose                                                                                                                            | Phases                     |
| :---------- | :----------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- | :------------------------- |
| **Block 1** | **Monorepo Foundation & Owner Identity**         | Establish the TypeScript workspace toolchain, PostgreSQL setup, and professional authentication (`identity` context).              | `fp-01`, `fp-02a`–`fp-02f` |
| **Block 2** | **Calendar Configuration & Availability Engine** | Configure calendar settings, weekly recurring availability, blocked periods, and DST-safe slot calculation (`scheduling` context). | `fp-03`, `fp-04`           |
| **Block 3** | **Appointments & Cancellation**                  | Enable instant client booking with atomic overlap prevention, token-based client cancellation, and professional agenda management. | `fp-05`, `fp-06`           |
| **Block 4** | **Lightweight Web Portal**                       | Deliver the browser UI (`apps/web`) for public client booking/cancellation and professional calendar management.                   | `fp-07`, `fp-08`           |

## 3. Dependency-Ordered Feature Phases

| Phase                                        | Title                                            | Block   | Depends On | Status    |
| :------------------------------------------- | :----------------------------------------------- | :------ | :--------- | :-------- |
| `fp-01-monorepo-and-api-bootstrap`           | Monorepo & API Bootstrap                         | Block 1 | —          | Completed |
| `fp-02a-professional-provisioning`           | Professional Provisioning (Seed CLI)             | Block 1 | `fp-01`    | Completed |
| `fp-02b-api-foundations`                     | API Foundations (composition, error bodies)      | Block 1 | `fp-02a`   | Completed |
| `fp-02c-professional-signup`                 | Professional Signup                              | Block 1 | `fp-02b`   | Completed |
| `fp-02d-unique-professional-email`           | Unique Professional Email (`409`)                | Block 1 | `fp-02c`   | Completed |
| `fp-02e-professional-login`                  | Professional Login (JWT)                         | Block 1 | `fp-02d`   | Completed |
| `fp-02f-authenticated-access`                | Authenticated Access (`requireAuth`, `/auth/me`) | Block 1 | `fp-02e`   | Pending   |
| `fp-03-calendar-settings-and-availability`   | Calendar Settings & Weekly Availability          | Block 2 | `fp-02f`   | Pending   |
| `fp-04-blocked-periods-and-available-slots`  | Blocked Periods & Available Slots Engine         | Block 2 | `fp-03`    | Pending   |
| `fp-05-client-appointment-booking`           | Client Appointment Booking & Concurrency Safety  | Block 3 | `fp-04`    | Pending   |
| `fp-06-cancellation-and-professional-agenda` | Cancellation & Professional Agenda Management    | Block 3 | `fp-05`    | Pending   |
| `fp-07-web-client-booking-portal`            | Web Portal — Client Booking & Cancellation       | Block 4 | `fp-06`    | Pending   |
| `fp-08-web-professional-portal`              | Web Portal — Professional Calendar Management    | Block 4 | `fp-07`    | Pending   |

## 4. Phase Summaries

### `fp-01-monorepo-and-api-bootstrap`

- **Goal:** Establish the `npm workspaces` monorepo skeleton, dedicated tooling configs (`tsconfig`, ESLint, Prettier, Vitest), Docker Compose PostgreSQL service, `node-pg-migrate` SQL migration setup, and an Express 5 `/health` tracer bullet verified by a real database integration test.
- **Outcome:** Running API skeleton, verified local/test PostgreSQL pipeline, and working quality gates (`test`, `lint`, `typecheck`).

### `fp-02` — Professional Identity & Auth (split into sub-phases)

`fp-02` is delivered as six vertical sub-phases, each with its own spec, branch and pull request. See `docs/features/fp-02-professional-identity-and-auth/overview.md`.

#### `fp-02a-professional-provisioning`

- **Goal:** Start the `identity` context with the `professionals` migration, the shared kernel (`Id<Entity>`, `ProfessionalId`), the `Email` / `ProfessionalName` / `Professional` domain, `argon2id` hashing, the `PgProfessionalRepository`, and a temporary `seed:professional` script that stores a hardcoded test professional.
- **Outcome:** A hardcoded test professional, with a name, can be stored locally with one command.

#### `fp-02b-api-foundations`

- **Goal:** Split the composition root (`server.ts` keeps the process lifecycle, `composeApp` in `src/composition/` builds the app), apply ADR-015 to existing code (`healthRouterBuilder`, `BodyParserError`, `{ error, message? }` bodies) and test shared HTTP behaviour through the app.
- **Outcome:** The API runs as before, ready for its first endpoint; malformed JSON answers the aligned error body.

#### `fp-02c-professional-signup`

- **Goal:** Add the `IdGenerator` port (ADR-019), the validation pieces (`InvalidValueError`, `ValidationError`, `validateFields`, `parseRequest`; ADR-017), the password policy, the `RegisterProfessional` command, the identity module and its HTTP adapter, the first fakes, contracts and mother (ADR-011, ADR-013), and `POST /auth/signup`; remove the temporary `seed:professional` script.
- **Outcome:** Any professional can sign up with name, email and password, and every invalid field is reported at once.

#### `fp-02d-unique-professional-email`

- **Goal:** Enforce one account per email with an explicit check in `RegisterProfessional` and the database constraint as backstop (ADR-018), add the `conflict` error factory, and answer `409`.
- **Outcome:** A registered email, even under concurrent signups, gets `409` instead of `500`.

#### `fp-02e-professional-login`

- **Goal:** Add `JWT_SECRET` / `JWT_EXPIRES_IN_HOURS`, the `Clock` port, `jose` token issuance, the `AuthenticateProfessional` command, and `POST /auth/login`.
- **Outcome:** A professional obtains a `Bearer` JWT with valid credentials; invalid credentials get a generic `401`.

#### `fp-02f-authenticated-access`

- **Goal:** Add token verification, the reusable `requireAuth` middleware, the first read-side query service (`ProfessionalQueries`), and `GET /auth/me`.
- **Outcome:** Protected endpoints accept valid tokens and reject everything else; `scheduling` can reuse `requireAuth` and `ProfessionalId`.

### `fp-03-calendar-settings-and-availability`

- **Goal:** Start the `scheduling` bounded context with `CalendarSettings` (`timezone`, `slotDurationMinutes`, `maxBookingDaysAhead`) and recurring weekly `Availability` rules supporting multiple intervals per weekday, plus owner read/update endpoints.
- **Outcome:** Professional can configure canonical timezone, fixed slot duration, and multi-interval weekly schedule.

### `fp-04-blocked-periods-and-available-slots`

- **Open question:** Public endpoints must identify which professional's calendar they target (see `mission.md`, Future Direction). Decide in this spec.
- **Goal:** Add `BlockedPeriod` management (full-day or specific time range with optional reason) and the pure DST-safe `AvailableSlot` calculation engine (`date-fns` + `@date-fns/tz`), enforcing `slot.startAt > now` and the 365-day booking horizon, exposed via a public slot query endpoint.
- **Outcome:** Clients can query real bookable slots respecting recurring rules, blocks, DST, and booking window limits.

### `fp-05-client-appointment-booking`

- **Goal:** Implement public instant appointment creation (`scheduled`, mandatory `clientName` and `clientPhone`, optional `clientEmail` and bounded `notes`, returning an opaque `cancellationToken`), atomic PostgreSQL concurrency protection against double-booking and block overlaps, and `BlockedPeriod` creation rejection when overlapping existing `scheduled` appointments.
- **Outcome:** End-to-end safe, race-free client booking with zero overlap guarantees.

### `fp-06-cancellation-and-professional-agenda`

- **Goal:** Implement client self-cancellation via `cancellationToken` (`now < appointment.startAt`) alongside professional agenda endpoints to list appointments, create manual appointments (e.g., phone bookings), and cancel any `scheduled` appointment without time restriction.
- **Outcome:** Complete backend scheduling core covering every MVP rule in `mission.md`.

### `fp-07-web-client-booking-portal`

- **Goal:** Initialize `apps/web` (React + Vite + TypeScript, introducing `packages/shared` if shared DTOs/schemas add value) and deliver the public client booking experience: browse `AvailableSlot` options, submit booking, display confirmation with cancellation link/token, and cancel an appointment via token.
- **Outcome:** Clients can book and cancel appointments from a lightweight web interface.

### `fp-08-web-professional-portal`

- **Goal:** Add the professional authentication view and lightweight calendar management interface in `apps/web`: manage `CalendarSettings`, weekly `Availability`, and `BlockedPeriod` entries, view appointments, manually book slots, and cancel appointments.
- **Outcome:** Complete MVP ready end-to-end across backend and web portal.

## 5. Out-of-Scope Reminders (Post-MVP Backlog)

Deferred until after `fp-08` per `docs/constitution/mission.md`:

- Payments, deposits, and invoicing.
- Outbound notifications (email, SMS, WhatsApp, push).
- External calendar sync (Google, Outlook, iCal).
- Multi-professional / multi-tenant features (future direction per `mission.md`).
- Client user accounts and login flows.
- Login rate limiting / brute-force lockout (hardening required before any production deployment).
- Variable-duration service catalog, approval workflows (`pending`), `completed`/`no_show` statuses, in-place rescheduling, and additive extra availability overrides.
