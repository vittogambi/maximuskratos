# GUION DE ACEPTACIÓN HUMANA Y SANDBOX COMERCIAL — Maximus Kratos V11.3

**Evaluadores:** Vitto y Rafa
**Duración orientativa:** 30 a 45 minutos por evaluador
**Entorno local activo (build productivo RC):**
- Web: `http://127.0.0.1:3072` (`next start`)
- API: `http://127.0.0.1:4072` (`apps/api/dist/main.js`)
- Base aislada: `127.0.0.1:5433/mk_life_phase3`
- Reloj del entorno RC determinista: **`2026-12-07`** (hoy = lunes 7 dic, ayer = domingo 6 dic, mañana = martes 8 dic). Si se evalúa en instancia con reloj real, usar *hoy / ayer / mañana* civiles en `America/Santiago`.

> **Reglas obligatorias:**
> - Usar **cuentas sintéticas** (ej. `vitto-v113@mk.test`, `rafa-v113@mk.test`). No ingresar datos íntimos ni realizar pagos o envíos reales.
> - Clasificar cada caso como `PASS`, `FAIL`, `NOT RUN` o `BLOCKED`.
> - Playwright WebKit **no equivale** a iPhone Safari ni Android Chrome físicos; los casos móviles físicos deben ejecutarse en hardware real o quedar `NOT RUN`.

---

## 1. Acceso seguro desde teléfonos físicos (iPhone Safari y Android Chrome)

`127.0.0.1` en un teléfono apunta al propio teléfono, no al Mac. Para probar en hardware físico sin exponer la base ni debilitar seguridad:
1. **Nunca** abrir el puerto `5433` (PostgreSQL) a la LAN ni a internet; mantener Postgres escuchando solo en `127.0.0.1:5433`.
2. Usar un **túnel privado autenticado** autorizado por el operador (ej. Tailscale / túnel SSH / Cloudflare Access privado) o acceso LAN restringido con firewall local temporal **únicamente** a los puertos HTTP de Web y API.
3. Si se accede por IP LAN o dominio privado HTTPS (ej. `https://mk-rc.tailnet.ts.net`), compilar Web con `NEXT_PUBLIC_API_URL` apuntando al origen correcto de la API e incluir el origen exacto de Web en `CORS_ORIGINS` de la API (sin `*` y manteniendo `credentials: true`).
4. Cerrar el túnel o regla de firewall al terminar la sesión y usar solo cuentas sintéticas.

---

## 2. Encabezado de corrida humana

- Fecha: `____ / ____ / 2026` · Evaluador: `[ ] Vitto  [ ] Rafa`
- Dispositivo(s) y navegador(es): `__________________________________________`
- Cuentas sintéticas (A / B): `______________________ / ______________________`
- HEAD evaluado: `________________`

---

## 3. Casos de aceptación funcional y móvil (H01–H16)

| Caso | Ruta canónica | Acción | Resultado esperado | Observado | Estado |
|---|---|---|---|---|---|
| **H01 — Fundación sin 168 h** | `/register` → `/fundacion` | Alta sintética; revisar paso 1 (*Tu descanso*), elegir *Mi descanso es irregular*, 2 actividades *Sin horario ni duración por ahora*, confirmar rutina. | Mensaje natural *«Puedes añadir o ajustar tus horarios cuando quieras.»* sin 168 h. `Guardado` real. Cierre muestra actividades reconocidas y *Sin duración indicada* (nunca `0 h`). | | |
| **H02 — Pasado, hoy y no materialización** | `/panel` | Ir a *ayer*, registrar caminata espontánea; volver a *hoy*, guardar reflexión y recargar (`F5`). Consultar semana anterior. | Fechas civiles y marcadores persisten; consultar pasado no proyecta rutina ni materializa semanas vacías. | | |
| **H03 — Bloqueo de futuro** | `/panel`, `/semana`, `/planes/[id]` | Elegir *mañana* en Inicio, Semana y un plan activo; intentar registrar ejecución o reflexión. | Solo planificación permitida; ejecución y reflexión futuras bloqueadas en todos los accesos. | | |
| **H04 — Calendario mensual y compactación móvil** | `/panel`, `/planes/[id]` (`320–390px`) | Abrir *Mes*, cambiar fecha, abrir *Más*, volver a *Hoy*. | *Hoy* y fecha seleccionada diferenciados; en móvil estrecho aparece `DIC 2026` en una línea sin romperse. | | |
| **H05 — Cuadrícula 24 h y leyenda desde cabecera (R02)** | `/semana` (`1280/1440px`) | Abrir *Semana · Cuadrícula*. Pulsar **Marcadores** en la cabecera y probar **Panel** abierto/cerrado. Arrastrar sesión y cancelar con `Escape`; repetir y confirmar. | Botón *Marcadores* despliega los 7 símbolos arriba sin agregar fila fija; cancelar no escribe; confirmar solo mueve esa fecha. | | |
| **H06 — Conflicto atómico al deshacer** | `/semana` (2 pestañas A y B) | Misma cuenta en A y B: A mueve una sesión (aparece *Deshacer*). B mueve esa sesión a otra hora. A pulsa *Deshacer*. | Diálogo *«Cambio posterior detectado · No pudimos deshacer este movimiento.»* mostrando el horario vigente de B; B **nunca** se sobrescribe. | | |
| **H07 — Hardware físico iOS Safari y Android Chrome** | `/semana`, `/panel`, `/cuenta` (teléfonos reales) | Scroll vertical, toque en sesión para editor alternativo, pulsación sostenida (long-press) + cancelación, rotación, safe-area y teclado virtual en reflexión/nota. | Scroll no dispara falsos arrastres; teclado virtual no tapa el input ni el botón guardar; safe-area inferior despejada; `Escape`/cierre claros. | | |
| **H08 — Ciclo completo de plan** | `/proposito` → `/disenar` → `/planes/[id]` | Guardar dirección, crear borrador, retomarlo, activar, editar dirección, **Pausar**, comprobar Inicio/Semana, **Retomar**, **Cerrar el plan** con nota de aprendizaje. | Todas las transiciones reales funcionan; pausa no crea pendientes falsos; cierre conserva cita de origen inmutable, acciones, registros y aprendizaje; resultado sigue separado (*Resultado aún sin comprobar*). | | |
| **H09 — Dos ocurrencias mismo día (R01)** | `/planes/[id]` | En acción recurrente, registrar *Sesión 1* como *Parcial* hoy y *Sesión 2* como *Realizada* hoy. Abrir *Sesión 2*, editar y recargar. | Chips muestran identidad clara (*Sesión 1 · Lun 7 · Parcial*, *Sesión 2 · Lun 7 · Realizada*) sin inventar horarios; editar actualiza en sitio sin crear 3.ª ocurrencia. | | |
| **H10 — Diagnóstico: barra limpia (R03) y tipos reales** | `/diagnostico` → `/diagnostico/resultado` | Verificar barra (*Pregunta 1 de 5* / *0 de 5 respondidas*, sin contador redundante en el pie). Probar escala 1–5, selección única, selección múltiple, texto libre y excepciones admitidas (*No puedo responder ahora*). Salir, volver y revisar `/diagnostico/resultado`. | Selección inicial neutra; recuperación intacta; resultado fiel con anclas y *Lectura integral aún no disponible* (sin puntajes inventados). | | |
| **H11 — Revisión semanal 0 / 1 / multi-plan (R04)** | `/semana/revision` | Revisar con 0 planes y con 2 planes activos + 1 actividad espontánea. Guardar decisión sin cambiar actividades. | *01 · Lo que ocurrió* separa *Acciones de tus planes* de *Otras experiencias registradas* con copy limpio (sin jerga técnica); *Decisión guardada* sin tocar rutina. | | |
| **H12 — Ajuste opcional y Mi recorrido canónico** | `/semana/revision` → `/memoria` | Elegir *Adaptar la próxima semana*, aplicar ajuste en *04* y navegar a **`/memoria`** (*Mi recorrido*). | *Decisión guardada* ≠ *Ajuste aplicado*; `/memoria` muestra hechos reales con fecha civil correcta y sin duplicados. | | |
| **H13 — Perfil Maestro, escultura e IKIGAI** | `/perfil`, `/proposito/hoja`, `/ikigai` | Inspeccionar escultura de Human Mastery y los 3 pilares (*Espíritu*, *Mente*, *Cuerpo*). Guardar IKIGAI, abrir ventana incógnito, iniciar sesión y verificar recuperación. | Escultura completa con transparencia y pilares interactivos; IKIGAI autenticado se recupera entre contextos. | | |
| **H14 — Cuenta (R05), notificaciones y cambio de cuenta** | `/cuenta`, `/cuenta/notificaciones` | Probar con correo largo; abrir y cerrar campana; cerrar sesión desde `/memoria` y entrar con Cuenta B en el mismo navegador. | Correo largo envuelve limpio sin inventar nombre; logout desde `/memoria` redirige a `/login`; Cuenta B no ve ningún dato ni borrador de Cuenta A. | | |
| **H15 — Sesión expirada y botón Atrás** | `/memoria`, `/planes`, `/cuenta` | Simular expiración/limpieza de sesión o token vencido; intentar navegar y usar botón *Atrás* del navegador. | Solicitudes rechazadas con `401`, redirección limpia a `/login` sin mostrar datos privados cacheados de la cuenta anterior. | | |
| **H16 — Accesibilidad y reduced motion** | Varias rutas (`320px` + escritorio) | Activar *Reducir movimiento* del sistema operativo y navegar con teclado (`Tab`, `Enter`, `Escape`). | Sin transiciones de desplazamiento; foco visible y restaurado al cerrar hojas/diálogos; 0 desborde horizontal a `320px`. | | |

---

## 4. Checklist comercial Sandbox (pre-habilitación de pagos y notificaciones)

*(No ejecutar contra producción ni con tarjetas/contactos reales. Si estos servicios permanecerán apagados al lanzamiento bajo acceso anticipado, documentar formalmente su gating y aprobación en `RELEASE_DECISION.md`.)*

### Mercado Pago (Sandbox con credenciales de prueba autorizadas)
- [ ] **Firma webhook (`MP_WEBHOOK_SECRET`)**: webhook con firma válida aceptado (`200`); firma inválida o alterada rechazada (`401`/`403`).
- [ ] **Idempotencia y duplicados**: reenviar el mismo evento webhook 2 veces no duplica pagos ni crea suscripciones duplicadas (`billing_webhook_events`).
- [ ] **Eventos fuera de orden**: llegada tardía de un evento antiguo no revierte un estado más reciente confirmado.
- [ ] **Estados fallidos / cancelados / pendientes**: el entitlement no se eleva a `ACTIVE` ante pago rechazado, pendiente o cancelado.
- [ ] **Retorno de navegador ≠ pago confirmado**: volver a la URL de retorno tras checkout sin confirmación de webhook/API no otorga acceso pagado.

### Notificaciones (Sandbox con destinatarios sintéticos)
- [ ] **Consentimiento y preferencias**: respetar opt-in / opt-out guardado en `/cuenta/notificaciones`.
- [ ] **Horario de silencio (quiet hours)**: no despachar notificaciones durante la ventana de silencio configurada.
- [ ] **Deduplicación y reintentos**: un mismo recordatorio no se envía duplicado; un fallo transitorio registra estado en `notification_items` sin bloquear el worker.
- [ ] **Aislamiento de destinatarios**: únicamente cuentas/buzones sintéticos de prueba; cero envíos a correos reales.

---

## 5. Formato de reporte de defectos y cierre

Por cada fallo: **Gravedad (`P0`/`P1`/`P2`) · Ruta · Fecha seleccionada · Dispositivo/viewport · Cuenta sintética · Pasos · Esperado · Observado · Captura sin PII**.

- Firma Vitto: `______________________` · Decisión aceptación local: `[ ] APROBADA  [ ] RECHAZADA`
- Firma Rafa: `______________________` · Decisión aceptación local: `[ ] APROBADA  [ ] RECHAZADA`
