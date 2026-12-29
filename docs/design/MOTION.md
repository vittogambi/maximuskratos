# Motion e interacción nativa — Maximus Kratos (Human Mastery)

Fuente productiva de motion para el shell de miembros (`apps/web/styles/human-mastery.css` y `apps/web/components/ui/`).

## Tokens productivos

```css
--mk-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--mk-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--mk-dur-press: 100ms;
--mk-dur-hover: 140ms;
--mk-dur-state: 180ms;
--mk-dur-expand: 220ms;
--mk-dur-question: 200ms;
--mk-dur-sheet: 240ms;
--mk-dur-scene: 260ms;
--mk-dur-metric: 320ms;
--mk-stagger: 36ms;
```

## Tabla de decisión por frecuencia

| Frecuencia | Superficie / Control | Política |
| --- | --- | --- |
| Muy alta | Cambio de día (`WeekDays`), cambio de fase (`JourneyMatrix`), cambio de pestaña (`BottomTabBar`) | **`0 ms`**. El estado cambia al instante sin transición que ralentice. |
| Táctil inmediata | `Button`, `ButtonLink`, `Card interactive` | `transform: scale(0.96)` (botones) o `scale(0.985)` (tarjetas) en `100 ms var(--mk-ease-out)` en `:active`. |
| Confirmación real | `ProgressRing` (`stroke-dashoffset`), aparición de `Toast` con `Deshacer` | `180–320 ms var(--mk-ease-out)`, solo tras respuesta confirmada del servidor cuando modifica persistencia. |
| Superpuestos | `BottomSheet`, menú `Más`, `ActionMenu` | `240 ms var(--mk-ease-drawer)` con `overscroll-behavior: contain`, soporte Escape y retorno de foco. |
| Navegación de miembros y admin | Cambio de ruta en `AppShell` / `AdminShell` | El chrome (barra superior y pestañas) permanece estable desde el primer pintado. El contenido de la sección no se muestra hasta estar listo. En la primera carga entra una sola vez en ~240 ms de opacidad. En cambios posteriores se congela la pantalla actual, opaca, hasta que el destino está listo y entonces se sustituye. Si la carga supera ~900 ms, se muestra el estado de carga del destino. Las tarjetas no hacen reveal propio dentro del shell. El scroll de la ruta anterior se conserva durante la espera y pasa arriba al revelar el destino. |
| Paso a paso | Fundación (`DirectionalStage`), Diseñar | Solo opacidad breve (~120 ms). **Sin** `translate` en el contenedor del paso: debajo vive `actionDock` con `position: fixed` en móvil y un ancestro con `transform` rompe el anclaje al viewport. |

## Reglas obligatorias

- Nunca usar `transition: all`; enumerar únicamente las propiedades animadas.
- Encapsular todo `:hover` en `@media (hover: hover) and (pointer: fine)` para evitar *sticky hover* táctil.
- Respetar `prefers-reduced-motion: reduce` anulando desplazamientos, escalados y transiciones de arco sin perder estado ni foco.
- No simular háptica inexistente en iOS Safari ni ocultar latencia de red con animaciones falsas.
- No retrasar la lectura con fundidos largos de pantalla completa ni con una duración mínima de carga. La entrada de sección del shell usa ~240 ms solo en opacidad; el contenido se puede usar durante ese fundido. El movimiento del menú queda en el control que cambió.
- El cambio de modo en un `SegmentedControl` es inmediato. Las filas de `SelectionList` no se animan ni se escalan al desplazar la lista.
