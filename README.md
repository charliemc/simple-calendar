# simple-calendar

A lightweight appointment scheduling app for a single professional: clients book available time slots without creating an account.

**Status:** early development. The API foundation and professional provisioning are in place; login and scheduling features come next. See the [roadmap](docs/constitution/roadmap.md).

## Requirements

- Node.js 26+
- Docker with Docker Compose

## Getting started

Run from the repository root:

```bash
npm install
cp apps/api/.env.example apps/api/.env
docker compose -f apps/api/docker-compose.yml up -d --wait
npm run migrate:up -w @simple-calendar/api
npm run build
npm start -w @simple-calendar/api
```

The API listens on port 3000 by default:

```bash
curl http://localhost:3000/health
```

Create the professional, or reset its password, from the command line (after `npm run build`). The password is read from `SEED_PROFESSIONAL_PASSWORD` or prompted in the terminal:

```bash
npm run seed:professional -w @simple-calendar/api -- --email <email>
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
