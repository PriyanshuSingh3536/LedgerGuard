# LedgerGuard frontend

React + TypeScript + Tailwind CSS (v4) client for the LedgerGuard backend.

## Run it

```bash
npm install
cp .env.example .env     # VITE_API_URL=http://localhost:5000
npm run dev              # http://localhost:5173
```

The backend's default `CORS_ORIGIN` is `http://localhost:5173`, which is this app's dev port.
Other scripts: `npm run build` (typecheck + production build), `npm run typecheck`.

## What's in it

| Screen | Backend endpoints |
| --- | --- |
| Register / Sign in | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Overview (chart, per-currency totals, live feed) | `GET /api/analytics/usage?from&to` + Socket.IO `transaction:update`, `usage:update` |
| Ledger (journal view, new transaction) | `GET /api/ledger?page&limit`, `POST /api/ledger` |
| Transaction details | `GET /api/ledger` (searched page by page) |
| Organization, server status | `GET /api/tenant/health`, `GET /api/health` |
| Invoices (filters, line items, new invoice, record payment) | `GET/POST /api/billing/invoices`, `POST /api/billing/payments` |

## Things worth knowing

- **Organization ID.** Login needs it, and registration returns it once. The register screen
  shows it with a copy button and carries it to the sign-in form. The last one used is remembered.
- **Amounts are treated as minor units** (paise/cents), the usual convention for integer money.
  Users type `1,234.56`; the app sends `123456`. Conversion uses string maths, never floats, and
  respects each currency's decimals (JPY 0, KWD 3). If your backend stores whole units instead,
  flip `AMOUNTS_ARE_MINOR_UNITS` in `src/lib/money.ts`.
- **Idempotency.** The ledger form's `eventId` and the payment form's `paymentId` /
  `idempotencyKey` are generated once per dialog open, so retrying a failed submit cannot record
  anything twice. A `duplicate: true` / HTTP 200 reply is shown as "already recorded".
- **Roles.** `viewer` users don't see create/record buttons. This is a UI convenience only: the
  backend routes don't currently apply `authorizeRoles`, so the API itself still accepts writes
  from any authenticated user.
- **Sessions.** The JWT is kept in `localStorage`. Any 401 signs the user out with an explanation.
- **Trace IDs.** Errors show the backend's trace ID so support can find the request in logs.

## Not covered (the backend has no endpoint for it)

Fetching a single transaction or invoice (ledger search and CSV export cover the loaded page), listing payments, listing or inviting users, and the `overdue` status
being set automatically. Invoice rows expand to show line items from the list response.
