# ADR-017: Validation — shape at the boundary, rules aggregated in the domain

- **Status:** Accepted (2026-12-14). Amends ADR-010 (value-object errors share a base; entities aggregate field errors) and ADR-015 (decision 4: request schemas check shape only). Amended (2026-12-16, `fp-02c`): decision 5, `ValidationError` is mapped in each controller like any other error (ADR-015, amended the same day). Amended (2026-12-17, review of #21): decision 2, value objects throw one shared `InvalidValueError(message)` instead of a subclass each. Amended (2026-12-23, `fp-02e`): decision 6, login applies no part of the password policy.
- **Rules:** [`tech-stack.md` §4, Ports & Code Style, Validation Separation Rule and HTTP Adapters](../constitution/tech-stack.md#4-architecture--validation-boundaries-appsapi)

## Context

Reviewing the `fp-02b` signup draft (later `fp-02c`) left one open question: what the client receives when Zod accepts a value the domain rejects, for example a name made only of spaces. Answering it opened two more: which layer owns each rule, and whether the API reports the first invalid field or all of them. The password policy was also open.

Inputs to the debate:

- **The user's positions:**
  - Zod must not duplicate domain rules. `z.email()` next to the `Email` regex, or `.trim()` next to the trimming `createEmail` does, are two sources of truth that can drift. Zod answers one question: does this request have the structure and primitive types the endpoint expects? Lengths, enums, ranges, regexes and transformations such as trimming belong to the domain.
  - If the API stops at the first error, a structured `details` array adds little and a `message` is enough. If it aggregates, the structure earns its place.
  - The field name the domain reports can be returned as is; mapping `field` to a separate `path` adds nothing.
  - A value must not be validated twice: a separate validation pass followed by the entity's factory is overkill. Validation belongs inside the entity's creation.
  - A static factory with a private constructor, taking the entity's fields and the hashing strategy, would let one operation validate and hash together.
  - Passwords restricted to letters, digits and symbols, with no emoji.
- **Project facts:**
  - The draft schema used `z.email()`. It rejects `"Owner@Example.com "`, so edge case 1 of the draft (a trailing space normalized by the domain) could never pass. Zod's email pattern and `EMAIL_PATTERN` in `email.ts` also accept different sets.
  - `createEmail` and `createProfessionalName` throw on the first invalid value, and `createProfessional` builds them in sequence, so the domain fails fast today.
  - Domain error messages never contain submitted values (`InvalidEmailError`: "Email must be a valid address of at most 254 characters").
  - `createProfessional` is also used by the row mapper (`professional-row.ts`) and by the `aProfessional` mother (ADR-013), both from an existing hash.
  - The password is not a field of the entity: the entity stores `passwordHash`, computed asynchronously by the `argon2` adapter, which needs a valid password first.
  - The body parser already bounds request size (`express.json`, 100 kB by default).

## Decision

1. **Zod checks shape and primitive types only.** A request schema states which fields exist and their primitive types, and nothing else:

   ```ts
   export const signupRequestSchema = z.object({
     name: z.string(),
     email: z.string(),
     password: z.string(),
   });
   ```

   No lengths, regexes, `.email()`, `.trim()`, enums or ranges. Unknown keys are stripped (Zod's default), so a client-sent `id` is ignored.

2. **Value objects throw one shared error** (amended 2026-12-17). Every value object throws `InvalidValueError(message)` (`shared/domain/errors/invalid-value-error.ts`), whose message states the rule. A value object gets its own subclass only when some code must tell its error apart; nothing does yet. A value object does not know the field it fills: an `Email` could be `contactEmail` elsewhere. (First written: `InvalidValueError` as the base class of one error per value object, `InvalidEmailError`, `InvalidProfessionalNameError`, `InvalidPasswordError`, which only their own specs ever told apart.)

3. **Entities aggregate their field errors in one call.** `validateFields` (`shared/domain/validate-fields.ts`) runs every builder, collects only `InvalidValueError`s as `{ field, message }`, and throws one `ValidationError(issues)` (`shared/domain/errors/validation-error.ts`) if any failed. Otherwise it returns the typed values:

   ```ts
   export function createProfessional({
     id,
     email,
     name,
     passwordHash,
   }: CreateProfessionalProps): Professional {
     const fields = validateFields({
       email: () => createEmail(email),
       name: () => createProfessionalName(name),
     });
     return { id: createId(id), ...fields, passwordHash };
   }
   ```

   Any other error (a bug such as a `TypeError`) propagates unchanged. Ids are left out: the application generates them (ADR-019), so an invalid id is a bug, not user input.

4. **A creation that needs a port receives it as an argument.** When building an entity needs a port, as hashing does, a domain function takes the port directly as its second argument (double dispatch) and validates everything in the same `validateFields` call:

   ```ts
   export async function createProfessionalWithPassword(
     { id, email, name, password }: CreateProfessionalWithPasswordProps,
     passwordHasher: PasswordHasher,
   ): Promise<Professional> {
     const fields = validateFields({
       email: () => createEmail(email),
       name: () => createProfessionalName(name),
       password: () => createPassword(password),
     });
     return {
       id: createId(id),
       email: fields.email,
       name: fields.name,
       passwordHash: await passwordHasher.hash(fields.password),
     };
   }
   ```

   `PasswordHasher` moves to `domain/password-hasher.ts`, the innermost layer that consumes it, with its fake and contract. The synchronous `createProfessional` stays for rebuilding an entity from a stored hash (row mapper, mother).

5. **One error, one format, mapped by each controller** (amended 2026-12-16). `parseRequest` throws the same `ValidationError` when Zod rejects a type, with `field` set to the issue's path joined with `.` and Zod's message, which does not echo the value. `RequestValidationError` is not created. `ValidationError` carries its own message, `Validation failed`, and each controller maps it like any other error it knows, with `next(badRequest(error.message, error.issues))` (ADR-015 decision 2). The response is:

   ```json
   {
     "error": {
       "status": 400,
       "message": "Validation failed",
       "details": [
         { "field": "email", "message": "Email must be a valid address of at most 254 characters" },
         {
           "field": "name",
           "message": "Professional name must have between 1 and 100 characters and no control characters"
         }
       ]
     }
   }
   ```

   (First written: `errorHandler` mapped `ValidationError` centrally to `{ "error": "Bad Request", "message": "Validation failed", "details": [...] }`, and controllers mapped business errors only.)

6. **Password policy** (`domain/password.ts`, `createPassword`):
   - between `MIN_PASSWORD_LENGTH = 15` and `MAX_PASSWORD_LENGTH = 128` characters, counted with `countCodePoints`;
   - printable ASCII and the space only (U+0020–U+007E), so every symbol a password manager generates is accepted, and a character, a code point and a byte are the same thing (no Unicode normalization needed);
   - no composition rules (no "one digit, one symbol");
   - the password's `InvalidValueError` never contains the password;
   - only signup applies the policy. Login (`fp-02e`) does not, so a later policy change never locks anyone out. (First written: login checked the maximum, to bound `argon2id` cost. Measured in `fp-02e`, that cost does not depend on the password's length.)

   A blocklist of breached passwords is left out of scope (`fp-02` overview).

## Considered Options

### Zod validates formats and lengths (ADR-015 decision 4 as first written)

- **Pro:** most invalid input is rejected before the use case, with every issue reported at once by Zod.
- **Con:** two sources of truth per rule. Limits are imported from the value objects, but formats (`z.email()` against `EMAIL_PATTERN`) and transformations (`.trim()` against `createEmail`) are duplicated and drift. The draft's own edge case 1 failed because of it.
- **Con:** the domain still has to enforce every rule for non-HTTP callers, so the Zod copy only changes which layer answers first.

**Rejected.**

### Fail fast: the first domain error as `HttpError(400, message)`

```json
{ "error": "Bad Request", "message": "Email must be a valid address of at most 254 characters" }
```

- **Pro:** no new pieces; value objects and entities stay as they are.
- **Con:** with Zod reduced to types, almost every field error comes from the domain, and a form would learn about them one submission at a time.
- **Con:** without a `field`, a client cannot attach the message to an input.

**Rejected.**

### Aggregate in a separate pass before the entity's factory

```ts
const { email, name, password } = validateFields({ … });
const professional = createProfessional({ id, email, name, passwordHash });
```

- **Con:** every value is validated twice (once by the pass, again by `createProfessional`), and the entity no longer owns its own validation.

**Rejected** at the user's request, in favour of aggregation inside the entity's creation.

### Validate the password in the use case, then aggregate the entity

- **Pro:** the domain stays synchronous and port-free.
- **Con:** two rounds of errors when the password and another field are both invalid. Joining them would need a fake hash to build the entity, or a separate validation pass.

**Rejected** in favour of decision 4. Passing a port to a domain operation is double dispatch (Vernon), not an anti-pattern. What DDD warns against is an entity that holds a service or looks one up through a registry. Hashing does no I/O and is non-deterministic in the same way as `Clock` and `IdGenerator`, which `tech-stack.md` §4 already lets into the domain through ports, so Khorikov's purity concern (out-of-process dependencies in the domain) does not apply.

### Map `ValidationError` in every controller

- **Pro:** literal ADR-015: every error an endpoint answers is visible in its controller.
- **Con:** the mapping is identical in every endpoint and decides nothing endpoint-specific, like the Zod errors `errorHandler` already handles.

**Rejected** at first, in favour of a central mapping. **Adopted on 2026-12-16**, when the user chose the error handling of their earlier backend (ADR-015, amendment of that date): every error a controller knows is mapped the same way, so a controller reads as the full list of errors its endpoint answers.

### Unicode passwords counted in code points, or in graphemes

- **Pro:** NIST SP 800-63B-4 recommends accepting Unicode and counting each code point as one character.
- **Con:** the same visible text can be different code points ("é" precomposed or with a combining accent), so passwords need normalization before hashing, and NIST warns that some endpoints represent characters differently. Graphemes (`Intl.Segmenter`) also depend on the runtime's Unicode version.
- **Con:** the user wants no emoji, and a hand-picked symbol list would reject passwords that generators produce.

**Rejected** in favour of the full printable ASCII range.

## Consequences

- `fp-02c` (signup) creates `InvalidValueError`, `ValidationError`, `validateFields`, `parseRequest`, the signup controller's mapping, `domain/password.ts`, `createProfessionalWithPassword`, and moves `PasswordHasher` to `domain/`. `createEmail` and `createProfessionalName` throw `InvalidValueError` (decision 2, amended). `MAX_EMAIL_LENGTH` and `MAX_NAME_LENGTH` stay private to their value objects, and so do the password's limits since `fp-02e`.
- `fp-02e` (login): its schema checks types only; the command validates the email and applies no password rule.
- Every later command that builds several value objects outside an entity uses `validateFields` too, and every request schema checks shape only.
- A request with a wrong type is answered by Zod before the domain runs, so a client can see type errors first and rule errors on the next submission. The domain cannot validate a number as an email.
- Errors stay thrown, not returned, as ADR-010 and ADR-015 expect. Fowler's Notification returns the collected errors instead; whether expected errors become `Result` values is a pending decision in `tech-stack.md` §4.

## Sources

- Martin Fowler, ["Replacing Throwing Exceptions with Notification in Validations"](https://www.martinfowler.com/articles/replaceThrowWithNotification.html) (2014): validation failures are expected, not exceptional; collect every error in a notification instead of throwing on the first one. This decision collects first, then throws one error carrying the whole notification.
- Martin Fowler, ["Notification"](https://www.martinfowler.com/eaaDev/Notification.html) (2004): an object that collects errors in the domain layer and passes them to the presentation layer.
- Vladimir Khorikov, ["Domain model purity vs. domain model completeness"](https://enterprisecraftsmanship.com/posts/domain-model-purity-completeness/) (2020): purity is about keeping out-of-process dependencies out of the domain.
- Vaughn Vernon, _Implementing Domain-Driven Design_ (Addison-Wesley, 2013): a domain service passed as an argument to the domain operation that needs it (double dispatch).
- NIST, [SP 800-63B-4, Authenticators](https://pages.nist.gov/800-63-4/sp800-63b/authenticators): "Verifiers and CSPs SHALL require passwords that are used as a single-factor authentication mechanism to be a minimum of 15 characters in length"; "Each Unicode code point SHALL be counted as a single character when evaluating password length"; users choosing Unicode passwords "SHOULD be advised that some endpoints may represent some characters differently"; no composition rules.
- [Zod — defining schemas, objects](https://zod.dev/api): `z.object` strips unrecognized keys by default.
