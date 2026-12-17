# Diagnóstico empírico de rendimiento: `GET /api/v1/life/snapshot`

## 1. Entorno de medición

- **API**: NestJS compilado (`node dist/main.js`) en `http://127.0.0.1:4072`.
- **Base de datos**: Postgres 16 aislado en contenedor local `maximuskratos-postgres-1` (`127.0.0.1:5433/mk_life_phase3`). Sin contacto con staging ni producción.
- **Fixture representativo**: cuenta nueva confirmada con 6 actividades habituales (Descanso con 2 patrones nocturnos, Trabajo L–V 09:00–18:00, Gimnasio 3x/sem con 1 ancla, Comidas 7x/sem sin hora, Traslados 6 h/sem, Clase de piano 4 h/sem) y semana `2026-12-07` materializada (`REALIZED`, 22 ocurrencias totales, 13 con horario fijo, payload de `22.526 bytes`).
- **Script reproducible**: `scripts/measure-life-snapshot.mjs`.

## 2. Mediciones ANTES de la corrección (baseline `6a546de`)

| Operación / Métrica | Valor medido | Observación |
|---|---:|---|
| `POST /api/v1/life/weeks/open` | `20.054,00 ms` | Bloqueaba > 20 s al materializar y devolver el snapshot inicial |
| Primera carga (fría) `GET /life/snapshot` | `21.083,44 ms` | Payload `22.526 bytes` |
| Cargas posteriores `GET /life/snapshot` (n = 5) | min `19.457,98 ms` / **p50 `20.665,04 ms`** / **p95 `23.333,27 ms`** / avg `21.207,70 ms` | Sin mejora en caliente: 99,9 % CPU en dominio temporal |
| Primera carga `GET /life/template` | `1.576,16 ms` | Payload `4.330 bytes` |
| Paralelo `GET /life/template` + `GET /life/snapshot` | muro `21.564,85 ms` (`template`: `21.564,78 ms`, `snapshot`: `21.480,00 ms`) | `template` quedaba retenido 21,5 s esperando el hilo de Node.js y el lock de usuario |
| Suite API Postgres + dominio (73 pruebas) | `60.340 ms` | Una sola prueba (`life-persist.db.test.ts`) tardaba `20.547 ms` |

## 3. Cuello de botella identificado con certeza

El cuello de botella no era Postgres, la red ni la serialización JSON, sino el procesamiento de dominio dentro de `apps/api/src/journey/life/time.ts`:

1. `distributeActivity` invocaba `elapsedMinutes(...)` y `occupationPieces(...)` por cada ocurrencia con horario fijo.
2. Cada una invocaba `zonedCivilToUtc(...)` para inicio y fin (4 llamadas por ocurrencia).
3. `zonedCivilToUtc(...)` llamaba primero a `classifyWallClock(...)` (que ejecutaba `instantsForWallClock(...)`) y luego volvía a llamar a `instantsForWallClock(...)` por segunda vez (8 llamadas a `instantsForWallClock` por ocurrencia).
4. `instantsForWallClock(day, minutes, timeZone)` recorría los **1.440 minutos del día civil uno por uno**, instanciando `new Intl.DateTimeFormat('en-CA', ...)` y `new Intl.DateTimeFormat('en-US', ...)` en cada iteración.
5. Para 13 ocurrencias con horario: `13 x 8 x 1.440 x 2 ≈ 299.520` constructores de `Intl.DateTimeFormat` por cada petición `GET /life/snapshot`, monopolizando el event loop durante ~21 segundos mientras mantenía abierta la transacción Postgres y `pg_advisory_xact_lock`.

## 4. Corrección acotada y verificable (commit `4a3cf52`)

En `apps/api/src/journey/life/time.ts` (sin alterar ninguna firma, contrato ni resultado):

1. Caché por zona horaria para instancias de `Intl.DateTimeFormat` (`dateFormatters`, `clockFormatters`).
2. Caché acotada para `startOfCivilDay(day, timeZone)`.
3. Resolución O(1) en `instantsForWallClock`: obtiene los desplazamientos UTC vigentes en el día civil muestreando el intervalo `[start, end)` y evalúa directamente los candidatos exactos verificando `localDate` y `localClockMinutes`, preservando intactos días normales, minutos inexistentes (spring-forward) y minutos ambiguos (fall-back).
4. Eliminación de la llamada duplicada a `instantsForWallClock` dentro de `zonedCivilToUtc`.

### Prueba de equivalencia DST añadida

En `apps/api/test/life-domain.test.ts` se verificaron los **4.320 minutos** completos de tres días críticos en `America/Santiago`:
- `2026-09-06` (adelanto de hora: `00:00–00:59` `nonexistent`, resto `ok`).
- `2026-04-04` (atraso de hora: `23:00–23:59` `ambiguous`, resto `ok`).
- `2026-12-07` (día normal: los 1.440 minutos `ok`).

## 5. Mediciones DESPUÉS de la corrección (`4a3cf52`)

| Operación / Métrica | Antes | Después | Mejora |
|---|---:|---:|---:|
| `POST /api/v1/life/weeks/open` | `20.054,00 ms` | **`59,30 ms`** | **338x** |
| Primera carga (fría) `GET /life/snapshot` | `21.083,44 ms` | **`14,03 ms`** | **1.503x** |
| Cargas posteriores `GET /life/snapshot` (p50) | `20.665,04 ms` | **`13,84 ms`** | **1.493x** |
| Cargas posteriores `GET /life/snapshot` (p95) | `23.333,27 ms` | **`16,53 ms`** | **1.412x** |
| Primera carga `GET /life/template` | `1.576,16 ms` | **`12,33 ms`** | **128x** |
| Paralelo `template` + `snapshot` (muro) | `21.564,85 ms` | **`26,69 ms`** | **808x** |
| Payload `GET /life/snapshot` | `22.526 bytes` | `22.526 bytes` | Idéntico |
| Suite API Postgres + dominio (74 pruebas) | `60.340 ms` | **`3.470 ms`** | **17,4x** |

## 6. Hallazgos secundarios documentados (no tocados especulativamente)

Con `14 ms` de latencia total el cuello de botella dominante (`99,93 %`) está resuelto. Se dejan documentados dos márgenes menores (~6–12 ms) para una iteración futura de arquitectura si llegara a justificarse:

1. **Verificación duplicada de fundación**: `FoundationAccessGuard` consulta `user.findUnique` + `lifeFoundation.findUnique`, y `LifeService.assertFoundation` repite ambas consultas en cada `GET /life/snapshot` y `GET /life/template`.
2. **Serialización de lecturas paralelas**: `readSnapshot` y `readTemplate` toman `pg_advisory_xact_lock` exclusivo por usuario; cuando `SemanaApp` o `StartDashboard` disparan ambos endpoints juntos, el segundo espera al primero (`26,69 ms` de muro frente a `~14 ms` individual). Se mantuvo el lock por seguridad de invariantes en esta entrega.
