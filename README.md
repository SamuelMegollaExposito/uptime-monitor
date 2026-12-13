# Uptime Monitor

> Self-hosted status page and uptime monitor for APIs and websites.
> Periodic checks, latency analytics (p95) and instant alerts via Discord/Slack webhooks.

![status](https://img.shields.io/badge/status-in%20development-orange)
![license](https://img.shields.io/badge/license-MIT-blue)

## Features (planned)

- 🔐 **JWT authentication** with access and refresh tokens
- ⏱️ **Asynchronous worker** (BullMQ + Redis) that checks every monitor on its own interval
- 📈 **SQL analytics** in PostgreSQL: uptime %, **p95 latency** with `percentile_cont`, time-bucketed series
- ⚡ **Composite covering indexes** tuned for time-range queries per monitor
- 🚨 **Incident detection** and **webhook alerts** (Discord / Slack)
- 📊 **React dashboard** with charts and a **public status page**
- 🐳 Fully **dockerized**

## Architecture

```mermaid
flowchart LR
    Web[React SPA] -->|REST + JWT| API[Express API]
    API --> PG[(PostgreSQL)]
    API -->|schedule jobs| Redis[(Redis)]
    Worker[BullMQ Worker] -->|consume jobs| Redis
    Worker -->|HTTP checks| Targets[Monitored URLs]
    Worker -->|store results| PG
    Worker -->|alerts| Hooks[Discord / Slack]
```

## Database

```mermaid
erDiagram
  users ||--o{ monitors : owns
  users ||--o{ alert_channels : owns
  monitors ||--o{ checks : records
  monitors ||--o{ incidents : has
  monitors ||--o{ monitor_alert_channels : notifies
  alert_channels ||--o{ monitor_alert_channels : receives
```

- Schema defined in hand-written, versioned SQL migrations (`packages/db/migrations`).
- Custom forward-only migration runner with advisory locking and checksum verification.
- Indexing strategy documented in [ADR 0002](docs/adr/0002-checks-indexing-strategy.md).

## Tech stack

| Layer     | Technology                              |
| --------- | --------------------------------------- |
| Frontend  | React, Vite, TypeScript, Recharts       |
| API       | Node.js 24, Express, TypeScript, Zod    |
| Jobs      | BullMQ, Redis                           |
| Database  | PostgreSQL 17 (raw SQL + migrations)    |
| Tooling   | pnpm workspaces, ESLint, Prettier       |
| Infra     | Docker, Docker Compose, GitHub Actions  |

## Project structure

```
apps/
  api/         REST API (Express)
  worker/      Check scheduler and processor (BullMQ)
  web/         Dashboard and public status page (React)
packages/
  db/          PostgreSQL pool, SQL migrations and migration runner
  shared/      Shared types and validation schemas
docs/
  adr/         Architecture Decision Records
```

## Getting started

### Prerequisites

- Node.js 24 (`nvm use`)
- pnpm via Corepack (`corepack enable pnpm`)
- Docker Engine with Compose v2

### Setup

```bash
git clone https://github.com/<your-user>/uptime-monitor.git
cd uptime-monitor
cp .env.example .env
pnpm install
pnpm infra:up      # starts PostgreSQL and Redis
pnpm db:migrate    # applies the database schema
```

### Database commands

| Command                 | Description                          |
| ----------------------- | ------------------------------------ |
| `pnpm db:migrate`       | Apply all pending migrations         |
| `pnpm db:status`        | List applied and pending migrations  |
| `pnpm db:new <name>`    | Create a new empty migration file    |

## Architecture decisions

- [ADR 0001: Raw SQL with a custom forward-only migration runner](docs/adr/0001-raw-sql-forward-only-migrations.md)
- [ADR 0002: Indexing strategy for the `checks` table](docs/adr/0002-checks-indexing-strategy.md)

## Roadmap

- [x] Repository bootstrap and tooling
- [x] Database schema, migrations and composite indexes
- [ ] API skeleton (config, logging, error handling, OpenAPI docs)
- [ ] JWT authentication
- [ ] Monitors CRUD
- [ ] Check worker (BullMQ)
- [ ] Incidents and webhook alerts
- [ ] Analytics endpoints (uptime %, p95)
- [ ] React dashboard and public status page
- [ ] Full Docker stack
- [ ] Tests and CI
- [ ] v1.0.0

## Commit convention

This repository follows [Conventional Commits](https://www.conventionalcommits.org/):
`feat`, `fix`, `docs`, `refactor`, `test`, `build`, `ci`, `chore`.

## License

[MIT](LICENSE)
