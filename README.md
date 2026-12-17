# Maximus Kratos

Web platform and REST API for user accounts and authentication.

Product docs are local (not in git). Map: `docs/README.md`.

- Phase 1 (current web, reference): `docs/phase-1/`
- Phase 2 (operating set, includes Phase 1.5): `docs/phase-2/` — start at `docs/phase-2/BASELINE.md`
- Philosophy (not backlog): `docs/philosophy/`
- Leftovers on disk: `_archive/`

## Stack

- **API** — NestJS, PostgreSQL, Prisma
- **Web** — Next.js (App Router)

## Local setup

**First time only:**

```bash
npm install
npm run setup:env
```

**Run everything (Postgres + API + Web):**

1. Start **Docker Desktop** and wait until it is running.
2. Then:

```bash
npm run dev
```

Opens:

- Web → http://localhost:3000  
- API → http://localhost:4000  
- Postgres → 127.0.0.1:5433, database `mk_life_phase3`

`npm run dev` uses the real America/Santiago clock and does not reseed `mk_life_phase3` when it already has accounts. Deterministic tests keep their own process and database. If port 3000 or 4000 is taken, the command stops and names the process. It does not switch ports.

**Run API and Web only** (if Postgres is already up):

```bash
npm run dev:api   # terminal 1
npm run dev:web   # terminal 2
```

### Local dev troubleshooting

| Symptom | Fix |
|---------|-----|
| `Cannot connect to the Docker daemon` | Open Docker Desktop, then `npm run dev` again |
| `User was denied access` / migrate fails | `DATABASE_URL` must use port **5433** and database `mk_life_phase3`. Run `npm run setup:env` |
| Port 3000 or 4000 is already in use | Stop the listed process. Do not point the app at another port |
| Web cannot reach API | `apps/web/.env.local` must have `NEXT_PUBLIC_API_URL=http://localhost:4000` (no trailing slash) |
| Login works in Swagger but not in browser | `CORS_ORIGINS=http://localhost:3000` in `apps/api/.env` |

| Endpoint | URL |
|----------|-----|
| Web | http://localhost:3000 |
| Landing | http://localhost:3000 (Home, Quiénes Somos, El Sistema, Eventos, Contacto) |
| Admin | http://localhost:3000/admin (rol `ADMIN`) |
| Health | http://localhost:4000/health |
| API docs | http://localhost:4000/api/v1/docs |

**Local admin** (created by `npm run dev` / `npm run db:seed`):

| Email | Password |
|-------|----------|
| `admin@maximus-kratos.local` | `ChangeMeAdmin123!` |

## Environment

**API** (`apps/api/.env`)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Local Docker Postgres: `postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3` |
| `MK_LIFE_SLICE` | `1` for the daily development database. The Life gate stays fail-closed for any other target |
| `MK_LIFE_DATABASE` | `mk_life_phase3` |
| `JWT_ACCESS_SECRET` | Access token signing secret (32+ chars) |
| `JWT_REFRESH_SECRET` | Reserved for future use |
| `CORS_ORIGINS` | Allowed web origins, comma-separated |
| `NODE_ENV` | `development` or `production` |
| `PORT` | API port (default 4000) |
| `WEB_URL` | Public web URL of this environment for password-reset links (e.g. `http://localhost:3000`) |
| `RESEND_API_KEY` | Optional — sends reset emails via Resend; without it, reset URL is logged |
| `RESEND_FROM` | Sender address for Resend (use `Maximus Kratos <contacto@maximus-kratos.com>` in prod; default onboarding@resend.dev) |

**Web** (`apps/web/.env.local`)

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | Public API base URL (no trailing slash) |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL for sitemap, robots, Open Graph, JSON-LD (no trailing slash). Production: `https://maximus-kratos.com` |

## Deployment (Railway)

Deploy from the **repository root**.

### PostgreSQL

Add a Postgres plugin in the same Railway project/environment.

### API

- **Build:** `npm install && npm run db:generate && npm run build -w @mk/database && npm run build -w @mk/api`
- **Start:** `npm run start:api` (runs migrations, then the API)
- **Health check:** `/health`

### Variables per service

**Postgres** — leave Railway defaults; do not copy URLs into other services.

**API service**

| Variable | Value |
|----------|--------|
| `DATABASE_URL` | **Reference** → Postgres → `DATABASE_URL` (private). If P1000 persists after volume reset, use Reference → `DATABASE_PUBLIC_URL` instead. |
| `JWT_ACCESS_SECRET` | Random string, 32+ characters |
| `NODE_ENV` | `production` |
| `CORS_ORIGINS` | Public Web URL of **this** environment, e.g. `https://web-production-xxxx.up.railway.app` (no trailing `/`) |
| `WEB_URL` | Same origin as `CORS_ORIGINS`. Password-reset CTAs use this URL. Staging must not point at production. |
| `APP_URL` | Optional alias of `WEB_URL` |

Do **not** put `NEXT_PUBLIC_*` on the API. You may keep `DATABASE_PUBLIC_URL` as an extra reference for the startup retry script, but Prisma needs a resolved URL via `DATABASE_URL` or `DATABASE_PUBLIC_URL` (see `scripts/resolve-database-url.sh`).

**Web service**

| Variable | Value |
|----------|--------|
| `NEXT_PUBLIC_API_URL` | Public API URL, e.g. `https://api-production-xxxx.up.railway.app` (no trailing `/`) |
| `NEXT_PUBLIC_SITE_URL` | `https://maximus-kratos.com` (canonical domain for SEO / sitemap / Open Graph; no trailing `/`) |
| `RAILPACK_CONFIG_FILE` | `railpack.web.json` (if Web was running the API start command) |

Do **not** put `DATABASE_URL`, `JWT_*`, or `CORS_*` on the Web service.

**Shared variables** — optional. For this project, per-service **references** to Postgres are enough; you do not need Project shared variables unless you want one `CORS_ORIGINS` edited in a single place.

| Symptom | Cause | Fix |
|---------|--------|-----|
| `P1000: Authentication failed` at `postgres.railway.internal` | Postgres **volume password** out of sync with env vars (common after volume swap or manual edits) | **Remove Postgres volume** → redeploy Postgres → re-add `DATABASE_URL` reference on API → redeploy API. Or set API `DATABASE_URL` = reference to Postgres `DATABASE_PUBLIC_URL` |
| `DATABASE_URL is not set` | API not linked to Postgres | Add reference as above |
| API crash loop on start | Migrations fail → container restarts | Fix DB connection, then redeploy |

**P1000 still after a reference?** The host in logs is correct; the password is wrong on disk. Wipe the Postgres volume (Settings → Danger) so Postgres re-inits with the current `POSTGRES_PASSWORD`, then link the API again.

### Web

- **Build:** `npm install && npm run build -w @mk/web`
- **Start:** `npm run start -w @mk/web`
- Set `NEXT_PUBLIC_API_URL` to the API public URL.

When API and web use different hostnames, set `CORS_ORIGINS` on the API to the exact web origin (`NODE_ENV=production` enables cross-site cookies).

## Project layout

```
apps/api/           REST API
apps/web/           Web app
packages/database/  Prisma schema and migrations
```
