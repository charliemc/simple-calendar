# Feature Phase Overview — `fp-02-professional-identity-and-auth`

## 1. Objective

`fp-02` implements the **`identity` bounded context**. It covers three things:

- **Signup:** professionals register themselves with name, email and password. The temporary seed script from `fp-02a` is removed.
- **Authentication:** email and password, hashed with `argon2id`, issue a signed `HS256` JWT that the client sends as a `Bearer` token.
- **Protection:** routes are protected by a reusable `requireAuth` middleware that exposes a `ProfessionalId` to downstream handlers.

`scheduling` (`fp-03`+) consumes only the `ProfessionalId` value object and the `requireAuth` middleware, which identity's HTTP adapter builds and the composition root hands to `scheduling`'s HTTP adapter (ADR-014). It never imports `identity` domain or application code.

## 2. Sub-phases

The phase is delivered as four vertical sub-phases. Each one has its own spec, branch and pull request, and depends on the previous one.

| Sub-phase                                                                      | Delivers                                                           | Kind    |
| :----------------------------------------------------------------------------- | :----------------------------------------------------------------- | :------ |
| [`fp-02a-professional-provisioning`](fp-02a-professional-provisioning/spec.md) | `seed:professional` creates or resets a professional               | Command |
| [`fp-02b-professional-signup`](fp-02b-professional-signup/spec.md)             | `POST /auth/signup` registers a professional; the seed script goes | Command |
| [`fp-02c-professional-login`](fp-02c-professional-login/spec.md)               | `POST /auth/login` issues a JWT                                    | Command |
| [`fp-02d-authenticated-access`](fp-02d-authenticated-access/spec.md)           | `requireAuth` middleware and `GET /auth/me`                        | Query   |

The architectural conventions this phase introduces are recorded in `tech-stack.md`:

- ADR-008: pragmatic CQS.
- ADR-009: contexts as modules.
- ADR-010: functional style and injected non-determinism.
- ADR-014: framework-free context modules and the composition root (supersedes ADR-009).
- ADR-015: Express conventions (one controller per endpoint, explicit error mapping, typed validation).

## 3. Out of Scope (whole phase, recorded as backlog / later hardening)

- **Login rate limiting / brute-force lockout.** In this phase it is mitigated only by generic `401` responses and constant-time credential checks. It must be revisited before any production deployment.
- Refresh tokens, server-side token revocation, and a logout endpoint (logout means the client discards the token).
- Cookie-based session transport. It may be revisited in `fp-08`; only the transport would change, not JWT verification.
- Password change and email change endpoints.
- CORS configuration, decided with `apps/web` in `fp-07`.
- Businesses grouping professionals (`mission.md`, Future Direction).
