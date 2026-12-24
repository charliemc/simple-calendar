# ADR-024: Test levels — a level exists only if it catches what the others cannot

- **Status:** Accepted (2026-12-24). Amends ADR-020 (`tech-stack.md` §7): flows that chain endpoints get no tests of their own for now.
- **Rules:** [`tech-stack.md` §6, Testing Strategy](../constitution/tech-stack.md#6-testing-strategy-tdd)

## Context

Since `fp-02c`, `tech-stack.md` §6 left two questions open: whether tests split into adapter, HTTP and end-to-end flow tests, and where a command's state change is verified. The debate waited for `fp-02e`, once login gave a flow to chain.

Project facts:

- `register-professional.spec.ts` checked only the returned `{ id }`. Without the call to `save` it stayed green, and only two HTTP tests failed, as a side effect: the `409` of signup and the `200` of login. With a wrong name saved, no test failed. Both cases were checked by breaking the code.
- No test ran `server.ts` or the compiled code in `dist/`. The last recorded start is the manual check of `fp-02b` (AC-6), and six pull requests have changed `server.ts` since.
- `fp-02f` (AC-3) already asks for a `GET /auth/me` test with a token obtained from `POST /auth/login`.
- The whole suite takes about 3 seconds in CI, 1.6 of them for integration, so speed decides nothing here.
- `pre-push` runs only unit tests, so it needs no Docker (ADR-011).

## Decision

1. **A command that changes state has a test that reads back, through the port, what it saved.** It lives in the command's own spec, over the fake:

   ```ts
   await registerProfessional({
     name: 'Ada Lovelace',
     email: 'owner@example.com',
     password: PASSWORD,
   });

   const saved = await professionalRepository.findByEmail(createEmail('owner@example.com'));
   expect(saved).toMatchObject({ id: ID, email: 'owner@example.com', name: 'Ada Lovelace' });
   ```

   The port's contract, shared with the PostgreSQL adapter, guarantees that what goes in through `save` comes out through `findByEmail` there too. What a collaborator produces, such as the password hash, is left to its own tests.

2. **There are three levels, and each one catches something the others cannot:**

   | Level   | What only it catches                                                                        |
   | :------ | :------------------------------------------------------------------------------------------ |
   | Unit    | Every rule and edge case of the domain, the use cases and the adapters that need no service |
   | Adapter | SQL that does not do what its port promises                                                 |
   | HTTP    | One endpoint's request, response and error mapping, over the real module                    |

3. **No test starts the server, and that gap is accepted.** CI type-checks and compiles `server.ts`, but never runs it.

4. **No separate flow tests for now.** HTTP tests keep preparing their state through earlier endpoints, so the `GET /auth/me` test that `fp-02f` brings goes through signup and login. This is provisional: how HTTP tests prepare their state has its own pending decision in `tech-stack.md` §6, which may reopen this point.

5. **No new configuration.** The suffix says what a test needs to run: nothing but Node (`*.spec.ts`), or PostgreSQL (`*.test.ts`). The file it sits next to says its level. `pre-push` runs the affected unit tests, and CI runs everything.

6. **"HTTP tests", not "HTTP contract tests".** In this repository a contract is a port's `<port>.contract.ts` suite.

## Considered Options

### Where a command's state change is verified

- **Output only (status quo):** the spec does not check the main thing the command does. **Rejected.**
- **The command over PostgreSQL and `argon2`,** as Khorikov recommends for the application's own database: the closest to production. It adds a second test file per command, runs only with Docker, and its main argument, that a replacement may not behave like the database, is already answered by the shared contract (ADR-011). **Rejected.**
- **In the command's spec, through the port.** **Chosen.** Khorikov reads the state back through the production repository too.

### End-to-end

- **Separate flow tests over the test app** (signup → login → `GET /auth/me`): the flow reads in one place, but it would repeat the `GET /auth/me` test of `fp-02f` and catch nothing new. **Rejected for now** (decision 4).
- **One start-up test:** compile the backend, start `dist/http-server/server.js`, expect `200` from `GET /health` and stop it with `SIGTERM`. It was built in this pull request, and it failed as expected with a compiled import and the shutdown broken on purpose. In review the user judged that it adds no value. Nothing is deployed yet, so a server that does not start affects nobody. **Rejected.**
- **No test above HTTP.** **Chosen.**

### Organization

- **A suffix and a Vitest project per level** (`*.http.test.ts`, `*.adapter.test.ts`): each level could run on its own, at the cost of renaming every integration test and more configuration, to split 1.6 seconds. Worth another look when one level becomes slow. **Rejected.**
- **Integration tests in `pre-push`:** failures would show before pushing, but no push without Docker, which ADR-011 avoids on purpose. **Rejected.**
- **The current suffixes and projects.** **Chosen.**

## Consequences

- `register-professional.spec.ts` gains the test of decision 1. Production code does not change.
- A server that does not start or shut down is noticed only when someone runs it.
- That the token answered by login belongs to whoever logged in is still proven only by the chained test of `fp-02f`: `fixedTokenService` ignores the id it receives. The debate on state preparation must keep this covered.
- Browser end-to-end tests are left to a pending decision for the `fp-07` spec. They would be the first tests to start the real server.

## Sources

- Vladimir Khorikov, ["When to Mock"](https://enterprisecraftsmanship.com/posts/when-to-mock/): "Use real instances of managed dependencies in tests."
- Vladimir Khorikov, ["How to Assert Database State?"](https://enterprisecraftsmanship.com/posts/how-to-assert-database-state/): read the state back through the existing repository, "a window into the state of the system".
- Titus Winters, Tom Manshreck, Hyrum Wright (eds.), _Software Engineering at Google_:
  - [chapter 11](https://abseil.io/resources/swe-book/html/ch11.html): size (the resources a test needs) and scope (the code it verifies) are separate dimensions, which here are the suffix and the level;
  - [chapter 12](https://abseil.io/resources/swe-book/html/ch12.html): test state, not interactions; `createUser` is checked with `getUser`;
  - [chapter 14](https://abseil.io/resources/swe-book/html/ch14.html): "multiple smaller pairwise integration tests that represent the overall scenario" rather than one enormous test.
- James Shore, ["Testing Without Mocks: A Pattern Language"](https://www.jamesshore.com/v2/projects/nullables/testing-without-mocks): overlapping tests create "a strong linked chain of tests"; "one or two end-to-end tests that make sure your code starts up and runs a common workflow", which are not there to catch errors. Not followed here (decision 3).
- Ham Vocke, ["The Practical Test Pyramid"](https://martinfowler.com/articles/practical-test-pyramid.html): "it's totally okay to come up with other names for your test layers, as long as you keep it consistent."
