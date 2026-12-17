# ADR-015: Express API conventions — one controller per endpoint, explicit error mapping, typed validation

- **Status:** Accepted (2026-12-12). Amended (2026-12-14) by ADR-017: decision 4 (schemas check shape and primitive types only) and decision 3 (one `ValidationError`, thrown by `parseRequest` and the domain, replaces `RequestValidationError`); and decision 6: the generic 500 is tested through a test-only router in `create-app.test.ts`, since `/health` answers its own failures with a 503 and `shared/` cannot mount a context's endpoint. Amended (2026-12-15): Consequences follow the split of the signup into `fp-02b`–`fp-02d`, which moves login and `/me` to `fp-02e` and `fp-02f`. Amended (2026-12-16, `fp-02c`): decisions 2, 3 and 5 adopt the error handling of the user's earlier backend (see [Amendment 2026-12-16](#amendment-2026-12-16-error-handling-from-the-earlier-backend)). Amended (2026-12-17, review of #22): decision 3 gives each error middleware one job, creates every `HttpError` through a factory and writes fixed messages where they are used.
- **Rules:** [`tech-stack.md` §4, HTTP Adapters](../constitution/tech-stack.md#http-adapters-express) and [§6, Testing Strategy](../constitution/tech-stack.md#6-testing-strategy-tdd)

## Context

`fp-02b` brings the first real endpoint (`POST /auth/signup`), so it sets the template every later endpoint copies. ADR-014 settled the wiring: transport adapters live in `contexts/<context>/infrastructure/http/` and are built from the use cases they need (`authRouterBuilder({ registerProfessional })`). How an endpoint is written inside that folder was still open: its file shape, how domain errors become HTTP responses, where Zod schemas live and how they are applied, the response bodies, and how the HTTP layer is tested.

Inputs to the debate:

- **Past experience** (an earlier Express and TypeScript backend by the user):
  - one controller per file, built by a `…ControllerBuilder(deps)` closure;
  - each controller calls its use case, shapes the response and maps the domain errors it knows to HTTP errors, delegating the rest to the next handler;
  - Joi schemas applied by a validation middleware mounted before the controller, so the controller assumes a valid request;
  - a chain of error middlewares: unknown errors become a generic 500, and the body is a fixed `{ status, statusCode, message, error }` object whose `error` (the original error) is removed in production;
  - controllers lived in the API app, outside the modules. The user prefers this project's thin host with HTTP inside each context (ADR-014).
- **The user's positions:**
  - mapping errors in the controller keeps highly related logic together; mapping tables in separate files scatter it;
  - schemas live next to the controller that uses them, as `professional-row.ts` lives next to its repository;
  - a single resource is returned as a plain object, a collection inside `{ data: [] }` (plus `meta` when paginated), and never a bare array;
  - testing routers with fake use cases adds nothing over testing through the real module.
- **Project facts:**
  - `shared/infrastructure/http/` holds `createApp`, `errorHandler` (malformed JSON → `400 { error: "Invalid JSON payload" }`, body-parser 4xx → their status text, anything else logged and answered with a generic 500), `http-error.ts` (an `HttpError` interface and predicates for body-parser errors) and `createHealthRouter(database)`.
  - Domain error messages never contain submitted values (`InvalidEmailError`: "Email must be a valid address of at most 254 characters").
  - Domain limits are constants inside their value objects (`MAX_EMAIL_LENGTH` in `email.ts`, `MAX_NAME_LENGTH` in `professional-name.ts`). Names are measured with `countCodePoints`; `String#length` is forbidden (§4).
  - ESLint forbids `shared/` from importing `contexts/` (AC-7 of `fp-02b`).
  - `JSON.stringify({ error: new Error('x') })` gives `{"error":{}}`: `message` and `stack` are not enumerable, so the earlier model's `error` field reached clients empty unless serialized by hand.
  - Express 5 forwards errors thrown in `async` handlers to the error handler, makes `req.query` a read-only getter, and leaves `req.body` `undefined` when nothing was parsed.

## Decision

1. **One folder per endpoint, one controller per folder, from the first endpoint.** A context's `http/` folder holds one router per resource, which only mounts routes, and one folder per endpoint:

   ```text
   contexts/identity/infrastructure/http/
   ├── auth-router.ts                   # authRouterBuilder({ registerProfessional }): mounts routes only
   └── signup/
       ├── signup-controller.ts         # signupControllerBuilder({ registerProfessional })
       └── signup-request-schema.ts     # signupRequestSchema + SignupRequest
   ```

   ```ts
   // auth-router.ts
   export function authRouterBuilder({ registerProfessional }: AuthRouterDeps): Router {
     const router = Router();
     router.post('/auth/signup', signupControllerBuilder({ registerProfessional }));
     return router;
   }
   ```

   Routers, controllers and guards close over their dependencies, so they are builders: `…RouterBuilder`, `…ControllerBuilder`, `requireAuthBuilder`. `createHealthRouter(database)` becomes `healthRouterBuilder({ database })`.

2. **Each controller maps every error it knows, explicitly, even when the mapping repeats** (amended 2026-12-16). The controller wraps its body in `try/catch`. It translates `ValidationError` (from `parseRequest` or the domain, ADR-017) and every business error its use case can throw into an `HttpError` built by a status factory, and passes it on with `next`; any other error goes on unchanged with `next(error)`:

   ```ts
   // signup/signup-controller.ts
   export function signupControllerBuilder({
     registerProfessional,
   }: SignupControllerDeps): RequestHandler {
     return async function signupController(request, response, next) {
       try {
         const input = parseRequest(signupRequestSchema, request.body);
         const { id } = await registerProfessional(input);
         response.status(StatusCodes.CREATED).json({ id });
       } catch (error) {
         if (error instanceof ValidationError) {
           next(badRequest(error.message, error.issues));
         } else if (error instanceof EmailAlreadyRegisteredError) {
           next(conflict(error.message));
         } else {
           next(error);
         }
       }
     };
   }
   ```

   There are no shared mapping helpers or tables: when signup and login both map `ValidationError`, both say so. (First written: controllers mapped business errors only, with `throw new HttpError(status, message)`, and never called `next`.)

3. **`HttpError` is a plain interface built by status factories, and a chain of single-purpose error middlewares delivers it** (amended 2026-12-16 and 2026-12-17). `HttpError` (`shared/infrastructure/http/http-error.ts`) is `{ status: number; message: string; details?: FieldIssue[] }`. One factory per status builds it (`badRequest(message, details?)`, `notFound(message)`, `conflict(message)`, `unauthorized(message)`, …), each added when a phase first needs it. Every `HttpError` is created through a factory. `message` is the translated error's own `message`; a fixed message is written where it is used, and `internalServerError()` holds its own. Errors are translated into an `HttpError` where they are known and reach the end of the chain as `next(<factory>(...))`:
   - controllers translate the domain errors they know (decision 2);
   - `bodyParserErrorHandler`, mounted right after `express.json()` so it sees only the parser's errors, translates a malformed JSON body as `badRequest('Invalid JSON payload')`, since `JSON.parse` messages quote the body, and another client error (`BodyParserError`) as `httpError(status, message)` with the library's status and message. `httpError` is only for a status decided outside our code;
   - the route fallback `notFoundHandler` passes on `notFound('Route not found')`, so a missing route reads apart from a missing resource (`notFound(error.message)` from a controller);
   - `errorLogger` only logs the stack of an error that is not an `HttpError`;
   - `serverErrorHandler` only turns an error that is not an `HttpError` into `internalServerError()`;
   - `errorHandler` only sends the `HttpError` with its status and the body `{ "error": <HttpError> }`.

   (First written: `HttpError` as `class HttpError extends Error`, and `errorHandler` mapping `ValidationError` itself.)

4. **Validation is typed and happens on the controller's first line.** `parseRequest(schema, request.body)` returns the parsed, typed data or throws `ValidationError` (ADR-017), so the use case is never reached with an invalid request and the compiler sees the parsed type. There is no validation middleware. Each schema lives in its own file inside the endpoint folder. _Amended by ADR-017:_ a schema checks only the request's structure and primitive types; lengths, formats and transformations belong to the domain. (First written: "takes its limits from the value objects (exported constants, never repeated literals) and measures text as the domain does (`.refine` with `countCodePoints`)".)

5. **Response bodies are always JSON objects.**
   - A single resource is the plain object.
   - A collection is `{ "data": [...] }`, extended to `{ "data": [...], "meta": { … } }` when a phase adds pagination. A bare array is never returned at the top level.
   - An error is `{ "error": { "status": <code>, "message": "<what happened>", "details"?: [...] } }` (amended 2026-12-16): the `error` wrapper tells an error apart from a success at one key, `status` repeats the status line so the body stands on its own, `message` is the human-readable cause and `details` the per-field validation issues. (First written: `{ "error": "<status text>", "message"?, "details"? }`, whose `error` held the status text.)
   - A stack trace never appears in a response, in any environment. It goes to the log only.

6. **Endpoints are tested only through HTTP with the real module.** Each endpoint has integration tests over the real context module and the test database, covering its success, its mapped errors and its validation format. Behaviour shared by every route (404, malformed JSON, oversized body, generic 500) is tested once through the app in `create-app.test.ts`; the generic 500 through a dedicated test-only router that throws (amended 2026-12-14). The shared HTTP pieces (`errorHandler`, `parseRequest`, `HttpError`) get no unit tests of their own, and routers are never tested with fake use cases.

## Considered Options

### Endpoint shape: one router file with inline handlers

```ts
export function authRouterBuilder({
  registerProfessional,
  authenticateProfessional,
}: AuthRouterDeps): Router {
  const router = Router();
  router.post('/auth/signup', async function signup(request, response) {
    /* parse, call, map */
  });
  router.post('/auth/login', async function login(request, response) {
    /* … */
  });
  return router;
}
```

- **Pro:** one file per resource, fewer files.
- **Con:** `auth-router.ts` would gather signup, login and `me`, each with its schema and error mapping, and three phases in a row would edit the same file.

**Rejected** in favour of one controller per endpoint, the unit that keeps request, use case, response and errors together.

### Endpoint shape: controller classes

- **Con:** against the project's functional style (ADR-010, `…Builder` closures and `function` declarations) and needs `this` binding when a method is mounted.

**Rejected.**

### Endpoint folders only once an endpoint grows

- **Pro:** fewer folders while endpoints have two files.
- **Con:** needs a rule for when an endpoint has "grown", and moving files later churns imports and history.

**Rejected:** folders from the first endpoint keep the rule unconditional.

### Error mapping: a central table in `errorHandler`

- **Pro:** each mapping written once.
- **Con:** the response an endpoint gives for a domain error lives far from the endpoint, and `shared/` would import `contexts/` error classes, which ESLint forbids.

**Rejected.**

### Error mapping: a per-context helper once a mapping repeats

- **Pro:** less repetition when several controllers map the same error.
- **Con:** hides, at the one place a reader looks, which errors an endpoint answers and how. Two endpoints that map an error the same way today may need to diverge, and the helper couples them.

**Rejected:** the repetition is each endpoint's declaration of its own contract, not duplicated logic.

### Validation middleware before the controller (past experience)

```ts
router.post('/auth/signup', validateBody(signupRequestSchema), signupControllerBuilder(deps));
// in the controller:
const input = request.body as SignupRequest;
```

- **Pro:** the controller body holds only the use case call; familiar from the earlier backend.
- **Con:** the guarantee is runtime-only. The controller needs a cast or a hand-written `Request<…, SignupRequest>` generic, and nothing checks that the mounted schema is the one the controller assumes.
- **Con:** Express 5 makes `req.query` read-only, so query validation would have to pass results through untyped `res.locals`.
- **Con:** Zod strips unknown keys only in its returned value, so the middleware must remember to overwrite `req.body`.

**Rejected.** `parseRequest` on the first line keeps the same guarantee (the use case is never reached with invalid input) and makes it a compile-time one.

### Error body: RFC 9457 Problem Details

`application/problem+json` with `type`, `title`, `status`, `detail`, `instance`.

- **Pro:** the standard, required by Zalando's guidelines; extension members allowed.
- **Con:** `type` URIs to define and maintain, a second content type, and the existing `{ error }` bodies to rewrite, for one first-party client (`apps/web`).

**Rejected** for now. It pays off with third-party API consumers, which the MVP does not have.

### Error body: the earlier `{ status, statusCode, message, error }` model

- **Con:** `statusCode` repeats the HTTP status line, and `error` serialized as `{}` unless handled by hand.

**Rejected,** keeping its intent (a fixed shape with minimal information) in decision 5. Partly adopted on 2026-12-16: the body now carries the status code, inside an `error` wrapper, without the status text or the original error.

### Stack traces in non-production responses

- **Pro:** the trace is at hand in the response while developing.
- **Con:** RFC 9457 §5 and OWASP advise against exposing stack dumps through HTTP, and a check on `NODE_ENV !== 'production'` leaks traces whenever a deployment forgets the variable (Express's own default handler has this behaviour).
- **Con:** the `errorLogger` already logs the stack.

**Rejected.**

### Unit tests for the shared HTTP pieces

- **Pro:** isolated, fast checks of `errorHandler` branches and `parseRequest` formatting.
- **Con:** every behaviour they hold can be triggered through the app: validation through an endpoint, malformed JSON and oversized bodies through any route, the generic 500 through an endpoint over an unreachable pool (the technique the `/health` test already uses; amended 2026-12-14: through a test-only router instead, since `/health` catches its own failure). Unit tests of predicates such as `isClientError` pin implementation details.

**Rejected.** Behaviour no endpoint exercises yet (nested validation paths) is tested with the first endpoint that has it.

### Router tests with fake use cases

- **Pro:** controller tests without a database.
- **Con:** ADR-011 doubles only ports, never application code, and the real module over the test database already exercises the controller with everything behind it.

**Rejected.**

## Amendment 2026-12-16: error handling from the earlier backend

Implementing `fp-02c` showed that the agreed error handling was not the one the user had in mind. The user decided to follow the model of their earlier backend, which they find simple and pragmatic, at the level of detail this project already has and without its extra pieces:

- **Adopted:** `HttpError` as a plain interface built by status factories; controllers that `try/catch` and pass `next(badRequest(error.message))` for each error they know and `next(error)` for the rest; one body shape for every error, carrying its status code.
- **Changed from the earlier backend:** the body is wrapped in `{ "error": … }` and drops the status text, the factories are camelCase, the original error never reaches a response (in any environment), and `details` carries the per-field issues of ADR-017.
- **Adopted in review:** translating library errors in their own middleware, like the earlier backend's `joiErrorHandler`: `bodyParserErrorHandler` translates the body-parser's errors, so `errorHandler` only sends an `HttpError` or the generic `500`.
- **Adopted in review (2026-12-17):** the rest of the chain, with one job per middleware: `errorLogger` logs unexpected errors, `serverErrorHandler` turns them into `internalServerError()`, and `errorHandler` only sends. Every `HttpError` is created through a factory, `internalServerError()` holds its own message like the earlier backend's `InternalServerError`, and other fixed messages are written where they are used. HTTP tests check a `message` by shape, plus that a malformed JSON body and a `500`'s original error are never echoed.
- **Not adopted:** `errorStatusHandler`, since `errorHandler` sets the status as it sends; and carrying the original error inside the `HttpError`, since it never reaches a response here. Its Joi validation middleware does not apply: `parseRequest` runs in the controller (decision 4).
- **Dropped:** `statusText()` and the `ReasonPhrases` expectations in tests (`fp-02b`), since no body carries a status text any more.

## Consequences

- `fp-02b` renames `createHealthRouter` to `healthRouterBuilder({ database })` and the body-parser interface to `BodyParserError`, extends the error body with `message` (malformed JSON becomes `400 { "error": "Bad Request", "message": "Invalid JSON payload" }`), and replaces `error-handler.spec.ts` and `http-error.spec.ts` with cases in `create-app.test.ts` (oversized body, generic 500).
- `fp-02c` writes `http/signup/signup-controller.ts` and `http/signup/signup-request-schema.ts`, and `auth-router.ts` only mounts. Its schema checks shape only (ADR-017), so the value objects' limits stay unexported, and validation errors answer `{ "error": { "status": 400, "message": "Validation failed", "details": [...] } }`. It also adds `HttpError` with `badRequest` and `notFound`, and moves every existing error response to the new body.
- `fp-02d` adds `conflict`: the signup controller maps `EmailAlreadyRegisteredError` to `409`.
- `fp-02e` adds `unauthorized` and `http/login/`, whose `401` becomes `{ "error": { "status": 401, "message": "Invalid credentials" } }`. `fp-02f` adds `http/me/`; `requireAuthBuilder` stays a guard file in `http/`.
- `scheduling` endpoints (`fp-03`+) follow the same layout; the first collection endpoint returns `{ data }`, and the first paginated one defines `meta`.
- The password's maximum length is the domain constant `MAX_PASSWORD_LENGTH` (ADR-017).

## Sources

- [Express — Error handling](https://expressjs.com/en/guide/error-handling.html): "Route handlers and middleware that return a Promise call `next(value)` automatically when they reject or throw an error"; the default handler writes the stack trace to the client, which "is not included in the production environment".
- [Express — Migrating to Express 5](https://expressjs.com/en/guide/migrating-5.html): "The `req.query` property is no longer a writable property and is instead a getter"; "The `req.body` property returns `undefined` when the body has not been parsed."
- [RFC 9457 — Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html): members `type`, `title`, `status`, `detail`, `instance`; §5: avoid "making implementation details such as a stack dump available through the HTTP interface".
- [OWASP — Error Handling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html): return "a generic response", with error details "logged server side for investigation, and not returned to the user".
- [Zalando RESTful API Guidelines](https://opensource.zalando.com/restful-api-guidelines/): [#110](https://opensource.zalando.com/restful-api-guidelines/#110) "MUST always return JSON objects as top-level data structures"; [#176](https://opensource.zalando.com/restful-api-guidelines/#176) "MUST support problem JSON".
- [Microsoft Azure REST API Guidelines — Collections](https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md#collections): "structure the response to a list operation as an object with a top-level array field".
- Yoni Goldberg, [Node.js Testing Best Practices](https://github.com/goldbergyoni/nodejs-testing-best-practices): "Always START with integration/component tests", "with all layers included—database and all"; the approach "requires close to zero mocking".
- Yoni Goldberg, [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices): 1.2 keep web objects out of the domain layer; 2.4 handle errors centrally, through one object every entry point uses.
