# Enterprise Node.js, Express, TypeScript & TypeORM Backend Boilerplate

A production-ready, modular, strictly typed backend foundation built with **Node.js**, **Express.js**, **TypeScript**, **TypeORM**, **PostgreSQL**, **Redis**, and **BullMQ**.

## Key Features

- **Class-Based TypeORM Entities & Relationships**:
  - `UserEntity` ↔ `RoleEntity` ↔ `PermissionEntity` (Many-to-Many RBAC + permissions), `UserEntity` → `RefreshTokenEntity[]`, `UserEntity` → `AuditLogEntity[]`.
  - `CategoryEntity` (self-referencing parent/child tree) → `ProductEntity[]` → `ProductVariantEntity[]`.
  - Shared abstract base classes (`BaseOrmEntity`, `SoftDeletableOrmEntity`, `VersionedOrmEntity`).
- **Clean Layered Architecture**: Feature modules (`routes -> middlewares -> controllers -> services -> repositories -> entities/mappers/dto`) wired via an explicit Composition Root (`src/container.ts`).
- **Authentication & Security**:
  - Argon2id password hashing (`IPasswordHasher`).
  - Short-lived JWT Access Tokens + Rotating Refresh Tokens with **reuse detection** and token-family revocation.
  - RBAC (`requireRoles`) and fine-grained Permission-based authorization (`requirePermissions`).
  - OWASP hardening (`helmet`, strict CORS, body size limits, log redaction, rate limiting, allow-listed sorting).
- **Enterprise Data & Resilience**:
  - TypeORM `DataSource` with `pg` connection pooling + `TypeOrmUnitOfWork` atomic `EntityManager` transactions + `AuditLogEntity` trail.
  - Optimistic concurrency control (`@VersionColumn` + version check returning `409 Conflict` on stale writes).
  - `Idempotency-Key` middleware preventing duplicate mutations on retries.
  - Both offset and cursor-based pagination, filtering, search, and safe sorting.
  - Exponential backoff with full jitter (`withRetry`).
  - Redis caching (`ICacheService`) and BullMQ background jobs (`IJobQueue`) with in-memory adapters for zero-dependency testing.
- **Observability & Operations**:
  - Structured Pino JSON logs enriched automatically via `AsyncLocalStorage` (`requestId`, `userId`).
  - `/health/live`, `/health/ready`, `/health/metrics` (Prometheus), and `/api-docs` (OpenAPI 3.0 / Swagger UI).
  - Graceful shutdown draining HTTP connections, BullMQ workers, Redis, and TypeORM pools.

## Project Structure

```text
src/
├── config/           # Zod env validation, Pino logger, OpenAPI spec
├── core/             # Base ORM entities, repositories, decorators, errors, HTTP helpers, retry, security
├── infrastructure/   # TypeORM DataSource, migrations, seeds, UnitOfWork, Redis/Memory cache, BullMQ/Memory queue, Prometheus metrics
├── middlewares/      # Context, logging, auth, RBAC, validation, rate limit, idempotency, error handler
├── modules/          # Domain modules: auth, products (categories & variants), audit, health
├── utils/            # Reusable string, object, and date utilities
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
npm run migration:run
npm run db:seed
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
| `npm run migration:run` | Run pending TypeORM PostgreSQL migrations |
| `npm run migration:revert` | Revert last TypeORM migration |
| `npm run db:seed` | Seed roles, permissions, admin user, categories, and products |

## Architecture & Scalability Documentation

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Mermaid architecture diagrams, design pattern justifications, and strategies for scaling to high traffic and millions of database records.
