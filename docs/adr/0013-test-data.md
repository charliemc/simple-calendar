# ADR-013: Test data — creation functions with overrides that go through the domain

- **Status:** Accepted (2026-12-11)
- **Rules:** [`tech-stack.md` §6, Test Data](../constitution/tech-stack.md#test-data)

## Context

`tech-stack.md` §6 left test data pending: how tests obtain valid entities and value objects without hardcoding ids, emails and hashes in every file. It was split from the mocking debate (ADR-011). `fp-02b` brings the first use-case tests (fakes, AC-3) and the first HTTP integration test (AC-5), so its tests need an answer.

Inputs to the debate:

- **Past experience.** Object mothers and "pseudo-builders" (services with `createOne` / `createMany`) for both value objects and entities, usually with overrides, plus `@faker-js` for values. Three problems came up:
  - **State explosion.** With aggregates that carry state, random data stops helping as soon as invariants must hold, and the mother grows a method per state (`aProfessionalWithExpiredTokenAndNoName`). It is the same drift as a repository that adds a dedicated method per query when CQS is not applied.
  - **Overrides that bypass invariants.** Overrides could carry almost the whole entity, and nothing stopped them from building an inconsistent one.
  - **Faker, a love–hate relationship.** Handy in places, too much randomness in others.
- **Openness.** The previous approach needed refining. Simple, elegant and pragmatic solutions were preferred.
- **Project facts:**
  - Entities are built only through `createX(props)`, which takes raw primitives and validates every value object (`professional.ts`, ADR-010).
  - The same professional literal (`0f8fad5b…`, `owner@example.com`, `Ada Lovelace`, `hash-1`) is copied in `professional.spec.ts` and `pg-professional-repository.test.ts`, and the latter builds a second professional by hand.
  - `professionals-schema.test.ts` inserts raw SQL rows with `randomUUID()`, below the entity level.
  - `*.fake.ts` and `*.contract.ts` already have an agreed build exclusion and import restriction (ADR-011, added in `fp-02b`).
  - The `Builder` suffix is reserved for service factories (ADR-012), so a "test data builder" needs another name.

## Decision

1. **One creation function per entity, with overrides typed as the entity's creation props.** It holds fixed defaults and always goes through the domain factory:

   ```ts
   // domain/professional.mother.ts
   export function aProfessional(overrides: Partial<CreateProfessionalProps> = {}): Professional {
     return createProfessional({
       id: '0f8fad5b-d9cb-469f-a165-70867728950e',
       email: 'owner@example.com',
       name: 'Ada Lovelace',
       passwordHash: 'hash-1',
       ...overrides,
     });
   }

   // a test shows only what is relevant to it
   const professional = aProfessional({ email: 'other@example.com' });
   ```

   - The overrides are raw props, never entity fields, so every value goes through the same validation as production code. A test cannot build an inconsistent entity by accident: an invalid override throws the domain error.
   - State cannot be overridden because it is not a creation prop. `createAppointment` takes no `status` (an appointment is born `scheduled`), so `anAppointment({ status: 'cancelled' })` does not compile.
   - Overrides carry only what is relevant to the test. A test that needs every field calls `createX` directly.

2. **States are reached through domain behavior, never written.** A test that needs an aggregate in a given state builds it by applying the domain's transitions:

   ```ts
   const cancelled = cancelAppointment(anAppointment(), { by: professionalId, now });
   ```

   Repetition is capped in steps. The first test builds the state inline, which also documents its _given_. Repetition inside a file becomes a local helper. A state needed by a second file is promoted to the mother (`aCancelledAppointment()`), still implemented with domain transitions and never with `{ ...appointment, status: 'cancelled' }`. So the mother grows only with states that are really shared, and a transition whose rules change breaks in one place.

3. **Defaults are fixed literals. No faker.** A value that does not affect the outcome is still deterministic. Randomness, if ever wanted, comes through property-based testing (`fast-check`), in its own debate.

4. **A test never relies on a default.** A value the test asserts on or depends on is passed explicitly or read from the created object (`professional.email`), never assumed from the mother.

5. **No mothers for value objects**, except composite ones that are costly to build (e.g. a time range). `createEmail('owner@example.com')` is already short and explicit.

6. **No `createMany`** until a test needs it. When it does, the difference between items stays visible in the test:

   ```ts
   const professionals = Array.from({ length: 3 }, (_, i) =>
     aProfessional({ id: ids[i], email: `p${i}@example.com` }),
   );
   ```

7. **Naming and placement.**
   - The file sits next to its entity with a `.mother.ts` suffix (`domain/professional.mother.ts`). The function is `a<Entity>` / `an<Entity>` (`aProfessional`, `anAppointment`), so tests read like prose.
   - Like `*.fake.ts`, `*.mother.ts` is excluded from the build and imported only by test files (and by fakes or contracts).
   - "Mother" names the file by its role. The pattern inside is a parameterized creation function rather than Fowler's canned-object mother.

8. **Written when first needed.** The first mother is created when a test first needs it (`fp-02b`). An entity's own spec (`professional.spec.ts`) keeps its literal props, because there every value is relevant: it tests normalization and validation.

## Considered Options

### Status quo: literals in every test file

- **Pro:** everything is in sight, with no indirection.
- **Con:** the same professional is already copied in two files. `fp-02b` adds use-case and HTTP integration tests, and each would carry four fields it does not care about (_Irrelevant Information_, Meszaros).
- **Con:** a new field on `Professional` touches every test.

**Rejected:** it does not scale past `fp-02a`.

### Classic Object Mother with canned objects

```ts
ProfessionalMother.ada();
ProfessionalMother.withEmail('x@example.com');
ProfessionalMother.withoutName();
```

Fowler's original pattern: a factory of named, canned examples that become team vocabulary, like personas ("John", "Heather").

- **Pro:** shared vocabulary, and the setup disappears from tests.
- **Con:** it "does not cope at all well with variation in the test data" (Pryce). Each variant adds a method, which is the state explosion of past experience.
- **Con:** "heavy coupling in that many tests will depend on the exact data in the mothers" (Fowler). Changing the canned data is hard.

**Rejected as the main mechanism.** Its best idea survives in the decision: Fowler reaches a state by taking a canned object and applying behavior ("take John and make him go off sick two months ago"), which is rule 2.

### Fluent Test Data Builder (Pryce, GOOS)

```ts
new ProfessionalTestData().withEmail('x@example.com').build();
```

Defaults set to "commonly used or safe values", one `with…` method per field and a `build()`. Tests state only what matters, and builders nest for composite objects (Seemann).

- **Pro:** the canonical answer to the mother's variation problem, and it protects tests from constructor changes.
- **Con:** in TypeScript, object spread over defaults does the same work. A class with one method per field is more code for the same result.
- **Con:** it clashes with ADR-010 (functional style, no classes) and with ADR-012 (`Builder` is reserved for services).

**Rejected in form, kept in substance.** Decision 1 is Pryce's idea in idiomatic TypeScript: defaults plus overrides of what is relevant. The naming clash alone was not a reason to reject it. Reopening ADR-012 was considered and dismissed, because the fluent form brings no testing value that spread does not already give.

### `fishery`, optionally with `@faker-js`

thoughtbot's factory library for TypeScript, modeled on Ruby's `factory_bot`. `Factory.define<User>(({ sequence }) => ({ … }))` declares defaults, `build(overrides)` deep-merges overrides over them, and it adds a `sequence` counter, transient params, `afterBuild` hooks and traits through subclasses. It has no random generators of its own and is often paired with faker.

- **Pro:** sequences, deep merge and traits come ready-made.
- **Con:** it builds plain objects. Going through `createX` needs `onCreate` / `afterBuild` wrappers, which is more ceremony than decision 1's ten lines.
- **Con:** traits bring back the mother's state explosion, and the overrides are typed as the entity, the exact hole of past experience.
- **Con:** with faker, a test that fails once may not fail the next time.

**Rejected:** a dependency that adds nothing decision 1 does not already give.

### Random values (faker) versus fixed literals

An _anonymous_ value is one whose content does not affect the outcome, such as the professional's name in a login test. It can be a fixed literal or a random one.

Arguments for fixed literals:

- **Reproducibility.** A test that fails on random data may pass on the next run. That flaky test costs a lot to diagnose in CI, and nobody knows which value broke it.
- **Failures that are not the test's subject.** Faker can produce an email with an apostrophe that `createEmail` rejects, a name over the length limit, or two emails that collide on a `UNIQUE` constraint. The test fails over something it was not testing.
- **Readable diffs.** `expected 'owner@example.com'` reads at once. `expected 'Kailey.Bergnaum73@hotmail.com'` sends you looking for its origin.
- Seemann's anonymous variables are deterministic too: "a determinate value, just one whose particular value doesn't matter".

The argument for randomness is legitimate: with fixed defaults, a test may silently depend on a default, such as asserting `findByEmail('owner@example.com')` without passing that email. That is the _Mystery Guest_, and it works until someone changes the default. Randomness exposes it by making the test fail. Decision 4 covers this risk instead, and code review checks it.

Finding bugs through varied data is the job of property-based testing. `fast-check` generates hundreds of inputs from a declared property, **shrinks** a failure to its minimal example and prints the seed to replay it. That is randomness with method, not noise in example tests. It fits rules like slot generation in `scheduling`, and is left to its own debate.

An example test fixes one input and one output:

```ts
expect(createEmail(' Owner@Example.COM ')).toBe('owner@example.com');
```

A property test declares a rule that holds for every input and lets the library hunt for a counterexample. For instance, on today's `createEmail`: whatever string comes in, it is either rejected with `InvalidEmailError` or normalized into a value that `createEmail` accepts unchanged.

```ts
import fc from 'fast-check';

it('either rejects an input or normalizes it to a fixed point', () => {
  fc.assert(
    fc.property(fc.oneof(fc.emailAddress(), fc.string()), (raw) => {
      let email: Email;
      try {
        email = createEmail(raw);
      } catch (error) {
        expect(error).toBeInstanceOf(InvalidEmailError);
        return;
      }
      expect(createEmail(email)).toBe(email);
    }),
  );
});
```

- `fc.emailAddress()` and `fc.string()` are _arbitraries_: generators that know how to produce and shrink values of a type. `fc.oneof` mixes realistic and arbitrary inputs.
- By default the property runs 100 times with fresh inputs. If it failed, the report would look like this (illustrative values):

  ```text
  Property failed after 37 tests
  { seed: 1394839120, path: "36:2:0", endOnFailure: true }
  Counterexample: ["A@a.aa "]
  Shrunk 4 time(s)
  ```

  The counterexample is already shrunk to a minimal input, and passing `{ seed, path }` to `fc.assert` replays exactly that case, in CI or locally.

- A property only states what must hold, so it does not need to know the answer for each input. It must not reimplement the code under test either. Good properties are invariants (no two slots overlap), round trips (`toRow` then `fromRow` gives the entity back), idempotence (the one above) and comparisons with a simpler model.

A sketch of what the `scheduling` debate would weigh (names are illustrative, the API does not exist yet):

```ts
it('never generates overlapping slots', () => {
  fc.assert(
    fc.property(availabilityArbitrary, fc.date(), (availability, now) => {
      const slots = generateSlots(availability, { now });
      expect(hasOverlaps(slots)).toBe(false);
    }),
  );
});
```

Example tests still cover the concrete cases each spec names (the `10:35` active slot, a given DST day). Properties add the invariants across the inputs nobody thought to write down.

## Consequences

- `fp-02b`, the first consumer, will:
  - add `*.mother.ts` to the `tsconfig.build.json` exclusion and the ESLint import restriction it already adds for `*.fake.ts` and `*.contract.ts`;
  - write `domain/professional.mother.ts` when its first test needs it;
  - migrate `pg-professional-repository.test.ts` (or the contract suite it becomes under ADR-011) to `aProfessional`, with explicit overrides where two professionals must differ.
- `professional.spec.ts` keeps its literal `PROPS`, and `professionals-schema.test.ts` keeps its raw SQL rows: both test below or at the level the mother builds on.
- `seed-professional.ts` is a CLI, not a test, and keeps its own literals.
- In `scheduling`, state helpers (`aCancelledAppointment()`) appear only when a second file needs the same state, built with domain transitions.
- A mother that grows a method per state, or overrides typed as the entity, is the signal to revisit this ADR.
- Property-based testing with `fast-check` is left as a pending decision in `tech-stack.md` §6, to debate before the slot generation spec.

## Sources

- Martin Fowler, ["Object Mother"](https://www.martinfowler.com/bliki/ObjectMother.html) (2006): canned objects as personas; reaching a state by applying behavior to a canned object; the coupling of many tests to the mother's exact data.
- Nat Pryce, ["Test Data Builders: an alternative to the Object Mother pattern"](https://natpryce.com/articles/000714.html) (2007): the mother "does not cope at all well with variation"; defaults set to "commonly used or safe values" with per-field overrides.
- Steve Freeman, Nat Pryce, _Growing Object-Oriented Software, Guided by Tests_: test data builders as the book's pattern for test setup.
- Mark Seemann, ["Test Data Builders in C#"](https://blog.ploeh.dk/2017/08/15/test-data-builders-in-c/): defaults with explicit overrides, nested builders for composite objects.
- Mark Seemann, ["Anonymous Variables"](https://learn.microsoft.com/en-us/archive/blogs/ploeh/anonymous-variables): values that do not matter are marked as such but stay deterministic.
- Gerard Meszaros, _xUnit Test Patterns_: _Obscure Test_ with its causes _Irrelevant Information_ and _Mystery Guest_, and the _Parameterized_ and _Anonymous Creation Method_ remedies. Summarized in Thomas Countz, ["Essential & Relevant: A Unit Test Balancing Act"](https://8thlight.com/insights/essential-amp-relevant-a-unit-test-balancing-act).
- Dan Croak, ["Mystery Guest"](https://thoughtbot.com/blog/mystery-guest): "We explicitly specify only the attribute … that matters for this test".
- [`fishery`](https://github.com/thoughtbot/fishery), the library for the rejected option.
- [`fast-check`](https://fast-check.dev/), the property-based testing library mentioned for future work.
