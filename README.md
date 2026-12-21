# Webhookly

Webhookly is a webhook delivery platform for teams that need important events to reach the right systems reliably. Companies send events such as `order.created`, `stock.low`, or `payment.succeeded`; Webhookly records them, signs each outgoing request, retries failures, and keeps delivery logs.

## What It Does

- Creates isolated company workspaces with separate events, endpoints, API keys, and staff.
- Accepts events through an authenticated ingestion API.
- Delivers each event to active webhook endpoints.
- Signs outgoing webhook requests with HMAC SHA-256.
- Retries unsuccessful deliveries after 1, 5, and 30 minutes.
- Records delivered, pending, and failed attempts.
- Supports endpoint management, API-key rotation, invitations, staff roles, password reset, and security alerts.

## Stack

- Frontend: React, Vite, CSS, Tabler Icons
- Backend: Node.js, Express
- Database: PostgreSQL on Supabase
- Hosting: Vercel frontend and Hostless backend

## Architecture

```text
Company backend
  -> POST /api/ingest/events with API key
  -> Webhookly API + PostgreSQL
  -> Signed POST request to each active endpoint
  -> Delivery logs, retries, and security alerts
```

Webhookly API keys stay on the company server. They must never be included in frontend browser code.

## Local Setup

1. Install packages:

   ```bash
   npm install
   ```

2. Create `server/.env`:

   ```env
   DATABASE_URL=your_supabase_postgresql_connection_string
   CLIENT_ORIGIN=http://127.0.0.1:5173
   APP_URL=http://127.0.0.1:5173
   ```

3. Prepare the database and run the app:

   ```bash
   npm run migrate
   npm run seed
   npm run server
   ```

4. In another terminal, run the frontend:

   ```bash
   npm run dev
   ```

## Send An Event

Create an API key in the workspace dashboard, then use it only in the company backend:

```js
import crypto from 'node:crypto'

await fetch('http://127.0.0.1:4000/api/ingest/events', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    authorization: `Bearer ${process.env.WDC_API_KEY}`,
    'webhookly-timestamp': new Date().toISOString(),
  },
  body: JSON.stringify({
    eventType: 'stock.low',
    idempotencyKey: crypto.randomUUID(),
    payload: { item: 'Flour', quantityAvailable: 3 },
  }),
})
```

For production, replace the local URL with your deployed backend URL.

## Verify Incoming Webhooks

Each outgoing request includes `webhookly-signature`, an HMAC SHA-256 signature created with the endpoint signing secret. The receiving service should calculate the expected signature from the raw request body and reject the request if it does not match. A ready-to-copy Express example is available in Webhookly under **Verify**.

## Security

- API keys are stored as hashes and shown only once.
- Ingestion requires a bearer API key, timestamp, and idempotency key.
- Events are rate-limited per API key.
- Incoming event timestamps expire after five minutes to reduce replay attacks.
- Outgoing webhook requests are HMAC signed.
- Supabase public Data API access is blocked for Webhookly tables with RLS and revoked `anon`/`authenticated` privileges. The Express backend uses a server-side PostgreSQL connection.
