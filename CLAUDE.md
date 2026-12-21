# Water OS

Multi-tenant SaaS for UAE water distribution companies. pnpm + Turborepo monorepo.

## Layout
- `apps/api` NestJS 12 (ESM). Modules per domain under `src/`. All tenant data access goes through `TenantDb.withTenant(tenantId, tx => ...)`.
- `apps/admin-web` Next.js 16 App Router. Server components call the API through `src/lib/api.ts`; mutations are server actions. All UI text lives in `src/lib/i18n.ts` (English and Arabic, Arabic is RTL).
- `apps/customer-app` Vite + React mobile web app for customers (port 5174): sign in with a WhatsApp code, catalog, cart and checkout, track, repeat deliveries. UI text in `src/i18n.ts`.
- `apps/driver-app` Vite + React mobile web app for drivers. Calls the API directly from the browser. Every driver action goes through `src/outbox.ts` (IndexedDB queue with idempotency keys) so it works offline; UI text in `src/i18n.ts`.
- `packages/validation` zod schemas shared by API and web. Change request shapes here first.
- `packages/db` Drizzle schema, migrations, seed.
- `packages/ui` shared look for all three apps: `theme.css` (white and water blue tokens and utilities, imported after tailwindcss), product pictures (`ProductArt`, `ProductPicture`), icons and logo. TypeScript source consumed by the bundlers (no build step, extensionless imports; admin lists it in `transpilePackages`).

## Rules
- Tenant isolation is enforced by Postgres row-level security (`packages/db/migrations/0001_tenant_rls.sql`). Every new tenant table needs `tenant_id`, an RLS policy and grants for `water_app`. Never take a tenant id from the request body.
- The bottle ledger (`bottle_movements`), `audit_log`, `delivery_proofs`, `delivery_photos`, `van_stock_movements` and `van_reconciliations` are append-only. Corrections are new rows.
- Product photos are uploaded by each company in admin (Products). Never commit brand images to the repo; products without a photo use the drawn pictures from `packages/ui`.
- Uploaded files go through the `FileStorage` interface (`apps/api/src/storage/storage.ts`), never straight to disk. Check image type from the bytes (`sniffImage`), not the client's content type.
- A delivery on a started route also writes `van_stock_movements` (`OrdersService.takeFromVan`). Keep the two in the same transaction.
- Customer tokens (role `customer`) may only call routes marked `@CustomerRoute()`, and those routes only accept customer tokens (`AuthGuard`). Customer routes take the customer from the token, never from the request.
- Messages to customers go through `MessagesService` (records in `outbound_messages`, then calls the `MessageSender`). Never store a sign-in code in plain text.
- Driver endpoints must never return `orders.delivery_otp`; drivers get the code from the customer.
- Drivers may only act on orders on their own route after it has started (`OrdersService.assertDriverOwns`).
- In Drizzle raw SQL subqueries, write table-qualified column names: Drizzle drops table prefixes when a query reads a single table.
- Nest providers use explicit `@Inject(...)` so DI does not depend on decorator metadata.
- Imports in ESM packages use `.js` extensions (except `packages/ui`, which only bundlers read).
- Add every user-facing string to both `en` and `ar` in `i18n.ts`.
- One look for admin, driver and customer apps: tokens in `packages/ui/src/theme.css` (page #f4f8fc, white cards, brand blue #3b8fd6 for primary actions and active states, Poppins). Don't add per-app colours.

## Commands
- `pnpm build`, `pnpm typecheck`, `pnpm test` (API tests need Postgres; see README)
- `pnpm db:generate` after schema changes, then `pnpm db:migrate`
