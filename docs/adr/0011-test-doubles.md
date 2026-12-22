# ADR-011: Test doubles — fakes verified by shared contract suites

- **Status:** Accepted (2026-12-11). Amended (2026-12-21) by [ADR-021](0021-folder-structure.md), rule 7: a fake is an adapter of its port and lives in `infrastructure/`, in its own adapter folder beside the real adapter's; the contract stays next to the port, in `domain/<aggregate>/ports/`. Amended (2026-12-22, `fp-02d`): behaviour any implementation of the port should share goes in the contract, even when PostgreSQL is what enforces it.
- **Rules:** [`tech-stack.md` §6, Test Doubles](../constitution/tech-stack.md#test-doubles)

## Context

`tech-stack.md` §6 left the mocking strategy pending after `fp-02a`: how tests replace dependencies, how fake state is reset, and where shared fakes live. `fp-02b` brings the first use case (`AuthenticateProfessional`), so its tests need an answer.

Inputs to the debate:

- **Past experience.** `jest-mock-extended` plus `jest-when` meant no hand-written fakes, but every test that needed a repository declared the repository and its behavior again. The same setup was repeated across many tests instead of one fake being reused.
- **The worry about fakes.** Once a fake mirrors a parameter or a behavior of the real adapter, it holds logic that seems to need tests of its own.
- **Matt Pocock's `tdd` skill** (`mocking.md`): mock only at system boundaries (external APIs, sometimes the database, time and randomness), never your own modules, and inject dependencies through specific, SDK-style interfaces. Its `tests.md` lists call-count assertions and mocks of internal collaborators as red flags.
- **Project facts:**
  - Our hexagonal layers already turn every boundary into a port (`ProfessionalRepository`, `PasswordHasher`, `Clock`, `IdGenerator`, token issuance).
  - Integration tests run serially (`fileParallelism: false`, one shared database).
  - The `pre-push` hook runs only unit tests.
  - Repository tests already check the port's contract (§6).
  - Vitest 5.1.2 ships `vi.when(...).calledWith(...)`, the built-in equivalent of `jest-when`.
  - The only existing doubles are a fake `pg` `Pool` in `pool.spec.ts` (`vi.fn` + `as unknown as Pool`) and `vi.spyOn(console)` calls that silence expected logs.

## Decision

1. **Only ports are replaced.** Domain and application code is never doubled, and modules are never mocked with `vi.mock`.
2. **Use cases are tested with fakes.** Each port has one hand-written, reusable fake, created fresh inside each test (Arrange-Act-Assert), so there is no module-level fake and no reset in `beforeEach`. `Clock` and `IdGenerator` get trivial fixed-value fakes.
3. **Every fake passes a contract suite shared with the real adapter.** The port's tests are written once, as a function that receives a factory:

   ```ts
   // domain/professional-repository.contract.ts
   export function professionalRepositoryContract(
     makeRepository: () => Promise<ProfessionalRepository>,
   ): void {
     let repository: ProfessionalRepository;

     beforeEach(async () => {
       repository = await makeRepository();
     });

     it('returns null when no professional has the email', async () => { … });
     it('finds a saved professional by email', async () => { … });
     it('rejects a second professional with the same email', async () => { … });
   }
   ```

   Both implementations run it:

   ```ts
   // domain/in-memory-professional-repository.fake.spec.ts (unit, no Docker)
   describe('in-memory ProfessionalRepository', () => {
     professionalRepositoryContract(async () => inMemoryProfessionalRepository());
   });

   // infrastructure/persistence/pg-professional-repository.test.ts (integration)
   describe('PgProfessionalRepository', () => {
     professionalRepositoryContract(async () => {
       await pool.query('TRUNCATE professionals');
       return pgProfessionalRepository({ database });
     });

     // Real-only cases go here: what only PostgreSQL does, such as concurrency or transactions.
   });
   ```

   Writing the fake is the only new work (a `Map` and a few lines). The tests already existed and now check both implementations, so a fake that drifts from the real adapter fails a test. (First written with the unique email violation as a real-only case; any other database should reject it too, so it belongs in the contract.)

4. **PostgreSQL guarantees are proven against PostgreSQL.** `EXCLUDE` overlaps, concurrency, transactions and constraints get integration tests against the real database, agreed in each feature's spec.
5. **No doubles of third-party code.** Adapters (`pg`, `argon2`, `jose`) get narrow integration tests against the real library. A path that cannot be triggered for real stays untested and is accepted as a known gap.
6. **Assert on outputs and state.** Interaction assertions are only for a call that is itself the required observable behavior (for example, an email being sent), or one the spec names. `vi.spyOn(console)` to silence an expected log is allowed.
7. **Naming and placement.**
   - The fake lives next to its port and is named like the real adapter with an `in-memory` prefix and a `.fake.ts` suffix. The contract is `<port>.contract.ts`.
   - The build excludes both suffixes, and only test files import them.
   - Function names follow the builder naming in §4, whatever that becomes (removing the `Builder` suffix is a separate debate).

## Considered Options

### `mock<Port>()` + `vi.when` in each test (the `jest-mock-extended` + `jest-when` style)

`vitest-mock-extended` builds a typed mock of any interface, and `vi.when` (now built into Vitest) answers by argument.

- **Pro:** no fake to write or maintain, and each test's Arrange shows exactly what the collaborator answers.
- **Con:** each test declares the behavior again, the duplication from past experience.
- **Con:** a call whose arguments match no `calledWith` returns `undefined`, which is falsy. A "wrong password" test can pass by accident when `verify` was never configured for those arguments.
- **Con:** it invites interaction assertions, adds a dependency, and nothing checks that the stubbed answers match the real adapter.

**Rejected:** it gives up the reuse of fakes and has no protection against drift.

### Real adapters first (Khorikov's managed dependencies)

Khorikov's _Unit Testing Principles, Practices, and Patterns_ splits dependencies into two kinds:

- _managed_ ones, such as the application's own database, which only the application reaches. These should be tested for real;
- _unmanaged_ ones, such as email or third-party APIs, whose effects other systems see. Only these should be mocked.

Under this option, use cases would run against PostgreSQL, `argon2` and `jose`, all local and cheap.

- **Pro:** highest fidelity, no fake code at all, and the tests exercise what actually ships.
- **Con:** integration tests run serially, so every use-case test lengthens the suite. Real `argon2` costs tens of milliseconds per hash.
- **Con:** use-case tests drop out of `pre-push` and need Docker during the TDD loop.

**Rejected as the default:** speed and the `pre-push` loop matter more here. The contract suites recover most of the fidelity, and the real database still covers what only it guarantees (rule 4).

### Hybrid: fakes by default, real adapters for use cases that depend on a database guarantee

- **Pro:** a fake never has to imitate `EXCLUDE` or locking.
- **Con:** it adds a per-port judgment call to every feature.

**Rejected:** the guarantees are already covered by rule 4's integration tests at the repository or HTTP level, so the simpler rule (fakes everywhere) holds.

### Fakes without contract tests (the pattern before this ADR)

`tech-stack.md` §4 said "test fakes are object literals implementing the port", without saying how they stay faithful.

- **Pro:** the least code.
- **Con:** nothing detects a fake that drifts from the real adapter. _Software Engineering at Google_ puts it plainly: "A fake must have its own tests to ensure that it conforms to the API of its corresponding real implementation."

**Rejected:** contract suites cost almost nothing here, because the repository tests already have that shape.

### Doubles of third-party libraries

`pool.spec.ts` used a fake `pg` `Pool` to check the `BEGIN`/`COMMIT`/`ROLLBACK` sequence and the failing-`ROLLBACK` path.

- **Pro:** it covers paths that are hard to trigger for real.
- **Con:** it asserts on the library's protocol rather than on outcomes. It drifts silently when the library changes (the reason Google offers `@DoNotMock`).
- **Con:** it needs `as unknown as` casts.

**Rejected:** "Don't mock what you don't own" (Freeman and Pryce). Our ports already are the thin wrappers they recommend, so the wrappers get narrow integration tests instead. `pool.test.ts` already proves commit and rollback by their effect on the database.

## Consequences

- `pool.spec.ts` loses its `withTransaction` doubles, and `pool.test.ts` absorbs what only they covered: the returned value, client release and rethrowing the original error. The failing-`ROLLBACK` path is now an accepted, untested gap.
- `fp-02c`, the first consumer (numbered `fp-02b` when this ADR was written):
  - added the `tsconfig.build.json` exclusion and the ESLint import restriction for `*.fake.ts` and `*.contract.ts`;
  - wrote the first fakes and contracts (`ProfessionalRepository`, `PasswordHasher`, `IdGenerator`);
  - rewrote AC-3 ("in-memory fakes" plus a spy on the dummy hash) under these rules.
- Specs that rely on database guarantees must state integration acceptance criteria for them. For example, the concurrency check for appointments:
  - N simultaneous bookings of the same slot, with the race forced on every run (first written with a bare `Promise.all`, which depends on timing; amended 2026-12-22);
  - exactly one `201`, the rest `409`;
  - a single stored appointment.
- A fake that grows real logic is a signal. Its contract suite keeps it honest, and if imitating the adapter becomes expensive, this ADR is the place to revisit.

## Sources

- Titus Winters, Tom Manshreck, Hyrum Wright (eds.), [_Software Engineering at Google_, ch. 13 "Test Doubles"](https://abseil.io/resources/swe-book/html/ch13.html):
  - prefer real implementations, then fakes, then stubbing, then interaction testing;
  - fakes need their own conformance tests, and the owner of the real implementation should maintain them;
  - stubbing and mocking frameworks are easy to overuse.
- Vladimir Khorikov, [_Unit Testing Principles, Practices, and Patterns_](https://www.manning.com/books/unit-testing) and ["Styles of unit testing"](https://enterprisecraftsmanship.com/posts/styles-of-unit-testing/): output-based tests beat state-based ones, which beat communication-based ones; mocks are only for unmanaged dependencies.
- Khalil Stemmler, ["Managed vs. Unmanaged Dependencies"](https://khalilstemmler.com/wiki/managed-vs-unmanaged-dependencies/).
- Steve Freeman, Nat Pryce, _Growing Object-Oriented Software, Guided by Tests_: "don't mock what you don't own". Summarized in Google's Testing on the Toilet, ["Don't Mock Types You Don't Own"](https://testing.googleblog.com/2020/07/testing-on-toilet-dont-mock-types-you.html).
- Martin Fowler, ["IntegrationTest"](https://martinfowler.com/bliki/IntegrationTest.html): narrow integration tests for the code that talks to an external system.
- James Shore, ["Testing Without Mocks: A Pattern Language"](https://www.jamesshore.com/v2/projects/nullables/testing-without-mocks): sociable, state-based tests and narrow integration tests instead of mocks.
- Matt Pocock's `tdd` skill (`mocking.md`, `tests.md`), installed from `mattpocock/skills`.
- [`vitest-mock-extended`](https://www.npmjs.com/package/vitest-mock-extended) and [`vitest-when`](https://github.com/mcous/vitest-when), the libraries for the rejected option. Vitest 5 ships `vi.when` natively.
