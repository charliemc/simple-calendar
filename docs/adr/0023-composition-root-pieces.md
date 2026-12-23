# ADR-023: Composition root — the entry point chooses the pieces, modules assemble them

- **Status:** Accepted (2026-12-22). Amends ADR-014 (rules 1 and 3: what the entry point builds and what a module receives) and ADR-021 (decision 2: one exception to the `shared/` rule; decisions 5 and 6: `composeModules` no longer builds the shared ports; decision 7: how an HTTP test fixes a shared port).
- **Rules:** [`tech-stack.md` §4, Composition & Wiring](../constitution/tech-stack.md#composition--wiring), [Ports & Code Style](../constitution/tech-stack.md#ports--code-style) and [Folder Boundaries](../constitution/tech-stack.md#folder-boundaries)

## Context

The `fp-02e` spec (login) had to settle how an HTTP test fixes the `Clock`, since `composeModules` built the shared ports itself. The first proposal was an optional `clock` parameter in `composeModules`, used only by tests. The user rejected its reason: a dependency tree should be assembled with whichever pieces are needed, and a production signature should not exist because of a test. That opened the wiring as a whole.

```ts
// server.ts
const pool = createPool(env.DATABASE_URL);
const database = pgDatabaseBuilder({ pool });
const app = composeApp({ database, modules: composeModules({ database }) });
// on shutdown: await pool.end();
```

Inputs to the debate:

- **The user's view:**
  - building the pool and the `Database` in `server.ts` is poorly encapsulated;
  - services and configuration are different things and should not sit at the same level of a builder's `deps`;
  - the design should hold in a case the project does not have: PostgreSQL and MongoDB in one application, used by different modules or by the same one. If it needs special cases there, its concepts are mixed.
- **Project facts, against that case:**
  - the domain, the use cases, the repositories and the modules hold: each one asks for what it uses;
  - `Database` has a generic name, but its only method is `query(sql)`;
  - `server.ts` creates, wraps and closes each database by hand;
  - `GET /health` has `SELECT 1` written in its router;
  - `withTransaction(pool, work)` makes its caller know the `Pool`, and only its own test calls it;
  - five test files repeat `createPool` plus `pgDatabaseBuilder`;
  - `composeModules` does two jobs: it chooses `randomUuidIdGenerator` and it assembles the modules.
- **The user's earlier Express backend:** a client built from configuration hid the `Pool` and offered `query`, `transaction` and `close`, and each module chose its repositories. It was built when its file was imported and needed an `init()` call before use. Its single interface forced the client used inside a transaction to implement a `close()` that only threw.

## Decision

1. **What touches the outside world is chosen in `server.ts`; what a module builds on top of it is chosen by the module.**

   | Piece                                             | Chosen by   |
   | :------------------------------------------------ | :---------- |
   | Databases, email delivery and other network calls | `server.ts` |
   | `Clock` and `IdGenerator` (time and randomness)   | `server.ts` |
   | Repositories, over the connection they receive    | The module  |
   | `argon2`, `jose`: libraries that only compute     | The module  |

   A piece that touches the outside world is chosen in `server.ts` even when a single module uses it, so an HTTP test can replace it and never sends a real email.

2. **`composeModules` assembles and chooses nothing.** Every piece is a required field:

   ```ts
   // http-server/server.ts
   const postgres = postgresClientBuilder({ config: { url: env.DATABASE_URL } });

   const modules = composeModules({ postgres, idGenerator: randomUuidIdGenerator });
   const app = composeApp({ healthChecks: [postgres], modules });
   // on shutdown: await postgres.close();
   ```

3. **No production signature exists for a test.** A test is another entry point that chooses other pieces. `composeTestApp({ postgres, ...overrides })` starts from the pieces of `server.ts` and replaces any of them without changing its signature, as `setUp` does for a use case (ADR-022).

4. **The PostgreSQL client hides the `Pool`** and has two views (`src/shared/database/postgres/`):

   ```ts
   // postgres-database.ts: what a repository sees
   export interface PostgresDatabase {
     query<T>(sql: string, values?: unknown[]): Promise<T[]>;
     transaction<T>(work: (transaction: PostgresDatabase) => Promise<T>): Promise<T>;
   }

   // postgres-client.ts: what server.ts sees
   export interface PostgresClient extends PostgresDatabase {
     ping(): Promise<void>;
     close(): Promise<void>;
   }
   ```

   Whoever builds a resource closes it, so a repository cannot. The dependency is named `postgres`, not `database`, so another database can sit beside it. The client needs no `init()`: `pg` connects on the first query.

5. **`transaction` replaces `withTransaction`.** Its callback receives another `PostgresDatabase`, bound to the transaction's connection, so a repository works the same inside and outside. A `transaction` opened inside another joins it.

   If a query or a joined transaction fails inside, nothing is saved, even when the code that called it catches the error: the outer `transaction` rejects with `TransactionFailedError`, which carries the first failure in `cause`. An error nobody catches comes out as it is, so a controller can still map it.

6. **`GET /health` receives a list of `HealthCheck { ping(): Promise<void> }`** and does not know what they are. Its response does not change: `200 { status: 'ok', database: 'up' }` when all of them answer, `503 { status: 'error', database: 'down' }` when one fails. `composeApp` and `createApp` no longer receive a database.

7. **A builder's `deps` keeps collaborators and configuration apart.** Each port or service is a field of its own; the settings go together in one `config` field typed by its own `XConfig` interface.

8. **One exception to the `shared/` rule of ADR-021:** the two files that choose pieces, `http-server/server.ts` and `test-support/app.ts`, may import the adapters in `modules/shared/infrastructure/`. A composition root is by definition the place that knows every piece. The rest of the kernel stays closed to them.

Adding MongoDB would then take a `shared/database/mongo/` folder, its URL in `env.ts`, three lines in `server.ts` (build it, pass it, close it) and its field in `composeModules`. The module that uses it chooses which repository goes to each database. The domain, the use cases, `createApp`, the health router and the other modules would not change.

## Considered Options

### Fixing the `Clock` in HTTP tests

- **An optional `clock` in `composeModules`, `systemClock` by default:** production code never mentions it. A published pattern: the `bootstrap` function of _Architecture Patterns with Python_ declares production defaults that tests override. It hides which pieces production uses, and here its only reason was a test. **Rejected.**
- **Always the real clock:** enough for login, but available slots (`fp-04`) depend on the current time. **Rejected.**
- **Required pieces, chosen by the entry point.** **Chosen** (decisions 1 to 3).

### Who opens the databases

- **`server.ts` builds the pool and wraps it (status quo):** it knows the `Pool` and how to close it. **Rejected.**
- **Each module opens its own from a connection string,** as Grzybek's modules do (`MeetingsStartup.Initialize(connectionString, …)`). ADO.NET keeps one pool per connection string, so his modules share it. In Node every `new Pool` is another pool, and `node-postgres` recommends "usually just 1" per application. **Rejected.**
- **A `connections` object that groups, checks and closes every database:** `server.ts` would not change when one is added. It mixes handing out databases with closing them, repeats the client's functions, and once the client hides the `Pool` it adds nothing. **Rejected.**
- **One client per database, built in `server.ts`.** **Chosen.**

### Who chooses a module's adapters

- **`server.ts` chooses the repositories too:** any module could run in memory. `server.ts` would have to know which repository of each module goes to which database, and ADR-014 already rejected it because the module stops owning its infrastructure. **Rejected.**
- **The module.** **Chosen.** Use cases already receive their ports, so splitting a module builder later touches none of them.

### Importing the shared adapters from `server.ts`

- **A `systemPorts` object exported from `modules/`:** it keeps the import rule intact, but it groups pieces with nothing in common, and an email adapter would not fit in it. **Rejected.**
- **Moving `Clock` and `IdGenerator` to `src/shared/`:** no exception is needed, but domain ports would leave the kernel. **Rejected.**
- **An exception for the two files that choose pieces.** **Chosen.** ADR-021 rejected an exception for `*.test.ts` because any test could use it; this one names two files.

### Transactions

- **Deleting `withTransaction` until a phase needs it:** the least code. It is tested and handles a broken connection that must not be reused. **Rejected.**
- **`transaction` only in `PostgresClient`:** a repository could not use it, and saving several rows at once is its usual use: in the user's earlier backend, 11 of the 12 files that open a transaction are a repository or a writer. **Rejected.**
- **`transaction` in `PostgresDatabase`.** **Chosen.**

### An error caught inside a transaction

- **Committing anyway, as `withTransaction` does:** PostgreSQL answers `ROLLBACK` to the `COMMIT` of a transaction in which a query failed, without an error, so the caller believes its rows are saved. With a joined transaction that fails for another reason, `COMMIT` does save the rows it had written before failing. **Rejected.**
- **Rejecting with the original error:** no new class, but the caller sees an error its own code already catches, with no hint that the transaction is the problem. **Rejected.**
- **Rejecting with `TransactionFailedError`:** one rule for both cases. **Chosen.**

## Consequences

- Delivered in its own pull request before `fp-02e`. The only change in behaviour is `TransactionFailedError`, and no production code opens a transaction yet. `shared/database/` becomes `shared/database/postgres/`, repositories receive `postgres`, and the ESLint exception is added.
- The pool can no longer be inspected from a test, so its guarantees are checked by their effect: an idle connection that PostgreSQL closes does not break the next query, and finished transactions leave the pool usable.
- `fp-02e` adds `clock` and `config` to `composeModules`, with `systemClock` chosen in `server.ts`.
- **Two repositories in one transaction** is not built. When a use case needs it, it declares a port, and the port's adapter builds the repositories over the open transaction (`postgres.transaction((transaction) => work({ … }))`): a transaction lives in one connection, and the module's own repositories may use any connection of the pool.
- No wiring makes a write to two databases atomic. A use case that needs it calls for its own decision.

## Sources

- Mark Seemann, ["Composition Root"](https://blog.ploeh.dk/2011/07/28/CompositionRoot/) (2011): "a (preferably) unique location in an application where modules are composed together"; "Only at the entry point of the application is the entire object graph finally composed."
- Alistair Cockburn, ["Hexagonal Architecture"](https://alistair.cockburn.us/hexagonal-architecture/) (2005): the application "can be configured to run decoupled from external databases using an in-memory oracle, or mock, database replacement; or it can run against the test- or run-time database".
- Kamil Grzybek, [`MeetingsStartup.cs`](https://github.com/kgrzybek/modular-monolith-with-ddd/blob/master/src/Modules/Meetings/Infrastructure/Configuration/MeetingsStartup.cs) and [`DataAccessModule.cs`](https://github.com/kgrzybek/modular-monolith-with-ddd/blob/master/src/Modules/Meetings/Infrastructure/Configuration/DataAccess/DataAccessModule.cs): the host hands each module a connection string, a logger and configuration, and the module registers its own repositories.
- Microsoft, ["SQL Server connection pooling"](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql-server-connection-pooling): "A connection pool is created for each unique connection string."
- [node-postgres, Pooling](https://node-postgres.com/features/pooling): "You generally want a limited number of these in your application and usually just 1."
- Microsoft, ["Dependency injection guidelines"](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection/guidelines): the container "is responsible for cleanup of types it creates"; for an instance it did not create, "the developer is responsible for disposing the services".
- Harry Percival, Bob Gregory, _Architecture Patterns with Python_, [chapter 13](https://github.com/cosmicpython/book/blob/master/chapter_13_dependency_injection.asciidoc): "Declare default dependencies but allow us to override them."
