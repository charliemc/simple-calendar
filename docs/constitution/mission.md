# Mission & Domain Constitution — simple-calendar

## 1. Vision & Problem Statement

**simple-calendar** is a lightweight, zero-bloat appointment scheduling MVP designed for a **single independent professional** (sector-agnostic: consultant, therapist, advisor, coach, etc.).

Many scheduling tools introduce heavy SaaS complexity—multi-tenancy, mandatory client accounts, payment gateways, and complex workflows—before solving the core need reliably. This project starts from a **backend-first** scheduling core designed to live cleanly inside a future **monorepo**, paired in the MVP with a **lightweight web portal** once the backend foundation is complete.

## 2. Target Audience & Actors

| Actor            | Role in the MVP                                                                                                                                                                            | Authentication                                                                                        |
| :--------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| **Professional** | Calendar owner. Configures calendar settings, recurring availability, and blocks; views the schedule; manually creates or cancels appointments.                                            | Authenticated via email + password (a hardcoded test professional, stored by a temporary seed script) |
| **Client**       | End customer booking a time slot without creating an account. Views available slots, books an appointment with basic contact details, and may self-cancel via a unique cancellation token. | Unauthenticated guest (cancellation authorized by opaque token)                                       |

## 3. MVP Scope Boundaries

### In Scope (MVP)

1. **Backend-first core & API (built first):** Domain logic, validation, persistence, and HTTP API for availability calculation, blocks, and appointment management, structured for a future monorepo.
2. **Lightweight web portal (built after the backend core):**
   - **Client booking view:** Browse available slots, book an appointment, view confirmation with a cancellation link/token, and cancel an upcoming appointment.
   - **Professional calendar view:** Manage calendar settings, weekly availability, and blocked periods; view upcoming appointments; manually create or cancel appointments.
3. **Single-professional, sector-agnostic scheduling:** The MVP serves one professional in practice, but the model does not enforce a single owner (see Section 3, Future Direction).
   - One configured canonical timezone.
   - One configurable fixed slot duration across the calendar.
   - Multiple recurring availability intervals per day of the week.
   - Subtractive unavailability blocks (full-day or custom time range).
   - Instant booking confirmation (`scheduled`) and simple cancellation (`cancelled`).

### Explicitly Out of Scope (Post-MVP)

1. **Payments, deposits, or invoicing.**
2. **Real outbound notifications** (email, SMS, WhatsApp, or push notifications).
3. **External calendar synchronization** (Google Calendar, Outlook, Apple Calendar, iCal feeds).
4. **Multi-professional or multi-tenant features** (per-professional public booking pages, professional self-registration, tenant administration). See Future Direction below.
5. **Client accounts, passwords, or client login portals.**
6. **Service catalog with variable durations per service.**
7. **Approval workflows, extended statuses, or rescheduling:** No `pending`, `completed`, or `no_show` states, and no in-place rescheduling (a client cancels and books a new slot).
8. **Additive availability exceptions:** No ad-hoc extra opening hours outside the recurring weekly schedule.

### Future Direction

The system is expected to grow to **several professionals**, each sharing their own calendar with clients. The MVP does not build multi-professional features, but it avoids decisions that would block them:

- `identity` does not enforce a single owner. Until self-registration exists (Future Direction), a temporary seed script stores one hardcoded test professional; it is removed when registration lands.
- Contexts reference professionals only through `ProfessionalId`.
- How public (unauthenticated) endpoints identify which professional's calendar they target is an open question for the `fp-04` / `fp-05` specs.

## 4. Ubiquitous Domain Language

All repository documentation, API contracts, tests, and source code must use these exact English terms consistently:

- **`Professional`**: The owner of a calendar, identified by a `ProfessionalId`. The MVP runs with one professional, but `identity` does not limit how many exist.
- **`Client`**: The guest receiving an appointment (captured as contact attributes on an `Appointment`, not a registered user entity).
- **`CalendarSettings`**: Global calendar configuration (`timezone`, `slotDurationMinutes`, `maxBookingDaysAhead`).
- **`Availability`**: A recurring weekly rule associating a day of the week with a `startTime`–`endTime` interval. Multiple `Availability` intervals may exist for the same day (e.g., morning and afternoon shifts).
- **`BlockedPeriod`**: A subtractive unavailability exception covering either a full calendar day or a specific time range on a date, with an optional short reason (e.g., holiday, personal errand, internal meeting).
- **`AvailableSlot`**: A dynamically computed, bookable time window (`startAt`, `endAt`) of length `slotDurationMinutes`.
- **`Appointment`**: A booked slot with status `scheduled` or `cancelled`, client contact details, optional notes, and a unique `cancellationToken`.

## 5. Product Agreements & Business Rules

### 5.1 Timezone & Slot Generation

- All recurring `Availability` rules are defined and evaluated in the `Professional`'s configured canonical `timezone`.
- Bookable `AvailableSlot` windows are derived dynamically from `Availability` intervals using the configured `slotDurationMinutes`, minus any `BlockedPeriod` and any existing `scheduled` `Appointment`.
- Modifying `CalendarSettings.slotDurationMinutes` or recurring `Availability` affects only future slot calculation; existing `scheduled` appointments preserve their original `startAt` and `endAt`.

### 5.2 Appointment Lifecycle & Instant Confirmation

- Appointments are **confirmed automatically and instantaneously** upon booking—there is no manual approval step.
- The lifecycle has only two states and one valid transition:
  - `scheduled` → `cancelled`
- A `cancelled` appointment cannot be reactivated and immediately frees its time window for new bookings.

### 5.3 Zero Overlaps & Block Integrity

- Two `scheduled` appointments must never overlap in time.
- A `scheduled` appointment and a `BlockedPeriod` must never overlap in time.
- Creating a `BlockedPeriod` that overlaps one or more existing `scheduled` appointments must be **rejected**; the `Professional` must cancel conflicting appointments before blocking that period.

### 5.4 Booking Window

- **No past or in-progress slots:** A slot is bookable only if it has not started yet (`slot.startAt > now`). For example, if the current time is `10:35`, the `10:30–11:00` slot is not bookable.
- **No minimum lead time:** Apart from rejecting past or already-started slots, the MVP imposes no additional minimum advance notice.
- **Maximum booking horizon:** Slots may be booked up to **1 year ahead** (`maxBookingDaysAhead = 365` days by default).

### 5.5 Required & Optional Appointment Details

- **Mandatory:** `clientName` and `clientPhone`.
- **Optional:** `clientEmail` (validated format when provided) and `notes` (strictly bounded maximum length to prevent unbounded text).

### 5.6 Cancellation & Manual Booking Authority

- **Client self-cancellation:** Upon creation, every `Appointment` generates a unique, unguessable `cancellationToken` returned to the caller. Using this token, a `Client` may cancel a `scheduled` appointment at any time before it starts (`now < appointment.startAt`).
- **Professional management:** The `Professional` may cancel any `scheduled` appointment at any time and may also create appointments manually (e.g., for phone bookings) following the same slot availability, overlap, and required client data rules.
