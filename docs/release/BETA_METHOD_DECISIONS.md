# Decisiones metodológicas provisionales para Beta 1.0

Fecha: 23 dic 2026. Rama: `life/foundation-progression`.
Estado de autoridad: **propuestas provisionales de producto definidas por Vitto para la beta privada**, sujetas a **ratificación metodológica posterior de Rafa**. Ninguna decisión de este documento equivale a una aprobación metodológica definitiva ni autoriza a modificar Matriz v2 ni su scoring (`packages/matrix-engine`).

---

## DEC-01. IKIGAI

- **Referencia conceptual principal**: *Ikigai: Los secretos de Japón para una vida larga y feliz* (Héctor García y Francesc Miralles). Referencia complementaria: *El método Ikigai* (mismos autores).
- **Propósito en MK**: ayudar a descubrir aquello que aporta sentido, motivación y satisfacción a la vida cotidiana, y facilitar su transformación voluntaria en decisiones y acciones.
- **Dimensiones integradas conceptualmente**: motivación personal, disfrute cotidiano, capacidades y aprendizaje, contribución a otras personas, relaciones significativas, actividades que generan concentración y disfrute, continuidad entre pasado, presente y futuro, y sostenibilidad personal y económica.
- **Diagrama de cuatro círculos**: se conserva como herramienta visual complementaria de MK. No se presenta como modelo diagnóstico científicamente validado ni se atribuye como modelo original de los autores.
- **Conexiones representadas**: Pasión, Misión, Profesión, Vocación e IKIGAI como integración central.
- **Límites**:
  - La dimensión económica no es requisito para encontrar sentido personal; no se exige monetizar el propósito.
  - No se reproducen textos ni ejercicios literales de los libros; la experiencia y el lenguaje son propios de MK.
  - No se modifican preguntas canónicas, scoring, contratos de diagnóstico ni Matriz v2.
  - Si el cuestionario IKIGAI existente difiere en detalle de esta intención, se preserva el contenido histórico y se documentan únicamente las diferencias necesarias.

---

## DEC-02. Hoja de propósito

- Documento personal **editable y evolutivo** (`/proposito/hoja`), sin firma formal obligatoria ni certificado obligatorio.
- Se mantienen los **nueve componentes** existentes y los requisitos vigentes de completitud.
- Se conservan versiones históricas (`PurposeRevision`), dirección vigente (`DirectionVersion`) y edición/recuperación de borradores.
- No se sobrescriben históricos ni se crean sistemas paralelos de versionado.

---

## DEC-03. Alineación general

- El motor de cálculo existente permanece intacto.
- La exposición al miembro de la puntuación global «Alineación general» sobre 100 en `/diagnostico/resultado` (`DiagnosticStoredScreen.tsx`) se reserva hasta ratificación metodológica de su interpretación.
- La reserva se implementa en presentación de forma **reversible** (subpaquete `BETA-05C`), sin borrar datos ni modificar scoring.
- Se preservan los resultados y lecturas por ámbito ya aprobados. No se presentan resultados clínicos, diagnósticos médicos, porcentajes inventados ni interpretaciones sin fundamento.

---

## DEC-04. Conexión entre IKIGAI y el resto del producto (decisión funcional principal)

- IKIGAI forma parte del ecosistema de Maximus Kratos dentro de un **recorrido conceptual orientativo** (no secuencia obligatoria):
  `Autoconocimiento -> Perfil Maestro -> IKIGAI -> Mi dirección -> Diseñar un cambio -> Planes -> Semana -> Inicio -> Mi recorrido -> Reevaluación`.
- Al terminar IKIGAI, ofrecer únicamente cuando corresponda:
  1. Consultar mi resultado.
  2. Incorporar a mi dirección.
  3. Diseñar un cambio.
  4. Guardar para después.
- **Incorporar a mi dirección**:
  - Recuperar solo conclusiones expresadas realmente por la persona en IKIGAI.
  - Permitir seleccionar qué incorporar con vista previa editable, mostrando la dirección existente cuando pueda verse afectada, y exigiendo confirmación explícita.
  - Reutilizar contratos vigentes de dirección y propósito (distinción entre borrador y nueva versión), sin sobrescribir en silencio, sin alterar componentes de propósito no seleccionados, sin incorporar respuestas privadas en automático, evitando duplicados al repetir y conservando trazabilidad de origen donde el modelo lo permita.
  - Resultado de IKIGAI y dirección personal siguen siendo conceptos diferenciados.
- **Diseñar un cambio**: reutilizar el handoff y flujo de `/disenar` con una conclusión elegida como punto de partida editable. No crear planes activos en automático, no modificar planes existentes ni inventar acciones o estrategias.
- **Perfil Maestro**: mostrar acceso a IKIGAI y su estado real (`Sin comenzar`, `En curso`, `Completado`) y la conclusión seleccionada cuando exista autorización y persistencia real. Sin puntuación de IKIGAI.
- **Mi recorrido**: representar hitos persistidos disponibles (exploración IKIGAI completada, dirección personal actualizada, cambio diseñado con trazabilidad real), sin eventos ficticios ni duplicados.
- **Semana e Inicio**: la integración ocurre solo mediante planes y acciones diseñados explícitamente por la persona. IKIGAI nunca crea horarios, obligaciones ni actividades automáticas.
- **Alcance técnico (`BETA-05C`)**: reutilizar contratos y componentes existentes de IKIGAI, journey, direction, purpose y diseño. Sin IA generativa, servicios externos ni un segundo motor de interpretación. Priorizar el handoff voluntario mínimo, seguro y persistente; documentar cualquier ampliación estructural como evolución posterior.

---

## DEC-05. Diseñar y Revisión: clasificación de las 11 reglas de `DISENA_REDISENO.md` §12

Recuperadas de `DISENA_REDISENO.md` §12 y clasificadas para ratificación posterior de Rafa. Los parámetros, pesos, denominadores y contratos vigentes no se alteran en silencio.

| # | Regla (`DISENA_REDISENO.md` §12) | Ubicación | Clasificación Beta 1.0 | Tratamiento en Beta 1.0 |
| --- | --- | --- | --- | --- |
| 1 | Seis formas de trabajo y sus semillas (veces, minutos, textos de criterio) | `plan-design.ts`, `WORK_PATTERNS`, `patternSeeds` | **Recomendación editable** | Sugerencia inicial editable en el paso 4; nunca obliga a mantener el texto o frecuencia. |
| 2 | Pesos de recomendación: lectura elegida 2, tipo de cambio 1, hasta 3 sugerencias, explorar primero | `recommendStrategies` | **Regla metodológica** | Orden determinista transparente con motivo visible; pendiente de ratificación de Rafa. |
| 3 | Textos de los motivos de recomendación | `recommendStrategies` | **Regla metodológica** | Copy explicativo auditable; pendiente de ratificación de Rafa. |
| 4 | Umbral de plan exigente: más de 300 minutos o más de 3 acciones | `DEMANDING_WEEKLY_MINUTES` | **Recomendación editable** | Aviso de carga sin bloqueo adicional; la persona confirma si cabe en su semana. |
| 5 | Máximo de 6 acciones y de 1680 minutos por semana | `MAX_ACTIONS`, `MAX_PLAN_ACTIONS` | **Regla de integridad** | Tope técnico para evitar planes inmanejables o desbordes de contrato; revisable. |
| 6 | Marca de conversación difícil sembrada en la conversación de Relaciones | `patternSeeds('CONVERSATION')` | **Regla de cuidado** | Activa la aclaración de viabilidad en Relaciones; se mantiene intacta. |
| 7 | La elección de plan se deriva de las acciones y no se bloquea si no coincide con la propuesta | `planActionReview`, `followsProposal` | **Recomendación editable** | La propuesta guía pero no restringe la decisión explícita de la persona. |
| 8 | Antes de la fecha de revisión se pueden ajustar acciones sueltas | `InterventionReviewDecision` | **Regla metodológica** | Permite ajuste incremental sin esperar al cierre del horizonte; pendiente de ratificación. |
| 9 | Reprogramar hasta 12 semanas, la pantalla ofrece 8 | `action-review.ts`, `weekOptions` | **Regla de integridad** | Acota la ventana operativa de reprogramación sin perder consistencia de calendario. |
| 10 | Al reemplazar o renombrar una acción de plantilla se pregunta si el indicador de resultado sigue sirviendo, y no se cambia | `confirmActionReview` | **Regla metodológica** | Protege la validez del indicador sin mutarlo en automático; pendiente de ratificación. |
| 11 | Retirar exige un motivo de al menos 3 caracteres | `planActionReview` | **Regla de integridad** | Garantiza trazabilidad mínima del descarte en memoria y revisión. |

Reglas de integridad, cuidado y seguridad ya existentes (`restrictions.ts`, ventana de acciones, no reescritura de historia, separación ejecución/resultado, idempotencia) permanecen sin cambios.

---

## DEC-06. Perfil Maestro

- Título principal: **Perfil Maestro**.
- Empieza a construirse desde Fundación y se enriquece progresivamente con la información real disponible: Fundación, rutina habitual, exploración de ámbitos, cuestionario, resultados autorizados, dirección personal, propósito, IKIGAI, planes, historial y reevaluaciones.
- Diferenciar siempre entre **información declarada**, **información calculada** y **acciones registradas**.
- Una cuenta sin cuestionario completado sigue mostrando información útil de su rutina y planes. Nunca presentar datos inexistentes ni incompletitud como resultado negativo.
- Se preservan las acciones contextuales existentes de D01 y D02 (`docs/product/M10-PRODUCT-DECISIONS.md`) en cuanto sean compatibles con esta dirección; sujetas a ratificación posterior de Rafa.
