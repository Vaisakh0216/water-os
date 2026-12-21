# Water OS

The operating system for water distribution businesses: customers, orders, a bottle and deposit ledger, deliveries and drivers, in English and Arabic.

This is the development foundation. It includes:

- **Multi-tenant API** (NestJS + PostgreSQL). Each company is a tenant, and Postgres row-level security keeps every query inside the signed-in user's company.
- **Bottle ledger.** An append-only record of every full bottle delivered, empty collected, loss and correction, with refundable deposits. A delivery is recorded once even if a driver's phone retries.
- **Orders.** Priced from the product list, numbered per company, with checked status changes.
- **Admin web app** (Next.js) with an overview, customers, orders, delivery recording and the bottle ledger. English by default, with a switch to Arabic (right to left).

## Stack

| Area | Choice |
| --- | --- |
| Monorepo | pnpm workspaces + Turborepo |
| API | NestJS 12, JWT auth, role checks |
| Database | PostgreSQL 16 (PostGIS image), Drizzle ORM, row-level security |
| Web | Next.js 16 (App Router, server actions), Tailwind CSS 4 |
| Validation | zod schemas shared by API and web |
| Tests | Vitest + Supertest against a real Postgres |

```
apps/
  api/            NestJS API
  admin-web/      Next.js admin dashboard
packages/
  validation/     Shared zod schemas and types
  db/             Drizzle schema, migrations, seed
infrastructure/
  database/init/  Local Postgres role setup
```

## Getting started

You need Node 22, pnpm 10 and Docker.

```bash
cp .env.example .env
docker compose up -d          # Postgres on localhost:5432
pnpm install
pnpm build
pnpm db:migrate
pnpm db:seed                  # two sample companies
pnpm dev                      # API on :4000, admin web on :3000
```

Open http://localhost:3000 and sign in with company `saraab`, email `owner@saraab.test`, password `WaterOS-demo-2026`. A second company, `nahr` (`owner@nahr.test`, same password), lets you check that companies can't see each other's data. The sample data is fictional.

Other seeded users in each company: `dispatch@<company>.test` (dispatcher) and `driver@<company>.test` (driver).

## Tests

```bash
pnpm test
```

The API tests create a fresh `water_os_test` database, migrate and seed it, then cover login, tenant isolation, roles, order pricing, delivery recording (including retries), ledger limits and adjustments. Set `TEST_DATABASE_ADMIN_URL` / `TEST_DATABASE_URL` if your Postgres is not on the default local address.

## How tenant isolation works

The API connects as `water_app`, a role that doesn't own the tables, so row-level security always applies to it. Each request runs in a transaction that sets `app.tenant_id` from the signed-in user's token, and every table's policy only matches rows for that tenant. With no tenant set, queries return nothing. Login uses the `auth_find_user` database function because the tenant isn't known yet. See `packages/db/migrations/0001_tenant_rls.sql`.

## API overview

All routes except login and health need `Authorization: Bearer <token>`.

| Method | Path | Who |
| --- | --- | --- |
| POST | `/v1/auth/login` | anyone |
| GET | `/v1/auth/me` | signed in |
| GET/POST | `/v1/customers`, GET/PATCH `/v1/customers/:id` | write: manager, dispatcher |
| GET/POST | `/v1/products` | write: manager |
| GET/POST | `/v1/orders`, GET `/v1/orders/:id` | write: manager, dispatcher |
| POST | `/v1/orders/:id/status` | manager, dispatcher, driver |
| POST | `/v1/orders/:id/deliver` | manager, dispatcher, driver |
| GET | `/v1/bottles/summary`, `/balances`, `/movements` | signed in |
| POST | `/v1/bottles/adjustments` | manager, finance |
| GET | `/v1/dashboard/summary` | signed in |
| GET | `/health` | anyone |

Owners can do everything.

## Next steps

From the product blueprint's roadmap: driver PWA with offline queue and QR scanning, dispatch and route planning, van stock, then the customer PWA, WhatsApp ordering, recurring orders and payments.
