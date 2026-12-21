# ADR-021: Backend folders — modules, entrypoints and shared code by level

- **Status:** Accepted (2026-12-21). Amends ADR-007 (contexts live in `src/modules/`) and ADR-014 (rules 1 and 5: `composeModules` and `composeApp({ database, modules })`).
- **Rules:** [`tech-stack.md` §4, Folder Boundaries](../constitution/tech-stack.md#folder-boundaries) and [Composition & Wiring](../constitution/tech-stack.md#composition--wiring); aliases in §3.3.

## Context

With `fp-02c` merged, the backend had one context (`identity`), one endpoint and the app around it. Before `fp-02d` the user reviewed the folder layout, to settle it before the codebase grows. What bothered them: there was no clear boundary between the domain modules and the entrypoint, the Express app.

```text
apps/api/src/
├── server.ts                     # process lifecycle
├── composition/composition-root.ts
├── contexts/identity/            # domain/, application/, infrastructure/ (http/, persistence/, crypto/, identity-module.ts)
└── shared/
    ├── domain/                   # kernel: Id, ProfessionalId, errors/, validate-fields, IdGenerator
    ├── infrastructure/
    │   ├── config/ · database/ · system/
    │   └── http/                 # create-app, error middlewares, /health, http-error, parse-request
    └── utils/
```

Inputs to the debate:

- **Past experience.** The user's earlier Express backend kept controllers in the app (`src/apps/api/routes/<audience>/<resource>/`), modules in `src/modules/<group>/<module>/{domain,application,infrastructure}` with a `src/modules/shared/` kernel, and clients and configuration in `src/config/`. Maintaining one feature there meant touching several distant folders, which is why the user wants each endpoint inside its module, as the repository already sits in the module's infrastructure.
- **The user's proposal:** `modules/` (contexts with their layers, controllers in `infrastructure/http/`), a folder holding only the Express app (setup and middlewares), and the database, pool and environment in a boundary of their own.
- **Worries raised in the debate:**
  - a second entrypoint (for example a small WebSocket server) must find the environment and database code as natural as the HTTP server does, so neither can live inside the HTTP app;
  - `domain/` and `infrastructure/` make sense only inside modules, not in a top-level `shared/`;
  - a `shared/` folder should say by its level who may import it.
- **Project facts:**
  - the signup controller imports `badRequest` and `parseRequest` from `shared/infrastructure/http/`, so moving them into the app would make a module depend on the entrypoint;
  - repositories and the identity module import the `Database` port; `env.ts` and `pool.ts` are used only by `server.ts` and tests;
  - `http-error.ts` imports the domain's `FieldIssue` type;
  - `server.ts` builds `randomUuidIdGenerator` and `composeApp` receives it as `IdGenerator`;
  - `test-support/app.ts` only added the id generator to `composeApp`;
  - the seed CLI of `fp-02a` was removed in `fp-02c`, so the REST API is the only entrypoint.

## Decision

1. **`src/` has three kinds of top-level folder:**
   - `modules/`: each bounded context as a module with `domain/`, `application/` and `infrastructure/`. Controllers, routers and request schemas stay inside the module, in `infrastructure/http/`. `modules/shared/` holds the shared kernel (`domain/`: ids, `ProfessionalId`, errors, `validateFields`, cross-module ports; `infrastructure/`: `parseRequest`, the system id generator).
   - One folder per entrypoint: `http-server/` holds `server.ts`, `compose-app.ts`, `create-app.ts`, `middlewares/` and `health/`. A future WebSocket server is its sibling; there is no `apps/` container.
   - `shared/`: imported from anywhere in `src`, grouped by topic: `config/` (environment), `database/` (`Database` port, pg adapter, pool), `http/` (`HttpError` and its factories), `utils/`.
2. **A `shared/` folder is imported only by its siblings and their descendants,** never from above or outside: `modules/shared/` only inside `modules/`, `src/shared/` from anywhere in `src`.
3. **Dependencies point one way:** an entrypoint imports `modules/` and `src/shared/`, `modules/` imports `src/shared/`, and `src/shared/` imports neither. Nothing in `modules/` or `src/shared/` imports an entrypoint, tests included. ESLint enforces it.
4. **`HttpError` has its own detail type,** `HttpErrorDetail { field; message }`, the response body's contract. `src/shared/` cannot import the domain's `FieldIssue`; structural typing keeps `badRequest(error.message, error.issues)` compiling.
5. **Wiring:**
   - `modules/compose-modules.ts` exports `composeModules({ database })`, which builds the shared ports (`randomUuidIdGenerator`) and every module once per process;
   - `http-server/compose-app.ts` exports `composeApp({ database, modules })`, which only adapts the built modules to HTTP;
   - `server.ts` runs env → pool → `Database` → `composeModules` → `composeApp` → listen.
6. **`test-support/app.ts` is the only bridge from a module's tests to the app:** `composeTestApp({ database })` runs `composeApp({ database, modules: composeModules({ database }) })`.
7. **How an HTTP test fixes a shared port** (a `Clock`) is left as a pending decision, settled in the spec of the first phase with a `Clock` (`fp-02e`).
8. **Names:**
   - the workspace `apps/api` becomes `apps/backend` (package `@simple-calendar/backend`), since it holds modules and any entrypoint, not only an API;
   - `contexts/` becomes `modules/`;
   - `composition-root.ts` becomes `compose-app.ts`, after its export;
   - the app's middlewares go in `middlewares/`, since `errors/` holds error classes in this codebase.
9. **One import alias per top-level folder:** `#modules/*`, `#http-server/*`, `#shared/*`, `#test-support/*`. `#identity/*` and `#composition/*` are removed.
10. **Docker Compose project name:** the Compose file declares `name: simple-calendar-backend`, so the project no longer depends on the folder's name and cannot clash with a future frontend project.

Where each earlier path went:

| Before (`apps/api/src/`)                                     | After (`apps/backend/src/`)             |
| :----------------------------------------------------------- | :-------------------------------------- |
| `contexts/identity/`                                         | `modules/identity/`                     |
| `shared/domain/`                                             | `modules/shared/domain/`                |
| `shared/infrastructure/http/parse-request.ts`                | `modules/shared/infrastructure/http/`   |
| `shared/infrastructure/system/random-uuid-id-generator.ts`   | `modules/shared/infrastructure/system/` |
| `server.ts`                                                  | `http-server/server.ts`                 |
| `composition/composition-root.ts`                            | `http-server/compose-app.ts`            |
| `shared/infrastructure/http/create-app.ts`                   | `http-server/create-app.ts`             |
| `shared/infrastructure/http/` error middlewares, body parser | `http-server/middlewares/`              |
| `shared/infrastructure/http/health-router.ts`                | `http-server/health/`                   |
| `shared/infrastructure/http/http-error.ts`                   | `shared/http/http-error.ts`             |
| `shared/infrastructure/config/`                              | `shared/config/`                        |
| `shared/infrastructure/database/`                            | `shared/database/`                      |
| `shared/utils/`                                              | `shared/utils/`                         |
| —                                                            | `modules/compose-modules.ts`            |

## Considered Options

### Top-level boundaries

#### A. Status quo

- **Pro:** nothing to move.
- **Con:** the app is spread over `server.ts`, `composition/` and `shared/infrastructure/http/`, mixed with what controllers import, and no rule stops a context from importing it.

**Rejected:** it is what the review set out to fix.

#### B. `modules/`, the app, `config/` and `utils/` as four boundaries

The user's first sketch, close to their earlier backend: the kernel in `modules/shared/`, the environment and the database in `config/`, the utilities in `utils/`.

- **Pro:** the app sits in one folder; familiar layout.
- **Con:** `config/` would hold the `Database` port that repositories import, so it would not be configuration, and it would need its own import rule: a second shared folder under another name.

**Rejected** in favour of E, which keeps the same idea with one `src/shared/`.

#### C. Controllers in the app

The layout of Codely's `typescript-ddd-example` (`src/apps/mooc/backend/controllers/`), Grzybek's monolith (controllers in the API host, `API/.../Modules/Meetings/Meetings/MeetingsController.cs`), Graça's `UserInterface` folder and the user's earlier backend.

- **Pro:** the strongest boundary: modules hold no transport code and expose use cases only.
- **Con:** an endpoint's routes, schemas and error mapping live far from its use cases; the user's experience with this layout is that a feature change touches several distant places.
- **Con:** ADR-014 already placed transport adapters inside each context; NestJS (`src/cats/cats.controller.ts` beside `cats.module.ts`) and Spring Modulith (a module is a package with everything it owns) back that choice.

**Rejected:** the literature splits on this point, and cohesion decides it.

#### D. The app apart, `shared/` keeps its layers, the environment in the app

- **Pro:** the smallest change; the kernel does not move.
- **Con:** `domain/` and `infrastructure/` outside a module make no sense, and the kernel would be visible to the app.
- **Con:** a second entrypoint would have to reach into the HTTP app for the environment code.

**Rejected** after the user's review.

#### E. `modules/` with its kernel, one folder per entrypoint, `src/shared/` by topic

- **Pro:** the app is one folder that nothing below imports; each `shared/` says by its level who may import it.
- **Pro:** the environment and database code are shared by every entrypoint, as Codely (database clients in `Contexts/Shared/infrastructure/persistence/`) and Grzybek (`BuildingBlocks/Infrastructure/SqlConnectionFactory.cs`) share platform code.
- **Con:** `http-error.ts` needs its own detail type; the app can no longer build the shared ports itself, which the wiring below resolves.

**Chosen.**

### Wiring

- **Each module builds its own ports** (`identityModuleBuilder` creates `randomUuidIdGenerator`) and `composeApp({ database })` keeps building the modules: one step less, but each module holds its own copy of the shared ports and a second entrypoint in the same process would build every module again. **Rejected.**
- **`composeModules` plus `composeApp({ database, modules })`:** modules are built once per process and the app only adapts them, the user's earlier backlog item. **Chosen.** The user accepts it as a step and expects to revisit how modules are built later.

### Test bridge

- **An ESLint exception for `*.test.ts`:** `test-support/app.ts` disappears and each HTTP test calls both functions. The rule would have a hole any test could use, and a wiring change, such as fixing the `Clock`, would touch every HTTP test. **Rejected.**
- **`test-support/app.ts` as the only bridge:** the rule has no exceptions and a wiring change touches one file. **Chosen.**

### Names

- **App folder:** `http-server/` names the transport and pairs with a `websocket-server/`; `express-app/` names the framework, not the process; `api/`, `api-server/` and `rest-api/` were weighed, `api/` once the workspace no longer repeated it. **`http-server/` chosen.**
- **`src/apps/` container:** groups entrypoints and would allow a `src/apps/shared/` invisible to modules, but today it is a level with one child. **Rejected;** add it if code shared only by entrypoints ever appears.
- **Workspace:** keeping `apps/api` reads `apps/api/src/http-server/`, and `api` no longer describes a workspace that holds modules and entrypoints. **Renamed to `apps/backend`.**
- **`src/shared/` against `src/platform/`:** `platform/` would need its own import rule; `shared/` follows the level rule. **`shared/` chosen.**
- **Aliases:** one per module (`#identity/*`) gives shorter imports, but every new module adds an alias to `package.json` and ESLint. One per top-level folder needs nothing per module, and the path shows the level. **One per top-level folder chosen.**
- **`HttpError` details:** moving `FieldIssue` to `src/shared/` would put a domain type outside the modules. **Own `HttpErrorDetail` chosen.**
- **Compose project name:** `simple-calendar` could clash with a frontend Compose project; `simple-calendar-api` would name one consumer of a stack that runs the database for every backend entrypoint. **`simple-calendar-backend` chosen.**

## Consequences

- The pull request that records this ADR moves every file with `git mv`, rewrites the imports to the new aliases, adds the ESLint rules of decision 3, points `npm start` to `dist/http-server/server.js` and updates `tech-stack.md`, the README, the roadmap and the pending specs (`fp-02d` to `fp-02f`). Completed specs and earlier ADR bodies keep the paths they were written with; `tech-stack.md` §7 notes it.
- Compose names its project after the folder by default, so the rename leaves the old `api` project behind: once, `docker compose -p api down`, then `up` and `migrate:up` on the development database. The `name:` field prevents it from happening again.
- `fp-02e` settles how an HTTP test fixes the `Clock`, and passes the JWT configuration from `server.ts` to `composeModules`.
- `fp-02f`: `composeApp` builds `requireAuth` from the identity module and hands it to other modules' HTTP adapters.
- A second entrypoint gets its own folder beside `http-server/`. If two entrypoints ever share a process, that process's entry calls `composeModules` once and hands the modules to both.

## Sources

- CodelyTV, [`typescript-ddd-example`](https://github.com/CodelyTV/typescript-ddd-example): `src/apps/mooc/backend/` holds `controllers/`, `routes/`, `dependency-injection/` (with its `application*.yaml` configuration) and `server.ts`; `src/Contexts/` holds the contexts and `src/Contexts/Shared/`, whose `infrastructure/persistence/` has the database clients.
- Kamil Grzybek, [`modular-monolith-with-ddd`](https://github.com/kgrzybek/modular-monolith-with-ddd): a "very thin" API host whose controllers live in `src/API/CompanyName.MyMeetings.API/Modules/<Module>/`; `Startup` reads the configuration and calls each module's `Initialize(connectionString, …)`; `src/BuildingBlocks/Infrastructure/` holds `SqlConnectionFactory.cs` and the event bus.
- Herberto Graça, ["Reflecting architecture and domain in code"](https://herbertograca.com/2019/06/05/reflecting-architecture-and-domain-in-code/) (2019): top-level `UserInterface`, `Infrastructure` and `Core`, with Components, the Shared Kernel and Ports inside `Core`; and ["Explicit Architecture"](https://herbertograca.com/2017/11/16/explicit-architecture-01-ddd-hexagonal-onion-clean-cqrs-how-i-put-it-all-together/) (2017): the shared kernel holds code shared among components and should be "as minimal as possible"; dependencies point towards the centre.
- [NestJS — Modules](https://docs.nestjs.com/modules): a feature module declares its own controllers and providers (`src/cats/cats.controller.ts`, `src/cats/cats.module.ts`); the app boots from `src/main.ts` with a root `AppModule`.
- [Spring Modulith — Fundamentals](https://docs.spring.io/spring-modulith/reference/fundamentals.html): each direct sub-package of the main application package is a module; code in a module's internal packages "must not be referred to from other modules"; open modules "usually hint at sub-optimal modularization".
