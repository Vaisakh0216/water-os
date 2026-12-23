# Water OS

The operating system for water distribution businesses: customers, orders, a bottle and deposit ledger, deliveries and drivers, in English and Arabic.

This is the development foundation. It includes:

- **Multi-tenant API** (NestJS + PostgreSQL). Each company is a tenant, and Postgres row-level security keeps every query inside the signed-in user's company.
- **Bottle ledger.** An append-only record of every full bottle delivered, empty collected, loss and correction, with refundable deposits. A delivery is recorded once even if a driver's phone retries.
- **Orders.** Priced from the product list, numbered per company, with checked status changes.
- **Admin web app** (Next.js) with an overview, customers, orders, dispatch, delivery recording and the bottle ledger. English by default, with a switch to Arabic (right to left).
- **Dispatch.** Vans, daily routes per driver, assigning orders with van capacity checks, stop order, and starting a route. Each customer page has a door QR code to print.
- **Driver app** (mobile web app, installable). Today's route and stops, call and navigate, full bottles out and empties in, customer QR check, the customer's 4-digit delivery code, GPS location, and "couldn't deliver" with a reason. Works offline: actions are saved on the phone and sync when the connection returns, without double-recording.
- **Van stock.** Dispatch records what goes on the van (pre-filled from the route's orders). Each delivery takes full bottles off and puts empties on. At the end of the day the depot counts the van once, and any shortage is shown with its value.
- **Delivery photos.** Drivers can attach up to 3 photos to a delivery or a failed stop, even offline. Photos are stored through a storage interface (local disk for now, set `STORAGE_DIR`) and shown on the order page.
- **Best stop order.** One click re-orders a route's open stops by delivery slot, then shortest drive from the depot. Customer map locations can be typed in, and are learned automatically from the first precise GPS fix at the door.
- **Customer app** (mobile web app, port 5174). Customers sign in with a 6-digit code sent on WhatsApp, see their bottles, deposit and next delivery with its code, order for any of the next 7 days, cancel before dispatch plans it, and set up weekly, 2-weekly or 4-weekly repeat deliveries. Repeat orders are created the day before.
- **Messages.** Sign-in codes and "on its way" messages with the delivery code go through one messaging service, logged on the Messages page. No WhatsApp account is connected yet: the development sender only logs, and in that mode the customer app shows the sign-in code on screen so demos work.

## Stack

| Area | Choice |
| --- | --- |
| Monorepo | pnpm workspaces + Turborepo |
| API | NestJS 12, JWT auth, role checks |
| Database | PostgreSQL 16 (PostGIS image), Drizzle ORM, row-level security |
| Web | Next.js 16 (App Router, server actions), Tailwind CSS 4 |
| Driver app | React 19 + Vite, installable web app with IndexedDB offline queue |
| Validation | zod schemas shared by API and web |
| Tests | Vitest + Supertest against a real Postgres |

```
apps/
  api/            NestJS API
  admin-web/      Next.js admin dashboard
  driver-app/     Driver mobile web app (Vite + React)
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
pnpm db:seed:history          # optional: 90 days of past orders so the dashboard charts have data
pnpm dev                      # API :4000, admin web :3000, driver app :5173, customer app :5174
```

Open http://localhost:3000 and sign in with company `saraab`, email `owner@saraab.test`, password `WaterOS-demo-2026`. A second company, `nahr` (`owner@nahr.test`, same password), lets you check that companies can't see each other's data. The sample data is fictional.

Other seeded users in each company: `dispatch@<company>.test` (dispatcher) and `driver@<company>.test` (driver). Today's sample route belongs to the driver: open http://localhost:5173 on your phone or in a narrow browser window and sign in as `driver@saraab.test`. Start the route from Dispatch (or in the app), then deliver. The customer's delivery code is shown on the order page in the admin app, in the customer app, and on the Messages page.

Customer app: open http://localhost:5174 and sign in with a seeded customer's phone, for example `050 555 1003` (Rahul Menon). With no WhatsApp account connected, the code appears on screen.

Camera QR scanning uses the browser's barcode detector (Chrome on Android). Where it isn't available, the driver types the code printed under the QR.

## Hosting it live

To run everything on one server with Docker and HTTPS (for example a Hostinger VPS), see [deploy/README.md](deploy/README.md).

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
| GET/POST | `/v1/vehicles`, GET `/v1/depots`, GET `/v1/drivers` | write: manager |
| GET/POST | `/v1/routes?date=` (board), POST `/v1/routes` | manager, dispatcher |
| POST/DELETE | `/v1/routes/:id/orders`, POST `/v1/routes/:id/sequence` | manager, dispatcher |
| POST | `/v1/routes/:id/start`, `/v1/routes/:id/complete` | dispatcher, or the route's driver |
| GET | `/v1/driver/routes?date=` | driver (own routes, no delivery codes) |
| POST | `/v1/orders/:id/fail` | dispatcher, or the route's driver |
| GET | `/health` | anyone |

Owners can do everything.

## Next steps

From the product blueprint's roadmap: van stock and end-of-shift reconciliation, delivery photos (needs file storage), automatic route optimisation, then the customer app, WhatsApp ordering (which will also send delivery codes), recurring orders and payments.
