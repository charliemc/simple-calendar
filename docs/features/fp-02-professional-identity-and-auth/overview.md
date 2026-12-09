# Feature Phase Overview — `fp-02-professional-identity-and-auth`

## 1. Objective

`fp-02` implements the **`identity` bounded context**. It covers three things:

- **Provisioning:** a CLI seed script creates a `Professional` or resets its password. There is no public registration.
- **Authentication:** email and password, hashed with `argon2id`, issue a signed `HS256` JWT that the client sends as a `Bearer` token.
- **Protection:** routes are protected by a reusable `requireAuth` middleware that exposes a `ProfessionalId` to downstream handlers.

`scheduling` (`fp-03`+) consumes only the `ProfessionalId` value object and the `requireAuth` middleware exposed by the identity module. It never imports `identity` domain or application code.

## 2. Sub-phases

The phase is delivered as three vertical sub-phases. Each one has its own spec, branch and pull request, and depends on the previous one.

| Sub-phase                                                                      | Delivers                                             | Kind    |
| :----------------------------------------------------------------------------- | :--------------------------------------------------- | :------ |
| [`fp-02a-professional-provisioning`](fp-02a-professional-provisioning/spec.md) | `seed:professional` creates or resets a professional | Command |
| [`fp-02b-professional-login`](fp-02b-professional-login/spec.md)               | `POST /auth/login` issues a JWT                      | Command |
| [`fp-02c-authenticated-access`](fp-02c-authenticated-access/spec.md)           | `requireAuth` middleware and `GET /auth/me`          | Query   |

The architectural conventions this phase introduces are recorded in `tech-stack.md`:

- ADR-008: pragmatic CQS.
- ADR-009: contexts as modules.
- ADR-010: functional style and injected non-determinism.

## 3. Out of Scope (whole phase, recorded as backlog / later hardening)

- **Login rate limiting / brute-force lockout.** In this phase it is mitigated only by generic `401` responses and constant-time credential checks. It must be revisited before any production deployment.
- Refresh tokens, server-side token revocation, and a logout endpoint (logout means the client discards the token).
- Cookie-based session transport. It may be revisited in `fp-08`; only the transport would change, not JWT verification.
- Password change and email change endpoints. A password is reset by re-running the seed script.
- CORS configuration, decided with `apps/web` in `fp-07`.
- Multi-professional features. The model does not enforce a single owner (`mission.md`, Future Direction).
