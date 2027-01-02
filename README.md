# Crescent — Distributed Service Marketplace

Crescent is a monorepo with a presentation-only Next.js frontend and an authoritative NestJS + PostgreSQL backend:

- `frontend/`: Next.js 16 + React 19 + Tailwind CSS v4 + shadcn/ui web application (`@crescent/frontend`, presentation-only)
- `backend/`: NestJS 11 REST API (`backend/api`), shared packages (`backend/packages/db`, `backend/packages/shared`), Prisma schema & migrations (`backend/prisma`), background `NotificationOutbox` & automatic staff-offer worker (`backend/worker`), and operational/QA scripts (`backend/scripts`)
- `docker/`: Nginx reverse proxy configurations (`nginx.prod.conf`, `nginx.staging.conf`, `nginx.ci.conf`)

---

## Quick Start (Recommended: Docker Local Stack)

If you have Docker Desktop / Docker Engine and Node.js 22+ installed:

```bash
git clone https://github.com/mokal2002/crescent-distrbuted-app.git
cd crescent-distrbuted-app
npm ci
cp .env.example .env.staging
# Edit .env.staging (set POSTGRES_USER=crescent_staging, POSTGRES_DB=crescent_staging,
# POSTGRES_PASSWORD, DATABASE_URL, AUTH_SECRET, TOTP_ENCRYPTION_KEY,
# TRUST_PROXY_HEADERS=true, CORS_ORIGIN=http://localhost:3001, NEXT_PUBLIC_APP_URL=http://localhost:3001)
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build
```

Then open **http://localhost:3001** in your browser and check **http://localhost:3001/api/health**.

---

## 1. Prerequisites

| Requirement | Minimum / Recommended | Verify Command |
|---|---|---|
| Operating System | Windows 10/11 (WSL2/Docker Desktop), macOS, or Linux | — |
| Node.js | 22.x LTS | `node -v` |
| npm | 10.x+ (bundled with Node.js 22) | `npm -v` |
| Docker Engine / Docker Desktop | Latest stable with BuildKit | `docker --version` |
| Docker Compose | v2+ (`docker compose`) | `docker compose version` |
| Git | 2.30+ | `git --version` |
| Hardware (recommended) | 8 GB+ RAM (16 GB comfortable for Docker builds), 10 GB+ free disk | — |

---

## 2. Service & Port Reference

### Docker Local Stack (`docker-compose.staging.yml`)

| Service | Container Name | Role | Host Port / Access |
|---|---|---|---|
| `proxy-staging` | `crescent-proxy-staging` | Nginx reverse proxy (`/` → Next.js, `/api/*` → NestJS) | `http://localhost:3001` (`3001:80`) |
| `app-staging` | `crescent-app-staging` | Next.js presentation server (zero DB access, zero API routes) | Internal `3000` only |
| `api-staging` | `crescent-api-staging` | NestJS authoritative REST API (`/api/v1/*`) | Internal `4000` only |
| `worker-staging` | `crescent-worker-staging` | Background `NotificationOutbox` & auto staff-offer worker | No listening port |
| `postgres-staging` | `crescent-postgres-staging` | PostgreSQL 16 database (`postgres_staging_data` volume) | `127.0.0.1:5434:5432` (localhost only) |

### Production Stack (`docker-compose.yml`)

Production uses `docker-compose.yml` with TLS certificates in `./docker/certs`, ports `80`/`443` on `proxy`, and **no** host port exposed on `postgres`. See [DEPLOYMENT.md](DEPLOYMENT.md) for production deployment.

---

## 3. First-Time Local Installation

1. **Clone the repository and enter the directory:**
   ```bash
   git clone https://github.com/mokal2002/crescent-distrbuted-app.git
   cd crescent-distrbuted-app
   ```

2. **Install workspace dependencies from the lockfile:**
   ```bash
   npm ci
   ```

3. **Create your local environment file:**
   - For the Docker local/staging stack:
     ```bash
     cp .env.example .env.staging
     ```
   - For native Node.js development (with Postgres in Docker):
     ```bash
     cp .env.example .env
     ```

4. **Configure local-only secrets and URLs:**
   Never commit `.env` or `.env.staging` to Git. Set distinct, local-only values:
   - **Database (`postgres` / `api` / `worker`):**
     - `POSTGRES_USER`, `POSTGRES_DB`, `CRESCENT_DB_PASSWORD` (or `POSTGRES_PASSWORD` for `postgres-staging`), and `DATABASE_URL`
     - In `docker-compose.staging.yml`, `api-staging` and `worker-staging` connect to `postgres-staging:5432` (`POSTGRES_USER=crescent_staging`, `POSTGRES_DB=crescent_staging`).
     - In native dev (`docker-compose.dev.yml`), PostgreSQL listens on `127.0.0.1:5433`.
   - **NestJS API (`api`):**
     - `AUTH_SECRET`: 32+ random characters (e.g., `openssl rand -base64 48`)
     - `TOTP_ENCRYPTION_KEY`: a **separate** 32+ random character key (must not reuse `AUTH_SECRET`)
     - `TOTP_ENFORCEMENT_MODE`: `"optional"` for local testing or `"required"` for production-like admin 2FA
     - `TRUST_PROXY_HEADERS`: `"true"` behind Nginx (`docker-compose.staging.yml`), `"false"` for direct native `next dev`
     - `CORS_ORIGIN`: `"http://localhost:3001,http://localhost:3002"` (Docker stack) or `"http://localhost:3000"` (native)
       - **Testing from a phone on the same Wi-Fi LAN (local/staging only):**
         1. Find your computer's active Wi-Fi IPv4 address on Windows (`ipconfig` under `Wireless LAN adapter Wi-Fi`, or `Get-NetIPAddress -AddressFamily IPv4`).
         2. Add that origin to your gitignored `.env.staging` file (never commit machine-specific LAN IP addresses):
            ```env
            CORS_ORIGIN=http://localhost:3001,http://localhost:3002,http://<your-lan-ipv4>:3002
            ```
         3. Recreate `api-staging` so the updated allowlist takes effect without resetting databases or volumes:
            ```bash
            docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --no-deps --force-recreate api-staging
            ```
   - **Next.js Frontend (`app`):**
     - `NEXT_PUBLIC_APP_URL`: `"http://localhost:3001"` (Docker stack) or `"http://localhost:3000"` (native)
     - `API_INTERNAL_URL`: `"http://api-staging:4000"` (Docker stack) or `"http://127.0.0.1:4000"` (native)
     - Next.js **never** receives `DATABASE_URL`, `AUTH_SECRET`, `TOTP_ENCRYPTION_KEY`, payment secrets, or SMTP passwords.
   - **Worker (`worker`):**
     - Uses `DATABASE_URL`, `OUTBOX_POLL_INTERVAL_MS="5000"`, `OUTBOX_BATCH_SIZE="25"`, and optional `ROUTING_PROVIDER_URL` / `SMTP_*`.

5. **Generate Prisma client (for local CLI/native tooling):**
   ```bash
   npx prisma generate
   ```

6. **Start PostgreSQL and apply Prisma migrations:**
   - Using the Docker local stack:
     ```bash
     docker compose -f docker-compose.staging.yml --env-file .env.staging up -d postgres-staging
     DATABASE_URL="postgresql://crescent_staging:<your-password>@127.0.0.1:5434/crescent_staging?schema=public" npx prisma migrate deploy
     ```
   - *(Optional)* Seed development data:
     ```bash
     DATABASE_URL="postgresql://crescent_staging:<your-password>@127.0.0.1:5434/crescent_staging?schema=public" npm run db:seed
     ```
   - *(Optional, dev/QA only)* Seed QA test accounts (requires `QA_SEED_PASSWORD` in your environment):
     ```bash
     node backend/scripts/qa-seed.mjs
     ```

---

## 4. Recommended Docker-Based Startup

The Docker local stack runs all five services (`postgres-staging`, `api-staging`, `worker-staging`, `app-staging`, `proxy-staging`) behind Nginx just like production, without requiring TLS certificates.

1. **Validate Compose configuration:**
   ```bash
   docker compose -f docker-compose.staging.yml --env-file .env.staging config --quiet
   ```

2. **Build images and start all services:**
   ```bash
   docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build
   ```

3. **Check container status & health:**
   ```bash
   docker compose -f docker-compose.staging.yml ps
   ```
   Wait until `postgres-staging`, `api-staging`, `worker-staging`, and `app-staging` report `healthy`.

4. **Check the API health endpoint:**
   ```bash
   curl http://localhost:3001/api/health
   ```
   Expected response: HTTP `200` with `service: "crescent-api"` and `database: "connected"`.

5. **Open Crescent in your browser:**
   Visit **http://localhost:3001**.

6. **View logs if needed:**
   ```bash
   docker compose -f docker-compose.staging.yml logs -f proxy-staging app-staging api-staging worker-staging
   ```

---

## 5. Local Development Without Docker for the Application

You can run Next.js, NestJS, and the Worker natively in separate terminals while keeping PostgreSQL in Docker.

> **Important Architecture Note:** Because Next.js is presentation-only and contains **zero** `/api/*` route handlers, browser requests to `/api/*` rely on Nginx routing to NestJS (`:4000`). If you run `npm run frontend:dev` (`:3000`) and `npm run api:dev` (`:4000`) directly without Nginx, SSR pages (`ssr-api.ts` → `API_INTERNAL_URL=http://127.0.0.1:4000`) will work, **but client-side `/api/*` requests from the browser to `:3000` will return `404`** unless you also run Nginx (e.g., `docker/nginx.ci.conf`, which listens on `:3000` and proxies `/api/*` to `127.0.0.1:4000` and `/` to `127.0.0.1:3001`, or use the Docker stack in Section 4 for full browser workflows).

1. **Terminal 1 — Start PostgreSQL in Docker (`127.0.0.1:5433`) and run migrations:**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres
   npx prisma migrate deploy
   npm run db:seed
   ```

2. **Terminal 2 — Build shared packages & start NestJS API (`:4000`):**
   ```bash
   npm run api:typecheck
   npm run api:dev
   ```

3. **Terminal 3 — Start the background worker:**
   ```bash
   npm run worker:notifications
   ```

4. **Terminal 4 — Start Next.js frontend (`:3000`, or `:3001` behind `docker/nginx.ci.conf`):**
   ```bash
   npm run frontend:dev
   ```

---

## 6. Running Crescent Locally Without Internet

Once `npm ci` and `docker compose ... build` have completed and images/packages are cached locally, Crescent's core platform runs without internet access.

### What Works Offline (Local Services & Cached Dependencies)
- Next.js presentation frontend (`app-staging`) and Nginx reverse proxy (`proxy-staging`)
- NestJS REST API (`api-staging`) and PostgreSQL (`postgres-staging`)
- Authentication, sessions, RBAC, and TOTP 2FA (using local authenticator apps)
- Customer, Provider, Staff, Admin, and Super Admin dashboards
- Service catalog, categories, provider availability, staff skills, bookings, and scheduling
- Local file uploads (`MEDIA_STORAGE_DRIVER="local"`)
- Background worker (`NotificationOutbox` and automatic staff offers)
- Local sandbox payments (`PAYMENT_GATEWAY="sandbox"` in non-production `NODE_ENV=development` / `test`; note `sandbox` is intentionally disabled in `NODE_ENV=production`)

### What Requires Internet (or Optional External Hosts)

| Integration | Behavior When Offline / Unconfigured |
|---|---|
| **Map tiles** (`NEXT_PUBLIC_MAP_TILE_URL`, default OpenStreetMap) | Interactive map tiles will not load offline; customers can still enter addresses and 6-digit PIN codes manually. |
| **Geocoding / Reverse Geocoding** (`GEOCODING_PROVIDER_URL`, default Nominatim) | Address search and coordinate-to-PIN lookup fail gracefully; UI falls back to manual address and PIN entry. |
| **Browser GPS** (`navigator.geolocation`) | Browser coordinates work on `localhost`, but converting coordinates to a street/PIN requires `GEOCODING_PROVIDER_URL` (falls back to manual PIN confirmation). |
| **Stripe / Razorpay** | Live Stripe API and `https://checkout.razorpay.com/v1/checkout.js` require internet. Use `PAYMENT_GATEWAY="sandbox"` in local development mode. |
| **SMTP Email** (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) | Optional. When unset in development, emails are logged to the server console without blocking workflows. |
| **Distance-Based Travel Routing** (`ROUTING_PROVIDER_URL`) | Optional. When unset or unreachable, scheduling and `staff-offers-worker` automatically fall back to the provider's configured fixed/fallback travel buffer. |
| **Error Monitoring** (`SENTRY_DSN`) | Optional. Disabled when unset. |

---

## 7. Daily Start and Stop Commands

- **Start the complete local application (preserves database data):**
  ```bash
  docker compose -f docker-compose.staging.yml --env-file .env.staging up -d
  ```
- **Check running containers:**
  ```bash
  docker compose -f docker-compose.staging.yml ps
  ```
- **View frontend logs:**
  ```bash
  docker compose -f docker-compose.staging.yml logs -f app-staging
  ```
- **View API logs:**
  ```bash
  docker compose -f docker-compose.staging.yml logs -f api-staging
  ```
- **View worker logs:**
  ```bash
  docker compose -f docker-compose.staging.yml logs -f worker-staging
  ```
- **Stop the application (preserves persistent PostgreSQL and upload volumes):**
  ```bash
  docker compose -f docker-compose.staging.yml down
  ```
  > **Warning:** Never run `docker compose down -v` for normal shutdown—`-v` deletes persistent database and upload volumes (`postgres_staging_data`, `staging_uploads`).
- **Restart the application:**
  ```bash
  docker compose -f docker-compose.staging.yml restart
  ```
- **Access PostgreSQL locally (via localhost-bound container/port):**
  ```bash
  docker exec -it crescent-postgres-staging psql -U crescent_staging -d crescent_staging
  ```

---

## 8. Database Migrations, Backup, Restore & Safe Test Resets

Never reset or delete your persistent development database during normal startup.

- **Apply new committed Prisma migrations:**
  ```bash
  npx prisma migrate deploy
  ```
- **Seed development data:**
  ```bash
  npm run db:seed
  ```
- **Back up the local database:**
  - Linux/macOS/Git Bash:
    ```bash
    bash backend/scripts/backup-db.sh
    ```
  - Windows PowerShell:
    ```powershell
    powershell -File backend/scripts/backup-db.ps1
    ```
- **Restore from a backup:**
  - Linux/macOS/Git Bash:
    ```bash
    bash backend/scripts/restore-db.sh <path-to-backup.sql>
    ```
  - Windows PowerShell:
    ```powershell
    powershell -File backend/scripts/restore-db.ps1 <path-to-backup.sql>
    ```
- **Resetting disposable test data:** Use a separate disposable database (e.g., `crescent_test`) for automated Jest runs (`npm run api:test`), or use `node backend/scripts/qa-reset.mjs` strictly against a disposable QA database—never against production or data you want to keep.

---

## 9. Troubleshooting

| Symptom | Likely Cause & Resolution |
|---|---|
| **Docker containers fail to start** | Run `docker compose -f docker-compose.staging.yml config --quiet` to check missing `.env.staging` variables, and inspect `docker compose -f docker-compose.staging.yml logs <service>`. |
| **Port already in use (`3001`, `5434`, `5433`, `4000`)** | Another local process or container is bound to that port. Stop the conflicting container/process or adjust the host port mapping in your local Compose override. |
| **Database connection fails** | Ensure `postgres-staging` (or `postgres`) is `healthy` (`docker ps`), and verify `DATABASE_URL` matches `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and port (`5432` inside Docker, `5434`/`5433` on `127.0.0.1`). |
| **API is unhealthy** | Check `docker compose -f docker-compose.staging.yml logs api-staging`. Common causes: unapplied migrations (`npx prisma migrate deploy`), `AUTH_SECRET` < 32 chars, missing `TOTP_ENCRYPTION_KEY`, or `TRUST_PROXY_HEADERS` not `"true"` in production mode. |
| **Frontend cannot reach NestJS** | Verify `API_INTERNAL_URL=http://api-staging:4000` (Docker) or `http://127.0.0.1:4000` (native), and ensure `api-staging` and `app-staging` are both on `crescent_frontend`. |
| **Worker is not processing notifications** | Check `docker compose -f docker-compose.staging.yml logs worker-staging`, ensure `postgres-staging` is healthy, and verify `/tmp/crescent-worker-heartbeat` is updating. |
| **Prisma migration fails** | Ensure the target database is running and reachable, and check `npx prisma migrate status`. |
| **Environment variables missing** | Confirm `.env.staging` (Docker) or `.env` (native) exists in the repo root and contains all required keys from `.env.example`. |
| **Docker image or npm package unavailable offline** | Run `npm ci` and `docker compose ... build` once while online so images and `node_modules` are cached locally. |
| **Map tiles or external services fail** | Expected when offline: manual address/PIN entry, local sandbox payments (in non-production), and fixed travel buffers continue working. |

---

## 10. Architecture & Security Notes

- **Next.js is presentation-only:** Zero API routes, zero Server Actions, zero database clients, zero payment/auth/SMTP secrets.
- **NestJS is the sole authoritative backend:** Owns all REST endpoints (`/api/v1/*`), session validation, RBAC, TOTP 2FA, bookings, payments, and PostgreSQL access.
- **Docker network isolation:** `app` and `proxy` attach only to `crescent_frontend` (no TCP path to PostgreSQL). `postgres` attaches only to `crescent_backend` (`internal: true` in production). `api` bridges `crescent_frontend` and `crescent_backend`. `worker` attaches to `crescent_backend` and `crescent_egress`. Do not weaken this network isolation.
- **Secret hygiene:** Never commit `.env`, `.env.staging`, or TLS private keys to Git.

---

## 11. Workspace Validation Commands

```bash
# Architecture Guard (Zero-Business-Logic Next.js)
npx tsx backend/scripts/architecture-guard.test.ts
npx tsx backend/scripts/architecture-guard.ts

# Backend API & Worker
npm run api:typecheck
npm run api:build
npm run worker:build
npm run api:test

# Frontend
npm run frontend:typecheck
npm run lint
npm run frontend:build
```

## Production & Staging Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for production TLS setup, safe production migrations, and operations.
