# ADR-014: Wiring and composition root — framework-free context modules assembled per process

- **Status:** Accepted (2026-12-12). Supersedes ADR-009. Amended (2026-12-12): the REST composition root splits into `server.ts` (process lifecycle) and `composition-root.ts` (the app graph), rule 1. Amended (2026-12-14): `composition-root.ts` lives in `src/composition/`, imported through `#composition/*`, and HTTP integration tests pass the real `IdGenerator` (ADR-019), rule 1. Amended (2026-12-21) by [ADR-021](0021-folder-structure.md), rules 1 and 5: `composeModules({ database })` (`modules/compose-modules.ts`) builds the shared ports and every module once per process, `composeApp({ database, modules })` (`http-server/compose-app.ts`) builds only the HTTP side, and module tests reach the app only through `test-support/app.ts`. Amended (2026-12-22) by [ADR-023](0023-composition-root-pieces.md), rules 1 and 3: `server.ts` chooses every piece that touches the outside world, `composeModules` only assembles, and the PostgreSQL client hides the pool. The paths below predate ADR-021.
- **Rules:** [`tech-stack.md` §4, Composition & Wiring](../constitution/tech-stack.md#composition--wiring)

## Context

`fp-02b` brings the first real endpoint (`POST /auth/signup`), so the object graph of `apps/api` must be wired for the first time. ADR-009 had sketched it: each context exposes `createIdentityModule(deps) → { router, requireAuth }`, which `server.ts` assembles, with no DI framework. The draft `fp-02b` spec went further and had `server.ts` build every adapter of every context (`pgProfessionalRepositoryBuilder`, `argon2PasswordHasherBuilder`) and pass them to the module. Neither had been debated.

Inputs to the debate:

- **Past experience.** No DI container on the backend, only Angular's injector on the frontend. Backends were plain Express and TypeScript, wired through `index.ts` files in each folder that needed construction (`foo/application/index.ts` built the use cases of `foo/application`).
- **Prior research by the user** (a written guide on wiring in a modular monolith):
  - the wiring lives at the module's edge, in its infrastructure;
  - the module builder receives external dependencies, builds its own repositories, adapters and use cases, and returns its public use cases;
  - when a module grows, its builder splits hierarchically (`composition/build-repositories.ts`, `build-commands.ts`, …) instead of moving wiring into `application/`;
  - no decorators, no autowiring, no global service locator;
  - a very large wiring is a sign of a bounded context that is growing too much.
- **Worries raised in the debate:**
  - a module should be a pluggable piece that can be added or removed without touching the rest, as in Angular or Nest;
  - a module that exports an Express router ties the context to one framework, while the same use cases could be driven by Fastify, WebSockets or several apps at once;
  - whether a REST app and a WebSocket app share one PostgreSQL pool or build their own;
  - whether an explicit module interface breaks the open–closed principle, since it must be updated whenever the module gains a use case.
- **Project facts:**
  - `server.ts` builds the pool and a `Database` and calls `createApp({ database })`; no context is wired yet.
  - `createApp` mounts the health router, the 404 fallback and `errorHandler`, and knows no context.
  - ESLint forbids `shared/` from importing `contexts/` and anything outside a context from importing its `domain/` or `application/`.
  - Services are built by `xBuilder(deps)` closures (ADR-010, ADR-012). Use-case tests use fakes verified by contract suites (ADR-011).

## Decision

1. **Each process has one composition root, at its entry point.** Each CLI is its own. The REST process's root is split in two files so tests reuse the graph without the process lifecycle:
   - `server.ts` owns the process lifecycle: it reads the configuration, builds the process-wide resources (the pool and its `Database`, and the shared ports `IdGenerator` and later `Clock`), calls `composeApp`, listens and owns the shutdown (`pool.end()`);
   - `composition/composition-root.ts` exports `composeApp(deps)`, which receives those already-built resources, builds each context module and the transport adapters from the modules, and returns the app from `createApp`. It reads no environment and never listens.

   `test-support/` calls the same `composeApp` with the test `Database` and the ports a test needs (a fixed `Clock`, the real `IdGenerator`, so concurrent creations never collide on the id; ADR-019), so tests never duplicate the wiring. The folder has its own subpath import, `#composition/*`, so `test-support/` and endpoint tests import `composeApp` without parent-relative paths.

2. **One PostgreSQL pool per process.** Every entry point that runs in the same process (a REST app and a WebSocket app, for instance) shares that pool. Separate processes have one pool each, and the sum of their `max` values must fit PostgreSQL's `max_connections`.

3. **Each context builds its own graph through a framework-free module builder.** `identityModuleBuilder(deps)` (`contexts/identity/infrastructure/identity-module.ts`) receives only process-wide resources and shared ports, and builds the context's adapters and use cases itself:

   ```ts
   export interface IdentityModule {
     registerProfessional: RegisterProfessional;
   }

   export interface IdentityModuleDeps {
     database: Database;
     idGenerator: IdGenerator;
   }

   export function identityModuleBuilder({
     database,
     idGenerator,
   }: IdentityModuleDeps): IdentityModule {
     const professionalRepository = pgProfessionalRepositoryBuilder({ database });
     const passwordHasher = argon2PasswordHasherBuilder();

     const registerProfessional = registerProfessionalBuilder({
       professionalRepository,
       passwordHasher,
       idGenerator,
     });

     return { registerProfessional };
   }
   ```

   A context's adapters never appear in `server.ts`, so adding one changes only its module.

4. **A module exposes use cases, never framework objects.** Its public interface is an explicit `interface` with one field per use case, typed by the use case's own signature type. A use case is exposed only once an adapter or another context uses it. Repositories, adapters and anything else the builder creates stay private. Another context's module receives what it needs from a module as plain functions, never as Express middleware.

5. **Transport adapters are separate from the module, inside the context.** `contexts/<context>/infrastructure/http/` holds the Express adapter (routers, Zod DTOs and, from `fp-02d`, `requireAuth`). Each adapter is built from the use cases it needs:

   ```ts
   // composition/composition-root.ts
   export function composeApp({ database, idGenerator }: AppDeps): Express {
     const identity = identityModuleBuilder({ database, idGenerator });

     return createApp({ database, routers: [authRouterBuilder(identity)] });
   }

   // server.ts
   const env = loadEnv(process.env);
   const pool = createPool(env.DATABASE_URL);
   const database = pgDatabaseBuilder({ pool });

   const app = composeApp({ database, idGenerator: randomUuidIdGenerator });
   ```

   Another transport (WebSockets, another HTTP framework) gets its own adapter folder and reuses the same module builder. Guards are built the same way: in `fp-02d`, `requireAuthBuilder` turns an identity use case into Express middleware.

6. **Hierarchical composition when a module grows.** A module builder starts as one file. When it becomes hard to read, it splits by kind into `infrastructure/composition/` (`build-repositories.ts`, `build-queries.ts`, `build-commands.ts`, …), and `identity-module.ts` only combines them. A builder that keeps growing after that split is a signal to review the context's boundaries, not the wiring.

7. **Pure DI.** No DI container, no decorators and no module-level construction: every graph is built by calling functions from a composition root.

## Considered Options

### `server.ts` builds every adapter (the draft spec)

```ts
const professionalRepository = pgProfessionalRepositoryBuilder({ database });
const passwordHasher = argon2PasswordHasherBuilder();
const identity = identityModuleBuilder({ professionalRepository, passwordHasher, idGenerator });
```

- **Pro:** the module could be built with fakes.
- **Con:** `server.ts` knows the internals of every context and grows with every adapter. It becomes the "God bootstrap file" the user's guide warns about.
- **Con:** a context no longer owns its infrastructure, so it is not a pluggable piece.
- **Con:** the testing benefit is not needed. Use cases are tested with fakes (ADR-011), and the whole module is tested end to end.

**Rejected.**

### The module returns an Express router (ADR-009)

```ts
createIdentityModule(deps) → { router, requireAuth }
```

- **Pro:** one call gives the host everything it mounts. Nest does the same, since controllers live inside modules.
- **Con:** Nest can do it because it abstracts the HTTP platform: the same controllers run on Express or Fastify. Here there is no such layer, so the context's public API would be Express objects.
- **Con:** another entry point (a WebSocket app, a CLI, a worker) could not reuse the module, and the cross-context contract (`requireAuth` for `scheduling`) would be an Express middleware.

**Rejected,** which is why this ADR supersedes ADR-009. A framework switch alone would not justify the change, since it is unlikely. Reusing one module across entry points and keeping cross-context contracts framework-free do, and the cost is one function boundary.

### Transport adapters in the host, outside the contexts

Grzybek's reference monolith has a "very thin" API that delegates to each module's interface, with no HTTP code inside the modules.

- **Pro:** the strictest separation; contexts hold no transport code.
- **Con:** a context's HTTP contract (routes, Zod DTOs) would live far from its use cases, in a host folder that grows with every context.

**Rejected** in favour of `infrastructure/http/` inside each context, which keeps the same separation from the module while leaving each context cohesive.

### One dispatcher per module (`executeCommand` / `executeQuery`)

Grzybek's modules expose the same three methods to the API (`ExecuteCommandAsync<TResult>(command)`, `ExecuteCommandAsync(command)`, `ExecuteQueryAsync<TResult>(query)`).

- **Pro:** the module interface never changes when a use case is added.
- **Con:** every new command still needs registering, only in a mediator instead of the interface.
- **Con:** command objects and a bus add indirection, and the caller loses the exact types a plain typed function gives.

**Rejected.**

### Inferred module type (`ReturnType<typeof identityModuleBuilder>`)

- **Pro:** nothing to keep in sync when a use case is added.
- **Con:** whatever the builder returns becomes public by accident. A repository returned "for a script" would let other contexts bypass the use cases.
- **Con:** widening the module's API would not show up as an interface change in review.

**Rejected.** The explicit interface does not break the open–closed principle. Adding a use case extends the contract by one line, existing consumers do not change, and signatures are not duplicated, because each field reuses the use case's type.

### The whole REST root in `server.ts` (this ADR before its amendment)

- **Pro:** one file holds the whole process.
- **Con:** integration tests need the same app without `listen()` or environment reads, so `test-support/` would repeat the module and adapter wiring, and the copy could drift from production.

**Rejected** by the amendment: `composeApp` takes already-built resources, so production passes the real ones and tests pass the test `Database` and the ports they need. Taking the configuration instead was also rejected: tests would have to fabricate an environment and could not inject fixed ports.

### `index.ts` files that build at import time (past experience)

- **Pro:** familiar, no ceremony.
- **Con:** construction happens when a file is imported, so the order is implicit, circular imports fail at load time, and replacing a piece in a test needs `vi.mock`, which ADR-011 rules out.
- **Con:** barrel files are discouraged in application code (TkDodo, Atlassian).

**Rejected.** Builders that only export functions are allowed, and that is what rule 6 does.

### DI container (awilix, tsyringe, InversifyJS)

- **Pro:** registration by convention in large applications.
- **Con:** Seemann recommends Pure DI unless convention-based registration pays off, and here it would not.
- **Con:** decorators and autowiring clash with the functional style (ADR-010) and hide the graph.

**Rejected.**

## Consequences

- `fp-02b`:
  - writes `identityModuleBuilder({ database, idGenerator })` returning `{ registerProfessional }`, and `authRouterBuilder({ registerProfessional })` in `identity/infrastructure/http/`;
  - extends `createApp` to `createApp({ database, routers })`;
  - makes `server.ts` build the shared ports and call `composeApp`, which builds the identity module in `composition-root.ts`;
  - runs its HTTP integration tests on the real identity module over the test database.
- `fp-02c` builds token issuance inside the identity module from process configuration (the secret, a `Clock`), not in `server.ts`. Its draft spec and the `fp-02d` one are aligned with this ADR in the same pull request.
- `fp-02d` exposes the token check as an identity use case and builds `requireAuth` in `identity/infrastructure/http/`. `scheduling`'s HTTP adapter receives that middleware from the composition root, while the `scheduling` module never sees it.
- Commands that need a transaction cannot rely on per-request scopes, because services are built once per process. The transaction enters through a transaction-bound `Database`, to settle with the first multi-write command.
- How routes, controllers and middlewares are written inside `http/` is settled in ADR-015.

## Sources

- Mark Seemann, ["Composition Root"](https://blog.ploeh.dk/2011/07/28/CompositionRoot/) (2011): "a (preferably) unique location in an application where modules are composed together", "as close as possible to the application's entry point"; "Only applications should have Composition Roots."
- Mark Seemann, ["Composition Root location"](https://blog.ploeh.dk/2019/06/17/composition-root-location/) (2019): the root sits "near the point where user code first executes"; "each test has its own Composition Root".
- Mark Seemann, ["Composition Root reuse"](https://blog.ploeh.dk/2015/01/06/composition-root-reuse/) (2015): "Composition Roots aren't reusable"; what is shared across applications are libraries.
- Mark Seemann, ["Pure DI"](https://blog.ploeh.dk/2014/06/10/pure-di/) (2014): DI without a container, "in many cases, better than DI with a DI Container".
- Mark Seemann, ["When to use a DI Container"](https://oreil.ly/iGpDL): containers pay off with convention-based registration.
- Mark Seemann, Steven van Deursen, _Dependency Injection Principles, Practices, and Patterns_ (Manning, 2019).
- Kamil Grzybek, [`modular-monolith-with-ddd`](https://github.com/kgrzybek/modular-monolith-with-ddd): "Each Module has its own Composition Root"; the API host initializes each module; "Each module has the same interface signature exposed to the API"; a "very thin" API that delegates to modules.
- Alistair Cockburn, Hexagonal Architecture, as summarized in Herberto Graça, ["Ports & Adapters Architecture"](https://medium.com/the-software-architecture-chronicles/ports-adapters-architecture-d19f2d476eca): the application can be driven "by users, programs, automated test or batch scripts"; driving adapters sit outside the core.
- [NestJS — Modules](https://docs.nestjs.com/modules): providers are private by default, and exports are the module's public interface.
- [node-postgres — Pooling](https://node-postgres.com/features/pooling): "You generally want a limited number of these in your application and usually just 1."
- TkDodo, ["Please stop using barrel files"](https://tkdodo.eu/blog/please-stop-using-barrel-files); Atlassian, ["Faster builds when removing barrel files"](https://www.atlassian.com/blog/atlassian-engineering/faster-builds-when-removing-barrel-files).
