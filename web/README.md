# Enterprise Admin Portal — React, TypeScript & Vite Boilerplate

A production-ready, modular, strictly typed frontend built with **React 18**, **TypeScript**, **Vite**, **React Router**, **Redux Toolkit**, **TanStack Query**, **Axios**, **React Hook Form**, **Zod**, **Tailwind CSS**, and **Radix/Shadcn UI**—integrated directly with the sibling `/Users/rajeshwaran/admin-portal/api` backend.

## Key Capabilities

- **Authentication & RBAC**: Login/logout, concurrent-safe JWT refresh token queue with loop prevention, `ITokenStorage` adapter (`bearer` vs `cookie` mode), `ProtectedRoute` / `PermissionRoute`, and permission-driven dynamic sidebar navigation.
- **Reusable UI Component Library**: Accessible `Button`, `Input`, `Select`, `MultiSelect`, `SearchableSelect`, `Checkbox`, `RadioGroup`, `DatePicker`, `Dialog`, `ConfirmDialog`, `Tabs`, `Accordion`, `Breadcrumbs`, `Tooltip`, `FileUpload`, `ToastViewport`, `ErrorBoundary`, `EmptyState`, `Skeleton`, `DataTable` (TanStack Table + optional virtualization), `PaginationControls`, and `SearchFilterBar`.
- **Sample Enterprise Modules**:
  - **User Management (`/users`)**: Server-side pagination/sorting/filtering, debounced search, URL search params sync, Create/Edit modal (RHF + Zod + MultiSelect roles), View detail modal, optimistic updates & rollback, Delete confirmation dialog, Web Worker CSV export, and RBAC permission guards.
  - **Product Catalog (`/products`)**: Integrated with `/api/v1/products` & `/api/v1/products/categories`, nested default variant creation, virtualized view toggle, and soft delete.
  - **Dashboard (`/`) & Settings (`/settings`)**: Core Web Vitals (`web-vitals`), `React.Profiler`, WebSocket/SSE `RealtimeClient`, Light/Dark theme switcher, English/Español i18n, File Upload validation, and Change Password.

## Quick Start

### 1. Start the Backend API (`../api`)

Ensure PostgreSQL is running and `/Users/rajeshwaran/admin-portal/api` is started (`npm run dev` on port `4000`).

### 2. Configure & Run the Frontend (`web`)

```bash
cd /Users/rajeshwaran/admin-portal/web
cp .env.example .env.local
npm install
npm run dev
```

Open **http://localhost:5173** and sign in with the seeded admin account:
- **Email**: `admin@enterprise.local`
- **Password**: `Admin@123456`

Vite proxies `/api/*` and `/health/*` to `http://localhost:4000` in development.

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on port `5173` |
| `npm run build` | Typecheck (`tsc -b`) and build production bundle |
| `npm run build:analyze` | Build bundle and generate `dist/bundle-stats.html` |
| `npm run typecheck` | Run strict TypeScript check |
| `npm run lint` | Run ESLint across `src` and `tests` |
| `npm run format:check` | Verify Prettier formatting |
| `npm test` | Run Vitest unit, integration, and `vitest-axe` accessibility tests |
| `npm run test:e2e` | Run Playwright E2E tests |
| `npm run storybook` | Launch Storybook component workbench on port `6006` |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Data-flow diagrams, token-refresh sequence, state boundaries, and micro-frontend migration path.
- [docs/CODING_STANDARDS.md](docs/CODING_STANDARDS.md) — Module boundaries, naming conventions, security checklist, and commit guidelines.
