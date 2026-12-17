---
name: mk-ui-surface
description: Audit or fix an MK web screen against its shell and DESIGN.md (Human Mastery). Use when a page drifts from its surface, type, tokens, or mobile behavior. Do not use for API-only work or methodology changes.
---

# Superficie UI (Human Mastery)

1. Nombra la superficie: marketing, miembros, cuestionario, IKIGAI independiente o admin. Acceso (`/login`, `/register`, recuperación) no es ninguna de esas.
2. Lee `DESIGN.md`, `docs/design/MOTION.md`, `docs/design/WIDGETS.md` y `.cursor/rules/mk-ui-architecture.mdc`.
3. En miembros (`data-mk-surface="member"`), usa los tokens productivos de `apps/web/styles/human-mastery.css`, primitivas de `apps/web/components/ui/` y widgets de `apps/web/components/widgets/`. Las pantallas están en `apps/web/features/`. No agregues clases nuevas a `apps/web/app/globals.css`.
4. Comprueba en navegador real (Chromium 320–1440 + WebKit móvil): contraste WCAG AA real, `:hover` encapsulado en `@media (hover: hover) and (pointer: fine)`, `0 ms` en navegación repetida, `prefers-reduced-motion`, ausencia de tarjetas anidadas y cero pérdida de contratos funcionales.

Marketing usa `PublicLayout`. Miembros usan `AppShell` (Human Mastery). El cuestionario usa `.dk-shell`. IKIGAI usa `IkigaiShell`. Admin usa `AdminShell` (sin Lab). No mezcles shells ni metas motion de marketing en áreas operativas.

No cambies metodología, acceso, sesiones, cálculos ni persistencia salvo encargo explícito. No reescribas preguntas del cuestionario como copy de interfaz.
