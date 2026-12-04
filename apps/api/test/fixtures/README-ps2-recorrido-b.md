# Fixture PS2 recorrido B

Semana civil de referencia con reloj `MK_CLOCK_DAY=2026-11-11` (lunes de la semana `2026-11-09`).

## Cuenta con plan flexible

1. Registrar `ps2.b.<run>@fixtures.mk.invalid` con contraseña `Recorrido2026`.
2. `POST /api/v1/journey/plans` título `Plan PS2 verify`.
3. `POST .../actions` con `title`, `doneWhen`, `occasionsPerWeek: 3`, `minutesPerOccasion: 30` (sin `weekday`, flexible).
4. Activar con cuerpo de `plan-activation-body.ts` y `commandKey` único.

La acción queda **vigente** con **3 ocasiones flexibles** en la semana actual.

## Simular cambio de contrato (verificación)

`PATCH /api/v1/journey/actions/:actionId` con `{ title: '… (revisado)' }` u otro campo que altere `contractDigest` (título, `doneWhen`, minutos u horario).

Tras guardar el borrador con referencia, un `GET draft` debe marcar `draftReferences[].status = CHANGED`.

## Simular pausa

Pausar el plan (`POST .../pause` o `pausedAt` en acción según API vigente) o poner etapa del plan en pausa. La referencia debe pasar a `PAUSED` sin borrarse del payload hasta que la persona use «Quitar de mi semana».
