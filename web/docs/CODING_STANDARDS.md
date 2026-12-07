# Engineering & Coding Standards

## 1. Module Boundaries & Dependency Rules

1. **Unidirectional Layering**:
   - `app/*` -> `features/*`, `shared/*`, `core/*`, `config/*`
   - `features/<name>/*` -> `shared/*`, `core/*`, `config/*`, `app/store/*`
   - `shared/*` -> `core/*`, `config/*` (never import from `features/*`)
   - `core/*` -> `config/*`, `shared/types/*`, `shared/utils/*`
2. **No Cross-Feature Coupling**: `features/users` must never import directly from `features/products`. Promote shared logic to `src/shared/` or `src/core/`.
3. **Path Aliases**: Always use `@/*` absolute imports instead of deep relative paths (`../../../`).

## 2. Naming & File Conventions

- **Components**: PascalCase (`UserFormDialog.tsx`, `DataTable.tsx`)
- **Hooks**: `use*` camelCase (`useUsers.ts`, `useDebounce.ts`)
- **API / Schemas / Types**: `<feature>.api.ts`, `<feature>.schema.ts`, `<feature>.types.ts`
- **Tests**: `<Subject>.test.tsx` (unit/integration) and `<flow>.spec.ts` (Playwright E2E)

## 3. Security & Accessibility Checklist

- Never store access tokens in `localStorage`.
- Never use `dangerouslySetInnerHTML` with unsanitized strings; sanitize external URLs via `toSafeHref()`.
- Never hardcode secrets or private keys in `VITE_*` variables (all `VITE_*` values are embedded in the public browser bundle).
- Every interactive control must have a visible label or `aria-label`, keyboard support, and pass `vitest-axe` checks.

## 4. Git Workflow & Commit Convention

- Husky `pre-commit` runs `lint-staged` (`eslint --fix` + `prettier --write`).
- Husky `commit-msg` enforces Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
