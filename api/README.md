# Enterprise Node.js, Express & TypeScript Backend Boilerplate

A production-ready, modular, strictly typed backend foundation built with **Node.js**, **Express.js**, **TypeScript**, **Prisma ORM**, **PostgreSQL**, **Redis**, and **BullMQ**.

## Key Features

- **Clean Layered Architecture**: Feature modules (`routes -> middlewares -> controllers -> services -> repositories -> infrastructure`) wired via an explicit Composition Root (`src/container.ts`).
- **Authentication & Security**:
  - Argon2id password hashing (`IPasswordHasher`).
  - Short-lived JWT Access Tokens + Rotating Refresh Tokens with **reuse detection** and token-family revocation.
  - RBAC (`requireRoles`) and fine-grained Permission-based authorization (`requirePermissions`).
  - OWASP hardening (`helmet`, strict CORS, body size limits, log redaction, rate limiting, allow-listed sorting).
- **Enterprise Data & Resilience**:
  - Prisma ORM + `pg.Pool` connection pooling + `PrismaUnitOfWork` atomic transactions + `AuditLog` trail.
  - Optimistic concurrency control (`version` check returning `409 Conflict` on stale writes).
  - `Idempotency-Key` middleware preventing duplicate mutations on retries.
  - Both offset and cursor-based pagination, filtering, search, and safe sorting.
  - Exponential backoff with full jitter (`withRetry`).
  - Redis caching (`ICacheService`) and BullMQ background jobs (`IJobQueue`) with in-memory adapters for zero-dependency testing.
- **Observability & Operations**:
  - Structured Pino JSON logs enriched automatically via `AsyncLocalStorage` (`requestId`, `userId`).
  - `/health/live`, `/health/ready`, `/health/metrics` (Prometheus), and `/api-docs` (OpenAPI 3.0 / Swagger UI).
  - Graceful shutdown draining HTTP connections, BullMQ workers, Redis, and PostgreSQL pools.

## Project Structure

```text
src/
├── config/           # Zod env validation, Pino logger, OpenAPI spec
├── core/             # Base classes, decorators, errors, HTTP helpers, retry, security
├── infrastructure/   # Prisma + pg.Pool, UnitOfWork, Redis/Memory cache, BullMQ/Memory queue, Prometheus metrics
├── middlewares/      # Context, logging, auth, RBAC, validation, rate limit, idempotency, error handler
├── modules/          # Domain modules: auth, products (sample CRUD), health
├── jobs/             # Background job handlers
├── container.ts      # Dependency Injection Composition Root
├── app.ts            # Express app factory
└── server.ts         # Process bootstrap & graceful shutdown
```

## Quick Start

### 1. Environment Setup

```bash
cp .env.example .env
```

Update `DATABASE_URL` and secrets in `.env` as needed.

### 2. Start PostgreSQL & Redis (Optional via Docker)

```bash
docker compose up -d postgres redis
```

### 3. Install, Migrate & Seed

```bash
npm install
npm run prisma:generate
npm run prisma:migrate:deploy
npm run prisma:seed
```

Default seeded admin account (development only — change immediately in production):
- **Email**: `admin@enterprise.local`
- **Password**: `Admin@123456`

### 4. Run in Development

```bash
npm run dev
```

- API Base URL: `http://localhost:4000/api/v1`
- Swagger Docs: `http://localhost:4000/api-docs`
- Health Check: `http://localhost:4000/health/ready`
- Metrics: `http://localhost:4000/health/metrics`

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start dev server with hot reload (`tsx watch`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled production build |
| `npm run typecheck` | Run strict `tsc --noEmit` check |
| `npm run lint` | Run ESLint across `src` and `tests` |
| `npm run format:check` | Verify Prettier formatting |
| `npm test` | Run unit, integration, and E2E tests (Vitest + Supertest) |
| `npm run test:coverage` | Run tests with V8 coverage report |

## Architecture & Scalability Documentation

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Mermaid architecture diagrams, design pattern justifications, and strategies for scaling to high traffic and millions of database records.

## Deployment Guidelines

1. Build and run the full stack with Docker Compose:
   ```bash
   docker compose up --build -d
   ```
2. In production (Kubernetes / ECS / Cloud Run):
   - Set `NODE_ENV=production` and supply strong random 64+ character `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` via a secrets manager.
   - Configure `REDIS_ENABLED=true` and `QUEUE_ENABLED=true` for shared rate limits, distributed idempotency locks, caching, and BullMQ workers.
   - Wire Kubernetes `livenessProbe` to `/health/live` and `readinessProbe` to `/health/ready`.
   - Scrape `/health/metrics` with Prometheus and ship JSON stdout logs to your log aggregator.
