# Maximus Kratos

Aplicación web para que una persona registre su rutina, diseñe cambios y los siga en la semana. El ciclo de miembros cubre Fundación, Inicio, Semana, planes, diagnóstico, propósito e IKIGAI.

## Stack

- Web: Next.js 15 (App Router) y React 19, en `apps/web`.
- API: NestJS 11, en `apps/api`.
- Datos: PostgreSQL 16 y Prisma 6, en `packages/database`.
- Paquetes de dominio: `@mk/matrix-engine`, `@mk/experience-engine`, `@mk/ikigai-engine`.
- El monorepo usa npm workspaces. El arranque diario usa `concurrently`. No hace falta Turbo ni Nx.

## Requisitos locales

- Node 22. El archivo `.nvmrc` fija esa versión. En una terminal nueva, desde la raíz del repositorio, `nvm use` la selecciona. Si aún no está instalada, `nvm install` la descarga. No hace falta cambiar el Node global de la máquina.
- Docker Desktop, para el Postgres del `docker-compose.yml`.
- El contenedor publica PostgreSQL en `127.0.0.1:5433`.

La base de desarrollo diario ya existe y se llama `mk_life_phase3`. No crees otra base para trabajar. `npm run dev` no la vacía ni la vuelve a sembrar si ya tiene cuentas.

## Desarrollo

```bash
npm install
npm run setup:env
npm run dev
```

Eso abre:

- Web: http://localhost:3000
- API: http://localhost:4000
- Postgres: `127.0.0.1:5433`, base `mk_life_phase3`

El reloj de ese proceso es el día civil real de America/Santiago. Si el puerto 3000 o el 4000 está ocupado, el comando se detiene y nombra el proceso. No cambia de puerto.

Variables, sin secretos. Los valores locales salen de `.env.example` al correr `npm run setup:env`.

| Variable | Dónde | Qué indica |
| --- | --- | --- |
| `DATABASE_URL` | API y `packages/database` | Postgres local, puerto 5433, base `mk_life_phase3` |
| `MK_LIFE_SLICE` | API y web | `1` para el ciclo de vida en local |
| `MK_LIFE_DATABASE` | API y web | `mk_life_phase3` |
| `MK_LIFE_PROFILE` | API | `isolated` |
| `PORT` | API | `4000` |
| `CORS_ORIGINS` | API | `http://localhost:3000` |
| `WEB_URL` | API | `http://localhost:3000` |
| `JWT_ACCESS_SECRET` | API | Secreto local de firma. No se documenta el valor. |
| `JWT_REFRESH_SECRET` | API | Secreto local. No se documenta el valor. |
| `NEXT_PUBLIC_API_URL` | Web | `http://localhost:4000` |
| `NEXT_PUBLIC_SITE_URL` | Web | `http://localhost:3000` |

No definas `MK_CLOCK_DAY` ni `MK_WEEK_HOOK` en este entorno. La API se niega a arrancar si esos valores apuntan a `mk_life_phase3` o a `maximuskratos`.

## Desarrollo y pruebas

`npm run dev` es el único servidor de trabajo. Usa el reloj real y la base `mk_life_phase3`.

`npm run dev:audit` es otro proceso, para Playwright y revisión visual: web `3010`, API `4010`, base `mk_browser_audit`. No sustituye al desarrollo diario.

Las pruebas deterministas ponen `MK_CLOCK_DAY` en su propio proceso y en una base distinta (`mk_journey_it`, `mk_browser_audit` u otra base de suite). No deben dejar un servidor con ese reloj sobre `mk_life_phase3`.

## Comandos

```bash
npm run dev
npm run test
npm run build
npm run check:deadcode
npm run check:deps
```

No hay un comando único de lint. `npm run build` cubre la compilación de paquetes, API y web.

## Dónde mirar la aplicación

- Rutas, componentes y endpoints vigentes: `docs/ROUTE_MAP.md`.
- Dominios, fronteras y deuda conocida: `docs/ARCHITECTURE.md`.
- Reglas para quien modifica el código: `AGENTS.md`.
- Diseño de interfaz: `DESIGN.md`.
- Pendientes de producto V12.1: `DELTA_V12_1.md` y `GUIA_ACEPTACION_HUMANA_V12_1.md`.

`docs/ARCHITECTURE.md` y `docs/ROUTE_MAP.md` son la documentación vigente del código que corre. El resto de `docs/` (fases, producto antiguo, diseño, historial, filosofía, auditorías de copy y capturas) queda en el disco como material local. No entra en este repositorio ni sustituye al mapa de rutas.
