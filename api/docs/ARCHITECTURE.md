# Architecture & Scalability Guide

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Client["Client / API Gateway"] --> Express["Express App (Helmet, CORS, Compression)"]
    Express --> Context["Request Context & Pino Logger"]
    Context --> RateLimit["Rate Limiter (Redis / Memory)"]
    RateLimit --> Router["Versioned Routers (/api/v1/*)"]
    Router --> Auth["JWT Auth & RBAC Permissions"]
    Auth --> Idempotency["Idempotency Middleware"]
    Idempotency --> Validation["Zod Validation"]
    Validation --> Controller["Thin Controllers"]
    Controller --> Service["Domain Services & Unit of Work"]
    Service --> Repo["Prisma Repositories"]
    Service --> Cache["ICacheService (Redis / Memory)"]
    Service --> Queue["IJobQueue (BullMQ / Memory)"]
    Repo --> Postgres[("PostgreSQL (pg.Pool)")]
    Cache --> Redis[("Redis")]
    Queue --> Redis
```

## 2. Request Lifecycle & Middleware Pipeline

```mermaid
sequenceDiagram
    participant C as Client
    participant MW as Security & Tracing MW
    participant A as Auth & RBAC MW
    participant V as Idempotency & Zod MW
    participant Ctrl as Controller
    participant Svc as Service + UoW
    participant DB as PostgreSQL
    participant R as Redis / BullMQ

    C->>MW: HTTP Request (Authorization, Idempotency-Key, X-Request-Id)
    MW->>A: Attach AsyncLocalStorage requestId + start timer
    A->>V: Verify JWT + check Role/Permission claims
    V->>Ctrl: Check Idempotency cache + validate/sanitize input
    Ctrl->>Svc: Call domain method
    Svc->>DB: Execute atomic transaction (Entity + AuditLog)
    Svc->>R: Update cache + enqueue async job (with retry)
    Svc-->>Ctrl: Domain result
    Ctrl-->>C: Standardized ApiResponse JSON
```

## 3. Clean Architecture & Design Decisions

| Principle / Pattern | Concrete Implementation | Why It Matters Here |
| --- | --- | --- |
| **Clean Architecture & SoC** | `routes -> middlewares -> controllers -> services -> repositories -> infrastructure` | Business rules stay independent of Express HTTP objects and database drivers. |
| **Dependency Injection** | Explicit Composition Root in `src/container.ts` | Eliminates hidden global state and lets tests swap PostgreSQL/Redis with in-memory implementations cleanly. |
| **Repository & Base Abstractions** | `IRepository`, `BaseRepository`, `BaseController`, `BaseService` | Eliminates duplicated CRUD boilerplate and standardizes error/response behavior across modules. |
| **Unit of Work** | `IUnitOfWork` / `PrismaUnitOfWork` | Guarantees atomic multi-table mutations (e.g., `Product` write + `AuditLog` write) under a single transaction. |
| **Adapter Pattern** | `ICacheService` (`RedisCacheService`, `InMemoryCacheService`), `IJobQueue` (`BullMQJobQueue`, `InMemoryJobQueue`) | Prevents infrastructure lock-in and enables fast deterministic E2E testing without external services. |
| **Strategy Pattern** | `IPasswordHasher` (`Argon2PasswordHasher`), `resolveSortOrder`, rate limit store selection | Allows swapping algorithms/stores without touching domain services. |
| **Factory Pattern** | `CacheFactory`, `QueueFactory`, `createApp()`, `createRateLimiter()` | Centralizes environment-driven object construction. |
| **Resilience** | `withRetry()` with exponential backoff + full jitter | Prevents transient Redis/queue blips from failing requests or causing thundering herds. |
| **Concurrency Control** | Optimistic locking (`version` column) + `Idempotency-Key` middleware | Protects against lost updates and duplicate `POST` writes under concurrent retries. |

## 4. Refresh Token Rotation & Reuse Detection

```mermaid
stateDiagram-v2
    [*] --> Active: Login / Register (familyId = F1, token = T1)
    Active --> Rotated: POST /auth/refresh with T1 -> issues T2, revokes T1
    Rotated --> Compromised: Replay attack with revoked T1
    Compromised --> [*]: Entire family F1 revoked immediately
```

- Refresh tokens are stored **only as SHA-256 hashes** (`refresh_tokens.token_hash`), never in plaintext.
- Every rotation creates a new token in the same `family_id` and records `replaced_by_token_hash`.
- Replaying an already-revoked token immediately revokes all tokens sharing `family_id`.

## 5. Scalability Strategies (High Traffic & Millions of Records)

1. **Cursor Pagination Over Offset Pagination**:
   - Offset queries (`OFFSET 1,000,000`) force PostgreSQL to scan and discard 1M rows.
   - `ProductRepository.findPaginated` supports `cursor=<uuid>` keyset pagination, maintaining constant O(log N) index lookup time even at tens of millions of rows.
2. **Targeted Composite Indexes**:
   - Indexed `(status, category)`, `(deleted_at, created_at DESC)`, and `sku` to serve filtered list queries via index scans without full table scans.
3. **Connection Pooling (`pg.Pool` + `@prisma/adapter-pg`)**:
   - Bounded `DB_POOL_MIN` / `DB_POOL_MAX` prevents exhausting PostgreSQL `max_connections` across horizontally scaled Node pods. In multi-pod clusters, pair with **PgBouncer** in transaction-pooling mode.
4. **Read-Through Caching & Cache Invalidation**:
   - Hot `GET /products/:id` lookups hit Redis first, offloading PostgreSQL read IOPS.
   - Writes invalidate/refresh keys immediately; for read-heavy workloads, add PostgreSQL read replicas and route `list`/`getById` queries there.
5. **Asynchronous Offloading via BullMQ**:
   - Non-blocking side effects (search indexing, webhooks, reports) run in BullMQ workers with exponential backoff, keeping p99 API latency low.
6. **Table Partitioning & Archival**:
   - Append-heavy tables like `audit_logs` and `refresh_tokens` should be range-partitioned monthly by `created_at` / `expires_at` and pruned with scheduled background jobs.
7. **Microservices Migration Path**:
   - Each domain module (`src/modules/auth`, `src/modules/products`) owns its routes, schemas, services, and repositories and communicates with side-effect pipelines via `IJobQueue` events.
   - Extracting a module into a standalone microservice only requires moving `src/modules/<domain>` behind its own `createApp()` entrypoint and switching `IJobQueue` / event topics to an external broker (Kafka, Pub/Sub, SQS) without rewriting domain logic.
