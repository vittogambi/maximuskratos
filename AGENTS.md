# Cómo trabajar en Maximus Kratos

El workspace de desarrollo es `/Users/vittoriogambi/maximuskratos`, rama `life/foundation-progression`. El servidor diario es `npm run dev` con Node 22: web http://localhost:3000, API http://localhost:4000, base `mk_life_phase3`, reloj real de America/Santiago.

## Reglas

1. Trabaja solo en ese workspace. No abras los worktrees históricos ni crees otro.
2. Modifica la implementación que ya está montada. El mapa está en `docs/ROUTE_MAP.md`.
3. Antes de cambiar una pantalla, lee la fila correspondiente de `docs/ROUTE_MAP.md`.
4. Antes de crear un módulo, lee `docs/ARCHITECTURE.md`. Si el dominio ya existe, extiéndelo.
5. No dupliques un componente para evitar editar el vigente.
6. No crees versiones paralelas con nombres V2, V3, Old, New o Copy. Una variante temporal solo existe si el encargo la pide y tiene fecha de retiro.
7. No arranques otro servidor de desarrollo. Si 3000 o 4000 está ocupado, detente y dilo.
8. No cambies la base de `npm run dev`. Sigue siendo `mk_life_phase3`.
9. No alteres instrumentos, scoring, Matriz v2, contratos públicos ni datos históricos, salvo encargo explícito.
10. No toques staging ni producción, ni el túnel Railway.
11. Si el cambio se ve, pruébalo en http://localhost:3000. Móvil primero. Un test verde no acredita la pantalla.
12. Si cambia la implementación activa de una ruta, actualiza `docs/ROUTE_MAP.md` en el mismo cambio.
13. No agregues un informe nuevo en la raíz por cada tarea. El historial de fases no se amplía ahí.
14. Resuelve solo las decisiones técnicas reversibles. Pregunta si el cambio altera el significado del producto, borra datos o sale del entorno local.

## Dónde está cada cosa

El detalle de rutas está en `docs/ROUTE_MAP.md`. La separación de módulos está en `docs/ARCHITECTURE.md`. Esto solo dice dónde entrar:

- Fundación: la ruta en `apps/web/app/fundacion/` y las pantallas en `apps/web/features/foundation/`.
- Semana, rutina y sesión: `apps/web/app/(member)/semana/` y `apps/web/features/week/`.
- Planes y diseño: `apps/web/features/plans/` e `apps/api/src/journey/intervention/`.
- Inicio: `apps/web/features/home/`.
- Perfil: `apps/web/features/profile/`. Lee `GET /journey/intelligence`.
- Dirección: `apps/web/features/direction/`.
- Diagnóstico: `apps/web/features/diagnostic/`. IKIGAI: `apps/web/features/ikigai/`.
- Admin: `apps/web/features/admin/`. (Lab retirado definitivamente en `BETA-02A`; las tablas `Lab*` se conservan como historial.)
- Formularios compartidos: `apps/web/components/ui/`. El horario de una actividad vive en `apps/web/components/time/`.
- Copy de catálogo: `apps/api/src/journey/intervention/presentation-copy.ts`.
- Reglas de dominio que no se tocan desde una pantalla: `packages/matrix-engine` y `apps/api/src/journey/life/schedule.ts`.

`docs/phase-1/`, `docs/phase-2/`, los markdown `MK_*` de la raíz y los worktrees `maximuskratos-life-*` no son instrucciones activas. `docs/design/MOTION.md` y `docs/design/WIDGETS.md` acompañan a `DESIGN.md`. `docs/design/UX-WRITING.md` es la guía editorial activa. `ICONOGRAPHY.md` y los documentos de `docs/design-history/` no mandan el léxico del ciclo de miembros.

## Qué no contradice esto

- Matriz v2 permanece congelada: `.cursor/rules/matrix-v2-frozen.mdc`.
- La interfaz sigue `DESIGN.md`, `.cursor/rules/mk-ui-contract.mdc` y `.cursor/rules/mk-ui-architecture.mdc`.
- La voz de las respuestas y del copy visible sigue `.cursor/rules/voz-y-copy.mdc`.
- El ciclo de miembros usa Mentalidad, Finanzas, Relaciones y Salud física.

## Desarrollo y pruebas

`npm run dev` no define `MK_CLOCK_DAY`. La API no arranca si ese reloj, o `MK_WEEK_HOOK`, apunta a `mk_life_phase3` o a `maximuskratos`.

`npm run dev:audit` y las suites con día fijo usan otro proceso y otra base. No son una segunda aplicación de trabajo.

La persistencia de vida se prueba con `npm run test:life`. Usa la base local descartable `mk_life_test` y no escribe en `mk_life_phase3`.
