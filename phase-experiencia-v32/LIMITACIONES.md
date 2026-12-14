# Limitaciones explícitas y riesgos abiertos (V3.2)

## 1. No verificable en este entorno local

1. **Dispositivos físicos iOS y Android**: la verificación táctil, safe areas con barra de gestos física y comportamiento real del teclado virtual (iOS Safari y Chrome Android) se evaluó en Chromium y WebKit headless con viewports `320`, `390 x 844` y `390 x 460`, no sobre hardware físico.
2. **Lectores de pantalla físicos (VoiceOver / TalkBack / NVDA)**: se verificaron roles ARIA, `aria-label`, `aria-pressed`, `role="alert"`, foco de teclado y orden del DOM, pero no se realizó una sesión presencial con síntesis de voz nativa.
3. **Pruebas con personas reales**: no se ha ejecutado todavía la sesión de aceptación humana con usuarios nuevos. Se entrega el guion reproducible en `GUION_ACEPTACION_HUMANA.md` sin declarar aceptación ni inventar métricas de satisfacción.

## 2. Tramos intencionalmente pendientes (por mandato)

1. **Activación del candidato V3.2 en `/fundacion` real**: la ruta activa de miembros conserva el flujo 3.5D intacto hasta aprobación humana. El adaptador `foundation-adapter.ts` está probado unitariamente contra `DraftPayload` y `FoundationDraftSaver`, pero el tramo extremo a extremo de la UI V3.2 escribiendo directamente en `/fundacion` se probará al activar la bandera de integración.
2. **Fases C y D (ejecución real y prioridades persistidas)**: fuera de alcance. Las actividades anteriores a la hora actual siguen siendo estrictamente planificadas, nunca marcadas como realizadas.
3. **Clasificación de actividades por los 4 ámbitos**: el modelo de Fundación mantiene `territory: null`; la integración posterior queda documentada en `PARIDAD.md`.

## 3. Detalles técnicos secundarios observados

1. **Dos consultas repetidas de verificación en `GET /life/snapshot` y lock de lectura**: con el cuello de botella principal resuelto (`21.083 ms` → `14,03 ms`), queda un margen menor (~6–12 ms) por repetir `user.findUnique` + `lifeFoundation.findUnique` en `FoundationAccessGuard` y `LifeService.assertFoundation`, y por serializar `readTemplate` + `readSnapshot` bajo `pg_advisory_xact_lock`. No se tocó para mantener la corrección acotada y sin riesgo de concurrencia.
2. **Scroll interno en `SessionEditor` en escritorio si el selector de hora está expandido junto a una advertencia**: en `1440 x 900`, el aviso completo de solapamiento, los accesos rápidos, los selectores 24 h y el selector de días son visibles sin recorte; las filas 2 y 3 de la tabla de impacto quedan al borde inferior del scroll interno del diálogo (`BottomSheet` `max-height: 40rem`) mientras el CTA permanece fijo y visible debajo. En móvil (`390 x 844`), las tres filas de impacto y el aviso caben completos sin desplazamiento.
3. **Pruebas heredadas en `e2e/life-phase3.spec.ts`**: las pruebas 1 y 2 de ese archivo pre-3.5D buscan el titular histórico «Todo cambio necesita un lugar» reemplazado en 3.5D por «¿Cómo es tu semana?». Las pruebas 3, 4 y 5 (admin, redirección `/vida` → `/semana`, sesión expirada) pasaron en verde y el ciclo completo real quedó cubierto por `e2e/life-v32-real-postgres.spec.ts`.
