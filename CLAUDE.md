# Water OS

Multi-tenant SaaS for UAE water distribution companies. pnpm + Turborepo monorepo.

## Layout
- `apps/api` NestJS 12 (ESM). Modules per domain under `src/`. All tenant data access goes through `TenantDb.withTenant(tenantId, tx => ...)`.
- `apps/admin-web` Next.js 16 App Router. Server components call the API through `src/lib/api.ts`; mutations are server actions. All UI text lives in `src/lib/i18n.ts` (English and Arabic, Arabic is RTL).
- `packages/validation` zod schemas shared by API and web. Change request shapes here first.
- `packages/db` Drizzle schema, migrations, seed.

## Rules
- Tenant isolation is enforced by Postgres row-level security (`packages/db/migrations/0001_tenant_rls.sql`). Every new tenant table needs `tenant_id`, an RLS policy and grants for `water_app`. Never take a tenant id from the request body.
- The bottle ledger (`bottle_movements`) and `audit_log` are append-only. Corrections are new rows.
- Nest providers use explicit `@Inject(...)` so DI does not depend on decorator metadata.
- Imports in ESM packages use `.js` extensions.
- Add every user-facing string to both `en` and `ar` in `i18n.ts`.
- Theme tokens are in `apps/admin-web/src/app/globals.css`: soft blue page, light-blue cards, yellow for primary actions and active states, black type.

## Commands
- `pnpm build`, `pnpm typecheck`, `pnpm test` (API tests need Postgres; see README)
- `pnpm db:generate` after schema changes, then `pnpm db:migrate`
