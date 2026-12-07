# Frontend Architecture & Design Decisions

## 1. System & Data Flow Architecture

```mermaid
flowchart LR
    UI["Feature Pages & Presentational UI"] --> Hooks["Custom Hooks (useUsers, useProducts, useAuth)"]
    Hooks --> TQ["TanStack Query (Server State, Optimistic Updates, Cache)"]
    Hooks --> Redux["Redux Toolkit (Auth Session & UI Preferences)"]
    Hooks --> URL["React Router SearchParams (Filters, Sort, Page)"]
    TQ --> HTTP["HttpClient (Axios + Refresh Queue + Retry + AbortController)"]
    HTTP --> API["Express TypeORM Backend (/api/v1)"]
    UI --> Worker["Web Worker (CSV Export)"]
    UI --> RT["RealtimeClient (WebSocket / SSE)"]
```

## 2. Concurrent Token Refresh & Loop Prevention

```mermaid
sequenceDiagram
    participant C1 as Request A (401)
    participant C2 as Request B (401)
    participant HC as HttpClient Interceptor
    participant Auth as /api/v1/auth/refresh

    C1->>HC: 401 Unauthorized (_retry=false)
    C2->>HC: 401 Unauthorized (_retry=false)
    HC->>Auth: Single refresh call (isRefreshing=true)
    Note over HC: Request B waits on refreshSubscribers queue
    Auth-->>HC: New Access + Rotated Refresh Token
    HC->>C1: Replay Request A with new Bearer token
    HC->>C2: Replay Request B with new Bearer token
```

- **Loop Prevention**: `_retry` flag + `AUTH_EXEMPT_PATHS` (`/auth/login`, `/auth/register`, `/auth/refresh`) guarantee a failing refresh call triggers `notifySessionExpired()` immediately rather than retrying forever.
- **Token Storage Adapter**: `ITokenStorage` isolates token storage so `VITE_AUTH_MODE=cookie` relies strictly on `HttpOnly; Secure; SameSite` cookies while `bearer` mode keeps access tokens in JS memory (never `localStorage`) and refresh tokens in `sessionStorage`.

## 3. State Management Boundaries

| State Category | Owner | Why |
| --- | --- | --- |
| **Server Entities & Lists** | TanStack Query | Automatic caching, request deduplication, `AbortSignal` cancellation, optimistic updates with rollback, and query key factories. |
| **Client Session & Global UI** | Redux Toolkit (`authSlice`, `uiSlice`) | Predictable single-source client session status, theme, sidebar state, and global toast queue. |
| **Form State & Validation** | React Hook Form + Zod | Uncontrolled performance with shared schema validation and strong TypeScript type inference. |
| **Table Filters, Sort & Pagination** | React Router `useSearchParams` | Deep-linkable, shareable, browser-back-button-friendly table state. |
| **Ephemeral UI State** | `useState` / `useDisclosure` | Modal open/close flags, local search input before debouncing. |

## 4. Performance, Scalability & Micro-Frontend Readiness

- **Route-Based Code Splitting**: All feature pages load lazily via `React.lazy` + `Suspense`, and Vite `manualChunks` separates vendor bundles (`react-vendor`, `state-vendor`, `form-vendor`, `table-vendor`).
- **Large Dataset Rendering**: `DataTable` supports `@tanstack/react-virtual` row virtualization alongside server-side pagination/sorting.
- **Off-Main-Thread Processing**: CSV export runs inside a dedicated Web Worker (`csv-export.worker.ts`).
- **Micro-Frontend Evolution Path**: Feature modules (`src/features/auth`, `src/features/users`, `src/features/products`, `src/features/settings`) only import from `src/shared/*`, `src/core/*`, and `src/app/store/*`—never cross-importing from sibling features. Extracting any feature into a federated remote (e.g., Module Federation) requires exposing its route subtree and passing the shared `httpClient`/`queryClient`/Redux store contract.
