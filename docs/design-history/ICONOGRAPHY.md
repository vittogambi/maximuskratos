# Sistema iconográfico de Maximus Kratos

La identidad simbólica de Maximus Kratos proviene de su web pública y su Marco Central (`apps/web/lib/mk-system.ts`, `apps/web/lib/marco-central.ts` y `apps/web/components/icons/lucide/`). El registro centralizado `MkIcon` (`apps/web/components/ui/MkIcon.tsx`) gobierna su adopción en toda el área de miembros mediante tres niveles estrictos.

## Nivel 1 — Símbolos de marca y metodología (preservación estricta)

No deben sustituirse por aproximaciones genéricas de Lucide. Conservan sus trazos, siluetas y proporciones originales.

### Marca
- **Escudo Maximus Kratos**: `Logo` (`apps/web/public/brand/mk-mark.svg`).

### Pilares (capacidades internas)
Orden canónico: Espíritu → Mente → Cuerpo.

| Concepto | Símbolo original | Verbo | Archivo fuente |
| --- | --- | --- | --- |
| `pillar.espiritu` (Espíritu) | Llama (`LucideFlame`) | Orienta | `apps/web/components/icons/lucide/flame.tsx` |
| `pillar.mente` (Mente) | Cerebro (`LucideBrain`) | Diseña | `apps/web/components/icons/lucide/brain.tsx` |
| `pillar.cuerpo` (Cuerpo) | Músculo (`LucideMuscles`) | Materializa | `apps/web/components/icons/lucide/muscles.tsx` |

### Ámbitos (territorios de la vida)
Orden canónico: Mentalidad → Relaciones → Finanzas → Salud física.

| Concepto | Símbolo original | Archivo fuente |
| --- | --- | --- |
| `territory.mentalidad` (Mentalidad) | Escáner ocular (`LucideScanEye`) | `apps/web/components/icons/lucide/scan-eye.tsx` |
| `territory.relaciones` (Relaciones) | Apretón de manos (`LucideHandshake`) | `apps/web/components/icons/lucide/handshake.tsx` |
| `territory.finanzas` (Finanzas) | Billetera (`LucideWallet`) | `apps/web/components/icons/lucide/wallet.tsx` |
| `territory.salud_fisica` (Salud física) | Pulso cardíaco (`LucideHeartPulse`) | `apps/web/components/icons/lucide/heart-pulse.tsx` |

### Hoja de propósito (nueve componentes originales)

| # | Concepto | Componente | Símbolo original | Aporte | Archivo fuente |
| --- | --- | --- | --- | --- | --- |
| 01 | `purpose.heritage` | Nombre, apellido y linaje | Ancla (`LucideAnchor`) | Contexto | `apps/web/components/icons/lucide/anchor.tsx` |
| 02 | `purpose.vision` | Visión | Timón (`LucideHelm`) | Dirección | `apps/web/components/icons/lucide/helm.tsx` |
| 03 | `purpose.values` | Valores | Pilar clásico (`LucideColumns`) | Criterio | `apps/web/components/icons/lucide/columns.tsx` |
| 04 | `purpose.standards` | Estándares | Corona de laureles (`LucideLaurelWreath`) | Consistencia | `apps/web/components/icons/lucide/laurel-wreath.tsx` |
| 05 | `purpose.identity` | Identidad | Espada (`LucideSword`) | Coherencia | `apps/web/components/icons/lucide/sword.tsx` |
| 06 | `purpose.difficulties` | Dificultades | Sombra (`LucideShadow`) | Honestidad | `apps/web/components/icons/lucide/shadow.tsx` |
| 07 | `purpose.personality` | Factores de la personalidad | Cerebro (`LucideBrain`) | Temperamento | `apps/web/components/icons/lucide/brain.tsx` |
| 08 | `purpose.ikigai` | Ikigai | Tres círculos de Ikigai (`LucideIkigai`) | Propósito | `apps/web/components/icons/lucide/ikigai.tsx` |
| 09 | `purpose.footprint` | Huella Personal | Huella dactilar (`LucideFingerprint`) | Legado | `apps/web/components/icons/lucide/fingerprint.tsx` |

*Nota de correspondencia*: en `apps/web/lib/marco-central.ts`, el componente 05 (`Identidad`) registraba `rubik`; en la referencia visual original de la Hoja de propósito y en `MkIcon` (M11.4), `purpose.identity` utiliza `LucideSword` (espada). El contrato HDRP mantiene `difficulties` (Dificultades y recursos) conservando su capacidad vigente.

### Herramientas con símbolo metodológico propio
- `tool.direccion` (Dirección): `LucideHelm` (`components/icons/lucide/helm.tsx`).
- `tool.ikigai` (IKIGAI): `LucideIkigai` (`components/icons/lucide/ikigai.tsx`).

## Nivel 2 — Iconografía operativa (Lucide)

Controles de interfaz, acciones de CRUD, navegación, horarios, estados y herramientas sin símbolo metodológico propio (`tool.perfil`, `tool.planes`, `tool.semana`, `tool.recorrido`, `tool.disenar`, `tool.accion`, `tool.revision`, `tool.resultado`, `tool.aprendizaje`, `tool.idea`, `tool.exploracion`, `tool.estrategia`, `tool.dedicacion`, `tool.cuidado`).

## Nivel 3 — Iconografía específica de planes y enfoques

Símbolos de `lucide-react` elegidos por intención cuando una plantilla o enfoque no tiene símbolo metodológico propio (`plan.organizacion`, `plan.proteccion`, `plan.postergacion`, `plan.decisiones`, `plan.constancia`, `plan.entorno`, `plan.relaciones`, `plan.vinculos`, `plan.ahorro`, `plan.presupuesto`, `plan.descanso`, `plan.alimentacion`, `plan.movimiento`, `plan.retomar`).

## Reglas de uso

1. No mezclar color de identidad de pilares con colores semánticos de éxito (`--color-success`), error (`--color-error`), selección (`--mk-gold`) o advertencia (`--color-warning`).
2. Usar `MkIcon` con su `concept` semántico en todas las pantallas de miembros para garantizar trazabilidad y coherencia entre Inicio, Perfil Maestro, Hoja de propósito, Dirección, Planes, Biblioteca, Diseñar y Semana.
3. No reutilizar el mismo icono para conceptos distintos (por ejemplo, `tool.proposito` usa `BookOpen`, mientras `tool.aprendizaje` usa `Compass` y `tool.resultado` usa `Target`).
