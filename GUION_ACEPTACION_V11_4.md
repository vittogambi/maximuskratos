# GUION DE ACEPTACIÓN HUMANA Y ACCESO MÓVIL PRIVADO — Maximus Kratos V11.4

**Evaluadores:** Vitto y Rafa
**Baseline visual congelada:** V11.3 (R01–R05 verificadas)
**Entorno local activo:** Web `http://127.0.0.1:3072` · API `http://127.0.0.1:4072` · DB aislada `127.0.0.1:5433/mk_life_phase3` · Reloj de pruebas `2026-12-07` (`MK_CLOCK_DAY=2026-12-07`).

> **Reglas:** Usar solo cuentas sintéticas (`vitto-v114@mk.test`, `rafa-v114@mk.test`). No ingresar datos íntimos ni ejecutar cobros/envíos reales. Registrar resultados por dispositivo, navegador, cuenta y HEAD. Playwright WebKit **NO sustituye** iPhone Safari ni Android Chrome reales.

---

## 1. Hoja de exploración libre (10 min — antes de la lista guiada)

Sin seguir instrucciones de botones ni menús, intentar completar de forma natural:
1. Crear una rutina inicial sin detallar todas las horas.
2. Registrar algo que hiciste ayer y escribir una reflexión de hoy.
3. Intentar organizar algo para mañana (sin registrar ejecución).
4. Crear un plan sencillo, activarlo y registrar dos sesiones.
5. Revisar tu semana y mirar *Mi recorrido*.

Anotar cualquier fricción, texto confuso o duda inmediata:
- Fricciones Vitto: `___________________________________________________________`
- Fricciones Rafa: `___________________________________________________________`

---

## 2. Receta segura de acceso HTTPS privado para teléfonos físicos (iPhone Safari y Android Chrome)

`127.0.0.1` en un teléfono apunta al propio teléfono, no al Mac. **No abrir túneles públicos ni exponer PostgreSQL (`5433`).**
Pasos que debe ejecutar y autorizar **Vitto** (operador):

1. **Mantener PostgreSQL cerrado a loopback:** confirmar que Postgres solo escucha en `127.0.0.1:5433` (jamás `0.0.0.0:5433`).
2. **Elegir acceso privado autenticado:** usar red privada tipo **Tailscale (`tailscale serve` con HTTPS privado dentro del tailnet de Vitto y Rafa)** o túnel HTTPS autenticado con Cloudflare Access privado (solo correos de Vitto y Rafa).
3. **Topología preferida (mismo origen vía proxy HTTPS privado):**
   - Exponer Web (`127.0.0.1:3072`) en `https://<HOST_PRIVADO>` y proxear `/api/v1/*` hacia `127.0.0.1:4072` (o compilar Web con `NEXT_PUBLIC_API_URL=https://<API_PRIVADA>` si son dos subdominios).
   - En la API local, configurar `CORS_ORIGINS="https://<HOST_PRIVADO>"` (origen exacto, sin `*`, manteniendo `credentials: true` y cookies `Secure`/`SameSite`).
4. **Probar en ambos teléfonos físicos:** iPhone Safari y Android Chrome con cuentas sintéticas, verificando teclado virtual, safe-area inferior, rotación, scroll vs pulsación sostenida (long-press) y editor alternativo.
5. **Cerrar el acceso privado** inmediatamente al finalizar la sesión (`tailscale serve reset`).

---

## 3. Casos guiados H01–H16 (corregidos V11.4)

| Caso | Ruta canónica | Acción | Resultado esperado | Estado (`PASS`/`FAIL`/`NOT RUN`/`BLOCKED`) |
|---|---|---|---|---|
| **H01** | `/register` → `/fundacion` | Alta sintética, descanso irregular, 2 actividades sin horario/duración. | Sin mención a 168 h; *«Puedes añadir o ajustar tus horarios cuando quieras.»*; cierre con *Sin duración indicada* (nunca `0 h`). | |
| **H02** | `/panel` | Registrar actividad espontánea de ayer y reflexión de hoy; recargar. | Fechas civiles y marcadores persisten; consultar semanas pasadas no proyecta rutina ni crea `ABSENT`. | |
| **H03** | `/panel`, `/semana`, `/planes/[id]` | Elegir mañana e intentar registrar ejecución o reflexión. | Solo planificación; ejecución y reflexión futuras bloqueadas en todos los accesos. | |
| **H04** | `/panel`, `/planes/[id]` (`320–390px`) | Cambiar a *Mes*, elegir otro día, volver a *Hoy*. | *Hoy* y selección distintos; `DIC 2026` compacto en móvil sin partirse. | |
| **H05** | `/semana` (`1280/1440px`) | Vista *Semana · Cuadrícula*, abrir **Marcadores** en cabecera, abrir/cerrar **Panel**, arrastrar y cancelar (`Escape`), luego confirmar. | Leyenda accesible arriba; cancelar = 0 escrituras; confirmar solo mueve esa fecha. | |
| **H06** | `/semana` (2 pestañas A y B) | A mueve sesión; B la mueve después a otra hora; A pulsa *Deshacer*. | Diálogo *Cambio posterior detectado* con horario vigente de B; B nunca se sobrescribe. | |
| **H07** | `/semana`, `/panel`, `/cuenta` (**iOS Safari + Android Chrome reales**) | Scroll normal, toque para editor accesible, pulsación sostenida + cancelación, rotación, teclado virtual y safe-area. | Scroll sin falsos arrastres; teclado no tapa campo ni botón; safe-area libre. *(Si falta algún dispositivo, marcar `NOT RUN` para ese dispositivo.)* | |
| **H08** | `/proposito` → `/disenar` → `/planes/[id]` | Borrador → activar → editar dirección → Pausar → Retomar → Cerrar con nota. | Transiciones reales; procedencia inmutable intacta; resultado separado de ejecución. | |
| **H09** | `/planes/[id]` + `/semana` | Registrar *Sesión 1* (`Parcial`) y *Sesión 2* (`Realizada`) el mismo día; editar *Sesión 2*; mover otra sesión planificada de esa acción en Semana y recargar. | Chips muestran identidad clara (`Sesión 1 · Lun 7 · Parcial`, `Sesión 2 · Lun 7 · Realizada`) sin inventar horarios; mover planificación conserva intactos los registros históricos y claves previas; marcadores coinciden entre Inicio, Semana y Plan. | |
| **H10** | `/diagnostico` → `/diagnostico/resultado` | Verificar barra sin contador redundante en pie; probar escala 1–5, selección única, múltiple, texto libre y excepciones admitidas; salir/volver. | Selección neutra inicial; recuperación fiel; `/diagnostico/resultado` muestra lo declarado sin inventar puntajes. | |
| **H11** | `/semana/revision` | Probar revisión con **0 planes**, luego con **1 plan activo** (guardar sin cambiar rutina), y finalmente con **2 planes activos + 1 actividad espontánea**. | Los 3 escenarios (0 / 1 / multi-plan) fluyen limpios en `01→04`; *Otras experiencias registradas* sin copy técnico; *Decisión guardada* sin alterar rutina. | |
| **H12** | `/semana/revision` → `/memoria` | Aplicar ajuste en `04 · Ajuste opcional` y abrir **`/memoria`** (*Mi recorrido*). | *Decisión guardada* ≠ *Ajuste aplicado*; `/memoria` muestra hechos reales con fecha civil correcta. | |
| **H13** | `/perfil`, `/proposito/hoja`, `/ikigai` | Revisar escultura original y 3 pilares; guardar IKIGAI y recuperarlo en ventana incógnito. | Escultura completa con transparencia y pilares interactivos; IKIGAI autenticado se recupera entre contextos. | |
| **H14** | `/cuenta`, `/cuenta/notificaciones` | Correo largo, campana `Escape`, logout desde `/memoria` y login con Cuenta B en el mismo navegador. | Correo envuelve limpio sin inventar nombre; 0 datos de Cuenta A visibles en Cuenta B. | |
| **H15** | `/memoria`, `/planes`, `/cuenta` | Simular sesión expirada / logout mientras hay carga en curso, cambiar de cuenta y pulsar el botón **Atrás** del navegador (incluyendo `bfcache` en móvil físico). | Respuestas tardías de Cuenta A no contaminan a B; botón *Atrás* y recarga no muestran pantallas privadas cacheadas; redirección limpia a `/login`. | |
| **H16** | Varias rutas (`320px` + escritorio) | Activar *Reducir movimiento* y navegar con teclado (`Tab`/`Enter`/`Escape`). | Sin desplazamientos animados; foco visible y restaurado; 0 desborde horizontal a `320px`. | |

---

## 4. Cierre de aceptación humana (no firmado por automatización)

- Dispositivos probados: `[ ] Desktop  [ ] iPhone Safari físico  [ ] Android Chrome físico`
- Firma Vitto: `______________________` · Fecha: `____/____/2026` · Resultado: `[ ] APROBADA  [ ] RECHAZADA`
- Firma Rafa: `______________________` · Fecha: `____/____/2026` · Resultado: `[ ] APROBADA  [ ] RECHAZADA`
