# LedgerGuard
## Dynamic Multi-Tenant Billing Engine

LedgerGuard is a multi-tenant billing and ledger management application built using Node.js, Express, TypeScript, MongoDB, Redis and Socket.io.

The backend provides organization registration, secure authentication, isolated tenant databases, atomic ledger transactions, usage analytics and real-time updates.

---

## 1. Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| TypeScript | Type-safe development |
| Express.js | REST API framework |
| MongoDB Atlas | Central and tenant databases |
| Mongoose | Database connection and models |
| Redis | Idempotency and distributed locking |
| JWT | Authentication |
| RSA-256 (RS256) | JWT signing and verification |
| Socket.io | Real-time communication |
| Zod | Environment configuration validation |
| Helmet | HTTP security headers |
| Supertest | HTTP middleware testing |

## 2. Backend Architecture

LedgerGuard follows a modular backend architecture.

### Central Database

Database name: `ledgerguard_central`

Stores organization and authentication-related information, including organization registration, admin accounts and tenant provisioning information.

### Tenant Databases

Each organization receives a separate tenant database.

The database name is generated using the configured MongoDB prefix and a SHA-256 hash of the organization ID.

Format:

`{MONGODB_DB_PREFIX}_tenant_{SHA256_HASH}`

For example:

`ledger_tenant_<organization-hash>`

Tenant database connections are managed dynamically and cached for reuse.

### Request Authentication Flow

1. Client sends a request with a JWT Bearer token.
2. Authentication middleware verifies the RS256 token.
3. Tenant middleware resolves the organization ID from the verified token.
4. Tenant database middleware attaches the corresponding database connection.
5. The API accesses data within the authenticated organization's tenant database.

## 3. Prerequisites

Install the following before starting the backend:

- Node.js and npm
- MongoDB Atlas account or a compatible MongoDB deployment
- Redis server
- Git
- OpenSSL for RSA key generation

## 4. Installation

Clone the repository:

```bash
git clone https://github.com/PriyanshuSingh3536/LedgerGuard.git
```

Navigate to the backend:

```bash
cd LedgerGuard/backend
```

Install dependencies:

```bash
npm install
```

## 5. Environment Configuration

Create a `.env` file inside the backend directory using the example configuration:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure the following variables:

| Variable | Description |
|---|---|
| `NODE_ENV` | Application environment |
| `PORT` | Backend server port |
| `MONGODB_URI` | MongoDB connection URI |
| `MONGODB_DB_PREFIX` | Prefix for tenant database names |
| `REDIS_URL` | Redis connection URL |
| `CORS_ORIGIN` | Allowed frontend origin |
| `JWT_PRIVATE_KEY_PATH` | RSA private key path |
| `JWT_PUBLIC_KEY_PATH` | RSA public key path |
| `JWT_ACCESS_TOKEN_TTL` | JWT access token expiration |

Example development configuration:

```env
NODE_ENV=development
PORT=5000

MONGODB_URI=your_mongodb_connection_uri
MONGODB_DB_PREFIX=ledger

REDIS_URL=redis://localhost:6379
CORS_ORIGIN=http://localhost:5173

JWT_PRIVATE_KEY_PATH=./keys/private.pem
JWT_PUBLIC_KEY_PATH=./keys/public.pem
JWT_ACCESS_TOKEN_TTL=1h
```

Replace placeholder values with your own configuration. Never commit actual credentials or private keys.

## 6. MongoDB Configuration

1. Create a MongoDB Atlas cluster or configure a compatible MongoDB deployment.
2. Create a database user with the required database permissions.
3. Configure network access and IP allowlisting.
4. Add the MongoDB connection URI to `MONGODB_URI`.
5. The backend connects to the central database named `ledgerguard_central`.
6. Tenant databases are selected dynamically using the organization ID.

The application uses separate database connections for central authentication data and tenant-specific data.

MongoDB transaction support must be enabled in the deployment environment for atomic ledger operations.

## 7. Redis Configuration

Redis is used for:

- Idempotency management.
- Duplicate transaction prevention.
- Distributed transaction locking.
- Lock heartbeat and lock ownership management.

For local development, Redis can be started using Docker:

```bash
docker run -d --name ledgerguard-redis -p 6379:6379 redis:7-alpine
```

Verify the Redis service:

```bash
docker exec ledgerguard-redis redis-cli ping
```

Expected response:

```text
PONG
```

Configure the Redis connection using `REDIS_URL`.

## 8. RSA Key Generation

The backend uses RSA private and public keys for RS256 JWT signing and verification.

Create the keys directory:

```powershell
New-Item -ItemType Directory -Force .\keys
```

Generate a private key:

```bash
openssl genrsa -out keys/private.pem 2048
```

Generate the corresponding public key:

```bash
openssl rsa -in keys/private.pem -pubout -out keys/public.pem
```

Configure the key paths in `.env`.

The private key must remain confidential. Never commit RSA private keys or expose them to frontend applications.

Use secure secret storage for production deployments.

## 9. Running the Backend

### Development

```bash
npm run dev
```

### Production Build

```bash
npm run build
```

### Start the Compiled Application

```bash
npm start
```

The backend connects to the central MongoDB database and Redis before starting the HTTP server.

Default development port: `5000`.

## 10. API Documentation

All APIs use JSON request and response bodies.

### Health Check

`GET /api/health`

Checks whether the backend HTTP service is responding.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register an organization and its admin |
| POST | `/api/auth/login` | Authenticate an organization user |
| GET | `/api/auth/me` | Retrieve authenticated user information |

Registration request:

```json
{
  "organizationName": "Example Company",
  "organizationEmail": "company@example.com",
  "adminEmail": "admin@example.com",
  "adminPassword": "your-secure-password"
}
```

Login request:

```json
{
  "organizationId": "your-organization-id",
  "email": "admin@example.com",
  "password": "your-password"
}
```

### Tenant

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/tenant/health` | Verify tenant database connectivity |

### Ledger

Protected endpoints:

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/ledger` | Create a ledger transaction |
| GET | `/api/ledger?page=1&limit=10` | Retrieve paginated ledger transactions |

Example ledger request:

```json
{
  "eventId": "event-001",
  "transactionId": "transaction-001",
  "currency": "INR",
  "description": "Sample transaction",
  "entries": [
    {
      "accountId": "account-001",
      "side": "debit",
      "amount": 50000
    },
    {
      "accountId": "account-002",
      "side": "credit",
      "amount": 50000
    }
  ]
}
```

Ledger amounts are represented as integer minor currency units. For INR, `50000` represents ₹500.00.

Debit and credit totals must be equal.

### Usage Analytics

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/analytics/usage?from=YYYY-MM-DD&to=YYYY-MM-DD` | Retrieve tenant usage analytics |

Both `from` and `to` date parameters are required.

All protected APIs require:

```http
Authorization: Bearer <JWT_TOKEN>
```

### Billing

All billing endpoints require JWT authentication and are scoped to the authenticated tenant. Each tenant's invoices and payment records are stored in its isolated tenant database.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/billing/invoices` | Create an invoice |
| GET | `/api/billing/invoices` | Retrieve paginated invoices |
| POST | `/api/billing/payments` | Record an internal payment |

#### Create Invoice

`POST /api/billing/invoices`

Example request:

```json
{
  "invoiceNumber": "INV-2026-001",
  "customerId": "customer-001",
  "customerName": "Example Customer",
  "customerEmail": "customer@example.com",
  "currency": "INR",
  "lineItems": [
    {
      "description": "Software Development Service",
      "quantity": 2,
      "unitAmount": 50000
    }
  ],
  "taxAmount": 18000,
  "discountAmount": 5000,
  "issueDate": "2026-12-01",
  "dueDate": "2026-12-31"
}
```

The backend calculates:

- Line item amounts using quantity and unit amount.
- Invoice subtotal.
- Tax and discount amounts.
- Final invoice total.
- Initial amount paid and balance due.

New invoices are created with `issued` status.

All monetary amounts must be non-negative safe integers, except the final invoice total, which must be positive. Amounts use integer minor currency units. For INR, `50000` represents ₹500.00.

Invoice numbers must be unique within the tenant.

#### Retrieve Invoices

`GET /api/billing/invoices`

Supported query parameters:

| Parameter | Description | Default |
|---|---|---|
| `page` | Page number (positive integer) | `1` |
| `limit` | Records per page (1–100) | `10` |
| `status` | Filter by invoice status | All statuses |
| `customerId` | Filter by customer ID | All customers |

Example:

`GET /api/billing/invoices?page=1&limit=10&status=issued&customerId=customer-001`

Supported invoice statuses:

- `draft`
- `issued`
- `partially_paid`
- `paid`
- `overdue`
- `cancelled`

#### Record Payment

`POST /api/billing/payments`

Example request:

```json
{
  "invoiceId": "invoice-object-id",
  "paymentId": "payment-001",
  "idempotencyKey": "payment-request-001",
  "amount": 50000,
  "currency": "INR",
  "method": "bank_transfer",
  "status": "successful",
  "reference": "BANK-REF-001",
  "notes": "Payment against invoice"
}
```

Supported payment methods:

- `cash`
- `bank_transfer`
- `cheque`
- `other`

Supported payment statuses:

- `successful`
- `failed`

Payment processing behavior:

- Verifies that the invoice exists and can accept payments.
- Checks that payment currency matches invoice currency.
- Prevents payments exceeding the outstanding invoice balance.
- Updates invoice payment totals and status for successful payments.
- Does not change invoice balances for failed payments.
- Stores the payment record and updates the invoice within a MongoDB transaction.
- Uses unique payment identifiers and idempotency keys to prevent duplicate payment recording.

An identical retry returns HTTP `200` with the existing payment record instead of recording the payment again. A new payment returns HTTP `201`.

**Note:** This endpoint records an internal payment status. It does not initiate or independently verify transactions through an external payment gateway.

#### Billing Response Codes

| HTTP Status | Meaning |
|---|---|
| `200` | Invoice list retrieved or duplicate payment retry recognized |
| `201` | Invoice or payment successfully created |
| `400` | Invalid request body, query parameter, or financial input |
| `401` | Authentication required or invalid |
| `403` | Tenant context required |
| `404` | Invoice not found |
| `409` | Duplicate invoice number, payment conflict, currency mismatch, or overpayment |
| `500` | Unexpected server error |

Billing API responses include a `traceId` for request tracing and troubleshooting.
```

## 11. Real-Time Communication

The backend uses Socket.io for real-time updates.

Socket connections are authenticated using the existing JWT.

Client connection authentication:

```javascript
const socket = io("http://localhost:5000", {
  auth: {
    token: "YOUR_JWT_TOKEN"
  }
});
```

Available events:

| Event | Description |
|---|---|
| `transaction:update` | Notifies the tenant about a successful ledger transaction |
| `usage:update` | Provides real-time usage information |

Authenticated sockets join a tenant-specific room. Events are emitted to the corresponding organization room.

## 12. Security Features

- RSA-256 JWT signing and verification.
- Bearer token authentication.
- Tenant identity resolved from verified JWT claims.
- Separate tenant database connections.
- Helmet security headers.
- Configurable CORS origin.
- Environment variable validation using Zod.
- Private key and environment file protection.
- Redis-based idempotency and distributed locking.
- MongoDB atomic transaction processing.
- Request tracing with unique Trace IDs.

## 13. Request Tracing

The request tracing middleware records:

- Timestamp
- Trace ID
- HTTP method
- Request path
- Response status code
- Request duration
- Organization ID, when authenticated

The Trace ID is also returned through the `X-Trace-Id` response header.

Structured JSON logs support request tracking and debugging.

## 14. Testing and Verification

Build the TypeScript backend:

```bash
npm run build
```

The project also includes automated tests for selected backend modules and middleware.

Run individual test files using their configured test execution approach.

Verify the following before final delivery:

- Organization registration and login.
- JWT authentication.
- Tenant database isolation.
- Ledger debit-credit balancing.
- Duplicate transaction prevention.
- MongoDB transaction commit and rollback.
- Usage analytics.
- Socket.io tenant authentication and updates.
- Request tracing.
- Production environment configuration.

## 15. Secure Deployment Checklist

Before production deployment:

- Set `NODE_ENV=production`.
- Configure `CORS_ORIGIN` with the actual frontend origin.
- Use secure MongoDB and Redis connection strings.
- Configure RSA keys using secure secret management.
- Never commit `.env`, private keys or credentials.
- Configure MongoDB network access and database permissions.
- Ensure MongoDB transaction support.
- Use HTTPS for production API and frontend communication.
- Verify Socket.io authentication and tenant isolation.
- Configure monitoring, logging and database backups.
- Test production startup and application health.

Do not use development credentials or local service URLs in production.

---

## 16. Project Repository

GitHub: https://github.com/PriyanshuSingh3536/LedgerGuard

Backend development branch: `backend-sanjana`

---

**LedgerGuard – Secure, Tenant-Isolated Ledger and Billing Management.**