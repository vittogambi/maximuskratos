# Arquitectura vigente

Esto describe el código que corre con `npm run dev` en `/Users/vittoriogambi/maximuskratos`. La sección final dice qué todavía no está separado.

## Qué hay hoy

```text
apps/web        Next.js. Rutas delgadas en app/. Pantallas en components/.
apps/api        NestJS. Un módulo por área: auth, diagnostic, journey, ikigai, billing, admin, lab.
packages/database         Prisma, migraciones, seed.
packages/matrix-engine    Scoring de la Matriz. Congelado.
packages/experience-engine
packages/ikigai-engine
```

El navegador habla con la Web. La Web reescribe `/api/v1/*` al origen de `NEXT_PUBLIC_API_URL` cuando ese origen es local. La API lee y escribe Postgres solo por Prisma.

El ciclo de miembros no importa `@mk/matrix-engine`. El diagnóstico sí. Esa frontera ya existe y no se cruza para dibujar una pantalla.

## Dominios

**Identidad.** `AuthController` y `AuthService`. Cookie `mk_refresh` httpOnly. En desarrollo local, `sameSite=lax` y `secure` apagado. El access token vive en el cliente.

**Vida.** `apps/api/src/journey/life/`. Fundación, rutina, semana fechada, compatibilidad y reflejos. El flag `lifeSliceEnabled()` solo abre este dominio si la base local autorizada coincide con `MK_LIFE_DATABASE`. Producción queda cerrada. Staging exige un reconocimiento explícito y un host que no sea local.

**Planes.** `JourneyController` para el plan de la persona e `InterventionController` para el diseño por ámbito. Las plantillas salen de `intervention/registry.ts` y de `intervention/presentation-copy.ts`.

**Semana de planes.** `WeekPlanController` guarda la organización de acciones de un plan. No es la semana de vida.

**Diagnóstico.** `DiagnosticController` y `DiagnosticService`, más la Matriz. Preguntas, escalas y scoring no se reescriben desde la interfaz.

**Propósito.** Direcciones, síntesis y hoja. Datos en `DirectionVersion` y `PurposeRevision`. No es una sesión IKIGAI.

**IKIGAI.** Sesión propia, shell propio, motor `@mk/ikigai-engine`. No usa el shell del cuestionario ni el de miembros.

**Admin y Lab.** Lectura operativa y laboratorio metodológico. El Lab no es una pantalla de miembros.

## Rutina habitual y calendario concreto

La rutina habitual es la política de una actividad: días, hora y duración que la persona confirma en Fundación y puede editar después. Persiste en `LifeActivity` y `LifePolicyVersion`.

El calendario concreto es una semana con fechas. `LifeService` proyecta la rutina sobre esos días. Mientras la persona no prepara la semana, las filas son virtuales: mirarlas no crea ocurrencias. `LifeOccurrence` es la fila ya colocada, movida o cancelada, con `revision` para el CAS.

`WeekSurface` muestra esa proyección y esas ocurrencias. `CalendarScreen` muestra las acciones de los planes. Las dos conviven. No son dos copias del mismo calendario.

## PlanAction, LifeActivity y LifeOccurrence

`PlanAction` es el compromiso de un plan: qué cambiar, cuántas veces y cómo se considera hecho. Vive con `PersonalPlan`.

`LifeActivity` es algo de la vida de la persona: trabajo, comida, descanso, deseo. No pertenece a un plan por el hecho de existir.

`PlanActionActivityLink` une una acción con una actividad cuando el diseño lo pide. No convierte la acción en la actividad.

`LifeOccurrence` es una instancia fechada de una actividad. No es la acción ni el resultado del plan.

El resultado esperado está en el contrato del plan (`outcome contract`, criterio). El resultado observado está en `ActionRecord`, `PlanEvidence` y la evaluación de la revisión. Una proyección no es un registro.

## Contratos que comparten Fundación y Semana

El horario, los días y la duración de una actividad se describen una vez y las dos pantallas los leen. En el cliente, el modelo compartido está hoy en `apps/web/app/prototipos/vida/v4/` (`model.ts`, `time.ts`, `schedule-contract.ts`) y lo importan `FoundationV4App` y `SemanaApp`. En la API, la autoridad de persistencia está en `life/schedule.ts`, `life/time.ts` y `life/v4-contract.ts`.

Ese nombre `v4` y esa carpeta `prototipos` son deuda de lugar, no un segundo producto. El comportamiento que usan Fundación y Semana es el vigente.

## Diagnóstico, propósito e IKIGAI

El diagnóstico responde instrumentos y produce lecturas y el Perfil Maestro. No diseña la semana.

El propósito recoge una dirección personal y puede entregarle un punto de partida a DesignStudio. No ejecuta acciones.

IKIGAI es una exploración con sesión, borrador y resultado propios. Puede cruzarse con el propósito. No sustituye al calendario ni al plan.

## Aislamiento entre cuentas

`life-client.ts` guarda lecturas en vuelo con el id de cuenta y una generación de sesión. Cambiar de cuenta o confirmar la Fundación invalida ese caché.

`plans-cache.ts` solo reutiliza la lista si el `userId` coincide.

La API resuelve la cuenta desde el access token. Un id de otra cuenta en el cuerpo no autoriza la lectura. Las pruebas de esto están en `life-client-isolation.test.ts`, `plans-cache-isolation.test.ts` y `instrumentos-isolation.test.ts`.

## Reloj

`JourneyClock` usa el día civil de America/Santiago. `MK_CLOCK_DAY` solo existe para pruebas. `main.ts` no arranca si ese reloj, o `MK_WEEK_HOOK`, apunta a `mk_life_phase3` o a `maximuskratos`. Las suites HTTP de journey exigen la base `mk_journey_it`. `npm run dev:audit` usa `mk_browser_audit`.

## Fronteras protegidas

- No cambiar scoring, denominadores ni estados de la Matriz v2.
- No reescribir migraciones ya aplicadas.
- No mezclar shells: marketing en `PublicLayout`, miembros en `AppShell`, diagnóstico en `.dk-shell`, IKIGAI en su layout, admin en `AdminShell`.
- El CSS nuevo va en el módulo del componente, no en `apps/web/app/globals.css`.

## Deuda pendiente de consolidación

Esto sigue en el código. No está resuelto.

- Unos ochenta imports de producto apuntan a `apps/web/app/prototipos/`. Fundación y Semana dependen de archivos que viven junto a prototipos que la ruta `/prototipos` no muestra.
- Hay dos ciclos: `lib/journey-api.ts` con `lib/intervention-api.ts`, y `ClockField.tsx` con `TimeControls.tsx`.
- `FoundationScenes.tsx`, `WeekSurface.tsx` y `journey.service.ts` concentran demasiadas responsabilidades.
- Siguen montados `?legacy=1`, `/semana/acciones` y el organizador de `WeekPlan`. No se retiran hasta demostrar que la pantalla vigente cubre el mismo caso.
- `PlansScreen`, `PurposeScreen`, `ExcelProfile` y el formulario de plan que solo usaban los tests ya no están. El perfil vigente es `MasterProfileScreen`. La dirección vigente es `DirectionScreen`. El diseño de un plan es `DesignStudio`. `IkigaiCross` sigue porque el cruce vigente (`PurposeIkigaiCross`) no cubre el mismo editor.

## Objetivo, todavía no implementado

La ruta de Next.js sigue siendo delgada. El código de Fundación y de Semana deja de vivir bajo `app/prototipos/`. Los prototipos que no usa el producto quedan aislados. Los cálculos de tiempo tienen una autoridad en la API y un reflejo pequeño en el cliente. No se fusionan la rutina con la ocurrencia, ni la acción del plan con la sesión, ni la proyección con el registro.
