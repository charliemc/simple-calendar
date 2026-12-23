# simple-calendar

A lightweight appointment scheduling app for a single professional: clients book available time slots without creating an account.

**Status:** early development. The API foundation, professional signup and login are in place; protected routes and scheduling features come next. See the [roadmap](docs/constitution/roadmap.md).

## Requirements

- Node.js 26+
- Docker with Docker Compose

## Getting started

Run from the repository root:

```bash
npm install
cp apps/backend/.env.example apps/backend/.env
docker compose -f apps/backend/docker-compose.yml up -d --wait
npm run migrate:up -w @simple-calendar/backend
npm run build
npm start -w @simple-calendar/backend
```

If the database container was created before the workspace moved from `apps/api` to `apps/backend`, remove that Compose project once with `docker compose -p api down` before starting the new one.

The API listens on port 3000 by default:

```bash
curl http://localhost:3000/health
```

Sign up a professional (passwords need 15 to 128 printable ASCII characters); the response is `201` with the new id:

```bash
curl -X POST http://localhost:3000/auth/signup \
  -H 'Content-Type: application/json' \
  -d '{ "name": "Ada Lovelace", "email": "ada@example.com", "password": "correct horse battery" }'
```

Log in with the same email and password; the response is `200` with a signed JWT and its expiry date:

```bash
curl -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{ "email": "ada@example.com", "password": "correct horse battery" }'
```

## Scripts

| Command                    | Description                                        |
| :------------------------- | :------------------------------------------------- |
| `npm test`                 | All tests (needs the PostgreSQL container)         |
| `npm run test:unit`        | Unit tests only                                    |
| `npm run test:integration` | Integration tests (needs the PostgreSQL container) |
| `npm run lint`             | ESLint                                             |
| `npm run format`           | Format with Prettier                               |
| `npm run typecheck`        | TypeScript checks                                  |
| `npm run build`            | Compile the API                                    |

The pre-commit hook auto-fixes lint (import order included) and formatting on staged files.

Tests live next to the code they cover: `*.spec.ts` are unit tests and `*.test.ts` are integration tests.

## Documentation

- [Mission](docs/constitution/mission.md): product scope and business rules
- [Tech stack](docs/constitution/tech-stack.md): architecture, conventions, and Git workflow
- [Roadmap](docs/constitution/roadmap.md): delivery phases
- [Feature specs](docs/features/): one spec per phase
