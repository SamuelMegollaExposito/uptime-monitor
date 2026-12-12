# Uptime Monitor

> Self-hosted status page and uptime monitor for APIs and websites.
> Periodic checks, latency analytics (p95) and instant alerts via Discord/Slack webhooks.

![status](https://img.shields.io/badge/status-in%20development-orange)
![license](https://img.shields.io/badge/license-MIT-blue)

## Features (planned)

- 🔐 **JWT authentication** with access and refresh tokens
- ⏱️ **Asynchronous worker** (BullMQ + Redis) that checks every monitor on its own interval
- 📈 **SQL analytics** in PostgreSQL: uptime %, **p95 latency** with `percentile_cont`, time-bucketed series
- ⚡ **Composite indexes** tuned for time-range queries per monitor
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

## Tech stack

| Layer    | Technology                             |
| -------- | -------------------------------------- |
| Frontend | React, Vite, TypeScript, Recharts      |
| API      | Node.js 24, Express, TypeScript, Zod   |
| Jobs     | BullMQ, Redis                          |
| Database | PostgreSQL 17 (raw SQL + migrations)   |
| Tooling  | pnpm workspaces, ESLint, Prettier      |
| Infra    | Docker, Docker Compose, GitHub Actions |

## Project structure

```
apps/
  api/       REST API (Express)
  worker/    Check scheduler and processor (BullMQ)
  web/       Dashboard and public status page (React)
packages/
  shared/    Shared types and validation schemas
db/
  migrations/  Versioned SQL migrations
```

## Getting started

### Prerequisites

- Node.js 24 (`nvm use`)
- pnpm via Corepack (`corepack enable`)
- Docker with Compose v2

### Setup

```bash
git clone https://github.com/<your-user>/uptime-monitor.git
cd uptime-monitor
cp .env.example .env
pnpm install
pnpm infra:up      # starts PostgreSQL and Redis
```

## Roadmap

- [x] Repository bootstrap and tooling
- [ ] Database schema, migrations and composite indexes
- [ ] API skeleton (config, logging, error handling)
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
