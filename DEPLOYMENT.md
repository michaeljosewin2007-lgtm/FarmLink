# Free-first demo deployment

This guide deploys the application to Render, uses Neon for PostgreSQL, and Supabase Storage for images. It provisions no services by itself. Choose the free tiers in each provider dashboard. Free tiers can sleep, have quotas and limits, and are not suitable for a production service with availability or durability requirements.

## Data-safety boundary

- The cloud database starts empty. No local SQLite records, accounts, listings, transactions, or uploaded files are exported or copied.
- Local `backend/farmlink.db`, `backend/uploads/`, and `backend/private-uploads/` remain local and are not used by the cloud deployment.
- The API runs the checked-in, versioned PostgreSQL migrations at startup. Do not point `DATABASE_URL` at an existing database containing valuable data without reviewing the migration and taking a provider backup first.
- `npm run seed` is for local development only. Do not run it against a cloud database.

## Create provider resources manually

1. Create a free Neon PostgreSQL project in the desired region. Copy the pooled connection URL and retain its TLS requirement (`sslmode=require`).
2. Create a free Supabase project. In Storage, create:
   - `farmlink-public` as a public bucket for listing/profile images.
   - `farmlink-private` as a private bucket for chat images.
   Keep the service-role key server-side only. Chat files are fetched through an authenticated API route that checks conversation membership.
3. Create a Render Blueprint from this repository using `render.yaml`. Review the plan and all services before confirming. Do not enable paid plans for this demo.

## Configure deployment

Set these backend environment variables in Render:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon pooled PostgreSQL URL |
| `DATABASE_POOL_MAX` | `5` (keep low for free database limits) |
| `JWT_SECRET` | Unique random value with at least 32 characters |
| `FRONTEND_URL` | Exact HTTPS origin of the Render static site, no path, e.g. `https://your-site.onrender.com` |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase server-only service-role key |
| `SUPABASE_PUBLIC_BUCKET` | `farmlink-public` |
| `SUPABASE_PRIVATE_BUCKET` | `farmlink-private` |
| `GEMINI_API_KEY` | Optional; configure in the backend only if using the assistant/translation |

Set `VITE_API_BASE_URL` on the Render static site to the HTTPS API origin, such as `https://your-api.onrender.com` (omit `/api`). Set `FRONTEND_URL` on the API to the static-site origin. Redeploy the frontend after setting its build-time variable. Never add a database, service-role, JWT, or Gemini secret to a `VITE_*` variable.

Render injects `PORT`; do not hard-code a public port. Startup fails explicitly if production is missing PostgreSQL, the frontend origin, a valid JWT secret, or Supabase credentials. `/api/health` checks database connectivity.

## Manual smoke checklist

1. Confirm the API deploy logs show each migration applied once and `FarmLink API listening`; do not publish logs containing environment values.
2. Open `https://<api-host>/api/health`; expect HTTP 200 with `{"status":"ok","service":"FarmLink API"}`.
3. Open the public frontend and confirm its requests go to `https://<api-host>/api`, not localhost. Confirm browser CORS succeeds.
4. Register fresh demo-only accounts. Confirm farmer/buyer profiles and listings persist after a backend restart.
5. Upload a listing image and profile image; confirm the public bucket serves them.
6. Create a buyer/farmer inquiry, send a chat image, and verify only the conversation participants can retrieve it. Verify an unrelated account is rejected.
7. Exercise offers and accept one; confirm only one transaction is created for the accepted offer.
8. If configured, test assistant and translation separately and inspect sanitized backend logs. A working cloud deployment does not guarantee Gemini account quota or key validity.

## Backups, free-tier limits, and rollback

- Before any schema release, use the database provider's documented backup/export facility and verify a restore procedure. Free plans may not provide point-in-time recovery or automated backups.
- The migration runner applies each numbered file in a transaction and records it in `schema_migrations`. Keep applied migrations immutable; add a new numbered migration for future schema changes.
- Export important cloud data and copy object storage separately before deleting a project. Database exports do not include Storage objects.
- Render free services may sleep after inactivity and have ephemeral local filesystems. This is why the deployed API requires PostgreSQL and object storage. Free service hours, storage, compute, egress, and request quotas can change; check provider dashboards before deployment.
- To roll back application code, redeploy a known-good Render deploy. Do not manually drop tables or reverse an applied migration. If a migration must be reverted, first restore a verified backup or write a reviewed forward migration.
- The local SQLite database and local uploads are not modified by cloud deployment or cloud smoke tests.

## Local regression testing without touching local data

The backend accepts `SQLITE_DB_PATH` for an isolated SQLite file. For API regression tests, initialize and seed a new temporary file, start the backend with that environment variable, then remove only that exact temporary file after the tests. Never use `backend/farmlink.db` as a disposable test database.
