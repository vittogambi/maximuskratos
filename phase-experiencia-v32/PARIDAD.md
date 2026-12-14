# Paridad de contratos y continuidad metodológica (V3.2)

## 1. Fuente única de verdad del dominio temporal

V3.2 mantiene intactos todos los cálculos canónicos sin duplicar fórmulas en la interfaz:

- `analyzeWeek`, `weekLoadMinutes`, `remainingMinutes`, `excessMinutes` (`apps/web/app/prototipos/vida/v4/time.ts`).
- `scheduleContribution`, `sleepNightIssues`, `sleepClockOverlap` (`apps/web/app/prototipos/vida/v4/schedule-contract.ts`).
- `projectAgenda` (`apps/web/app/prototipos/vida/v4/agenda.ts`).
- `overlayWeek`, `draftSnapshot`, `weekSessions`, `clockAfter` (`apps/web/lib/life-overlay.ts`).

Las cuatro modalidades temporales permanecen estrictamente diferenciadas:

| Modalidad | Representación en Fundación | Representación en Semana e Inicio | Regla preservada |
|---|---|---|---|
| `clock` | Bloques con hora fija (uno o varios patrones) | Bloques con franja horaria en lista y cuadrícula | Sin convertir en estimado; suma declarada separada de unión ocupada |
| `day-open` (`duration`) | Días específicos con duración sin hora fija | Tarjetas «Sin hora hoy» con acción `Poner hora` | No ocupa franja fija hasta asignar hora |
| `week-count` (`weekly_count`) | Frecuencia semanal + duración por sesión | Sesiones por distribuir en la semana (`Organizar`) | Contadores explícitos de sesiones, nunca mezclados con actividades |
| `week-hours` (`weekly_hours`) | Total de horas semanales flexibles | Bloque de duración semanal flexible sin `Poner hora` | Nunca se fabrica en ocurrencias ni horarios ficticios |

## 2. Metodología de Maximus Kratos preservada

- **168 horas como referencia temporal**, no como calificación de rendimiento.
- **Tiempo sin describir** nunca presentado como tiempo libre garantizado.
- **Actividades planificadas** estrictamente separadas de actividades realizadas: al colapsar bloques anteriores a la hora actual en Inicio se etiquetan como «actividades anteriores, X h planificadas», nunca como completadas.
- **Deseos e indicadores** diferenciados de las actividades habituales incorporadas (`ASPIRATIONAL` y `role: 'metric'`).
- **Sin métricas inventadas** de bienestar, equilibrio, productividad o progreso.

## 3. Política de nomenclatura sin alterar contratos

`presentActivityName` (y `labelOf` en `WeekSurface`) aplica etiquetas sustantivas consistentes en toda la interfaz (`Descanso`, `Trabajo`, `Estudios`, `Comidas`, `Traslados`, `Hogar`, `Familia`, `Tiempo personal`) exclusivamente en capa de presentación. Los identificadores internos (`sleep`, `work`, `eat`, `commute`, `home`, `family`, `leisure`) y `catalogKey` del servidor permanecen sin cambios.

## 4. Evolución futura de los cuatro ámbitos (`territory: null`)

El modelo de Fundación conserva `territory: null` para todas las actividades creadas durante el mapeo inicial. En esta entrega no se introduce ningún paso extra ni clasificación inferida por Mentalidad, Finanzas, Relaciones o Salud física.

### Diseño propuesto para integración posterior (fuera de alcance en V3.2)

1. Mantener Fundación libre de asignación obligatoria de ámbitos para no añadir fricción al mapeo de 168 horas.
2. Cuando la persona avance a Conocerme mejor, Dirección o Planes, permitir asociar opcionalmente un `territory` (`MENTALIDAD | FINANZAS | RELACIONES | SALUD_FISICA`) sobre `LifePolicyVersion` existente (campo ya soportado en el esquema backend `TERRITORIES`).
3. En `distributeActivity`, el indicador `territoryCoverage` (`none | partial | complete`) ya existe en `apps/api/src/journey/life/distribution.ts`; una futura vista de Análisis por ámbitos solo debería activarse cuando `territoryCoverage !== 'none'`, mostrando explícitamente las horas sin asignar (`unscopedReserved`) sin inventar correspondencias por categoría.
