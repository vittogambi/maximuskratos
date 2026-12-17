# Motion e interacción nativa — Maximus Kratos (Human Mastery)

Fuente productiva de motion para el shell de miembros (`apps/web/styles/human-mastery.css` y `apps/web/components/ui/`).

## Tokens productivos

```css
--mk-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--mk-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--mk-dur-press: 100ms;
--mk-dur-state: 180ms;
--mk-dur-sheet: 210ms;
--mk-dur-metric: 320ms;
```

## Tabla de decisión por frecuencia

| Frecuencia | Superficie / Control | Política |
| --- | --- | --- |
| Muy alta | Cambio de día (`WeekDays`), cambio de fase (`JourneyMatrix`), cambio de pestaña (`BottomTabBar`) | **`0 ms`**. El estado cambia al instante sin transición que ralentice. |
| Táctil inmediata | `Button`, `ButtonLink`, `Card interactive` | `transform: scale(0.96)` (botones) o `scale(0.985)` (tarjetas) en `100 ms var(--mk-ease-out)` en `:active`. |
| Confirmación real | `ProgressRing` (`stroke-dashoffset`), aparición de `Toast` con `Deshacer` | `180–320 ms var(--mk-ease-out)`, solo tras respuesta confirmada del servidor cuando modifica persistencia. |
| Superpuestos | `BottomSheet`, menú `Más`, `ActionMenu` | `210 ms var(--mk-ease-drawer)` con `overscroll-behavior: contain`, soporte Escape y retorno de foco. |

## Reglas obligatorias

- Nunca usar `transition: all`; enumerar únicamente las propiedades animadas.
- Encapsular todo `:hover` en `@media (hover: hover) and (pointer: fine)` para evitar *sticky hover* táctil.
- Respetar `prefers-reduced-motion: reduce` anulando desplazamientos, escalados y transiciones de arco sin perder estado ni foco.
- No simular háptica inexistente en iOS Safari ni ocultar latencia de red con animaciones falsas.
