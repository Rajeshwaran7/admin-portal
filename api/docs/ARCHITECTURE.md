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
    Service --> Repo["TypeORM Repositories & Entities"]
    Service --> Cache["ICacheService (Redis / Memory)"]
    Service --> Queue["IJobQueue (BullMQ / Memory)"]
    Repo --> Postgres[("PostgreSQL (TypeORM Pool)")]
    Cache --> Redis[("Redis")]
    Queue --> Redis
```

## 2. Entity Relationship Model (TypeORM Classes)

```mermaid
erDiagram
    UserEntity ||--o{ RoleEntity : "user_roles (M:N)"
    RoleEntity ||--o{ PermissionEntity : "role_permissions (M:N)"
    UserEntity ||--o{ RefreshTokenEntity : "owns (1:N)"
    UserEntity ||--o{ ProductEntity : "creates (1:N)"
    UserEntity ||--o{ AuditLogEntity : "triggers (1:N)"
    CategoryEntity ||--o{ CategoryEntity : "parent/children"
    CategoryEntity ||--o{ ProductEntity : "categorizes (1:N)"
    ProductEntity ||--o{ ProductVariantEntity : "has variants (1:N)"
```

## 3. Clean Architecture & Design Decisions

| Principle / Pattern | Concrete Implementation | Why It Matters Here |
| --- | --- | --- |
| **Clean Architecture & SoC** | `routes -> middlewares -> controllers -> services -> repositories -> entities/mappers` | Business rules stay independent of Express HTTP objects and raw SQL. |
| **Class-Based ORM Entities** | `BaseOrmEntity`, `SoftDeletableOrmEntity`, `VersionedOrmEntity`, `UserEntity`, `ProductEntity`, `ProductVariantEntity`, `CategoryEntity` | Tables, relations, soft deletes, optimistic locking, and domain invariants are strongly typed in TypeScript classes. |
| **Dependency Injection** | Explicit Composition Root in `src/container.ts` | Eliminates hidden global state and lets tests swap PostgreSQL/Redis with in-memory implementations cleanly. |
| **Repository & Mapper** | `IRepository`, `BaseRepository`, `ProductRepository`, `ProductMapper`, `AuthMapper` | Encapsulates TypeORM `QueryBuilder` queries and separates internal ORM fields from outward HTTP DTOs. |
| **Unit of Work** | `IUnitOfWork` / `TypeOrmUnitOfWork` (`EntityManager`) | Guarantees atomic multi-repository mutations (e.g., `ProductEntity` + `ProductVariantEntity` + `AuditLogEntity`) under one transaction. |
| **Adapter Pattern** | `ICacheService` (`RedisCacheService`, `InMemoryCacheService`), `IJobQueue` (`BullMQJobQueue`, `InMemoryJobQueue`) | Prevents infrastructure lock-in and enables fast deterministic E2E testing without external services. |
| **Strategy Pattern** | `IPasswordHasher` (`Argon2PasswordHasher`), rate limit store selection, retry policy | Allows swapping algorithms/stores without touching domain services. |
| **Resilience & Concurrency** | `withRetry()`, `@VersionColumn` optimistic locking, `Idempotency-Key` middleware | Protects against transient faults, lost updates, and duplicate `POST` writes under concurrent retries. |

## 4. Scalability Strategies (High Traffic & Millions of Records)

1. **Cursor Pagination Over Offset Pagination**:
   - `ProductRepository.findPaginated` supports `cursor=<uuid>` keyset pagination, avoiding slow high-offset scans at millions of rows.
2. **Targeted Composite Indexes**:
   - Indexed `(status, category_id)`, `(deleted_at, created_at DESC)`, `(product_id, deleted_at)`, and `sku` for index-backed filtering.
3. **Connection Pooling (`TypeORM` + `pg`)**:
   - Bounded `DB_POOL_MIN` / `DB_POOL_MAX` prevents exhausting PostgreSQL `max_connections` across horizontally scaled Node pods (pair with **PgBouncer** in large clusters).
4. **Read-Through Caching & Invalidation**:
   - Hot `GET /products/:id` lookups hit Redis first and invalidate/refresh on product or variant mutations.
5. **Asynchronous Offloading via BullMQ**:
   - Post-mutation side effects run in BullMQ workers with exponential backoff, keeping API latency low.
6. **Table Partitioning & Microservices Migration**:
   - Append-heavy `audit_logs` and `refresh_tokens` can be range-partitioned by timestamp; domain modules can be extracted into standalone services behind external message brokers without rewriting domain logic.
