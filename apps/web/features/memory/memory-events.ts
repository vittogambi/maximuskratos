import type { DailyReflectionDto, LifeWeekReviewDto, RoutineSnapshotDto } from '@/lib/life/life-records-api';
import type { MemoryView, MemberIntelligenceView } from '@/lib/journey-api';
import { directionStatusLabel } from '@/lib/direction-ui';

export type MemoryEventCategory = 'reflections' | 'changes' | 'routine' | 'self';

export type MemoryEventKind =
  | 'REFLECTION'
  | 'WEEK_DECISION'
  | 'ADJUSTMENT_APPLIED'
  | 'ROUTINE_SNAPSHOT'
  | 'DIRECTION_VERSION'
  | 'TERRITORY_CUT'
  | 'OUTCOME_CHECK'
  | 'PLAN_CLOSED';

export type MemoryTimelineEvent = {
  key: string;
  kind: MemoryEventKind;
  category: MemoryEventCategory;
  /** Real civil date (YYYY-MM-DD) for grouping without UTC shift */
  civilDay: string;
  /** Real ISO timestamp for descending sort */
  timestamp: string;
  badge: string;
  badgeTone: 'gold' | 'muted';
  title: string;
  excerpt: string | null;
  meta: string | null;
  href: string | null;
  hrefLabel: string | null;
};

const TERRITORY_NAME: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  RELACIONES: 'Relaciones',
  FINANZAS: 'Finanzas',
  SALUD_FISICA: 'Salud física',
};

const DECISION_LABEL: Record<string, string> = {
  KEEP: 'Decidiste mantener lo que funciona',
  ADJUST_NEXT_WEEK: 'Decidiste adaptar tu próxima semana',
  ADJUST_ROUTINE: 'Decidiste revisar tu rutina habitual',
  NO_CHANGE: 'Cerraste la semana sin cambios por ahora',
};

function isoToCivilDay(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso.trim());
  if (m) return m[1];
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '1970-01-01';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

const MONTH_LABEL = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export function formatCivilMonthHeading(civilDay: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civilDay);
  if (!m) return civilDay;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const monthName = MONTH_LABEL[monthIdx] ?? m[2];
  return `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} de ${year}`;
}

export function formatCivilDayShort(civilDay: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civilDay);
  if (!m) return civilDay;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dt);
}

export function buildMemoryTimeline(input: {
  memory: MemoryView;
  intelligence: MemberIntelligenceView | null;
  reflections: DailyReflectionDto[];
  weekReviews: LifeWeekReviewDto[];
  routineSnapshots: RoutineSnapshotDto[];
}): MemoryTimelineEvent[] {
  const events: MemoryTimelineEvent[] = [];

  for (const ref of input.reflections) {
    if (!ref.note?.trim() && !ref.deepNote?.trim()) continue;
    const feelingLabel =
      ref.feeling === 'GOOD'
        ? 'Día bien vivido'
        : ref.feeling === 'NORMAL'
          ? 'Día normal'
          : ref.feeling === 'DIFFICULT'
            ? 'Día exigente'
            : 'Reflexión cotidiana';
    events.push({
      key: `ref:${ref.id}`,
      kind: 'REFLECTION',
      category: 'reflections',
      civilDay: isoToCivilDay(ref.day),
      timestamp: ref.updatedAt || `${ref.day}T12:00:00.000Z`,
      badge: feelingLabel,
      badgeTone: 'gold',
      title: 'Algo que quisiste recordar',
      excerpt: ref.note?.trim() || null,
      meta: ref.linkedTerritory && TERRITORY_NAME[ref.linkedTerritory]
        ? `Escrito por ti, ${TERRITORY_NAME[ref.linkedTerritory]}`
        : 'Escrito por ti',
      href: ref.linkedPlanId ? `/planes/${ref.linkedPlanId}` : '/semana?vista=vivida',
      hrefLabel: ref.linkedPlanId ? 'Ver plan vinculado' : 'Ver en Semana',
    });
  }

  for (const rev of input.weekReviews) {
    const applied = rev.appliedScope === 'NEXT_WEEK' || rev.appliedScope === 'ROUTINE';
    events.push({
      key: `rev:${rev.id}`,
      kind: applied ? 'ADJUSTMENT_APPLIED' : 'WEEK_DECISION',
      category: applied ? 'routine' : 'reflections',
      civilDay: isoToCivilDay(rev.savedAt),
      timestamp: rev.savedAt,
      badge: applied ? 'Ajuste aplicado' : 'Decisión semanal',
      badgeTone: applied ? 'gold' : 'muted',
      title: applied
        ? rev.appliedScope === 'NEXT_WEEK'
          ? 'Ajuste aplicado en tu próxima semana'
          : 'Ajuste aplicado en tu rutina'
        : (rev.decision && DECISION_LABEL[rev.decision]) || 'Revisaste tu semana',
      excerpt: rev.note?.trim() || null,
      meta: rev.adjustmentSummary?.trim() || (applied ? 'Confirmado en calendario.' : 'Decisión guardada sin alterar tu calendario.'),
      href: `/semana/revision?semana=${encodeURIComponent(rev.weekStart)}`,
      hrefLabel: 'Consultar revisión',
    });
  }

  const orderedSnaps = [...input.routineSnapshots].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  const canCompareRoutine = orderedSnaps.length >= 2;
  orderedSnaps.forEach((snap, idx) => {
    const isFoundation = snap.source === 'FOUNDATION_CONFIRMED';
    const versionNum = idx + 1;
    events.push({
      key: `snap:${snap.id}`,
      kind: 'ROUTINE_SNAPSHOT',
      category: 'routine',
      civilDay: isoToCivilDay(snap.capturedAt),
      timestamp: snap.capturedAt,
      badge: isFoundation ? 'Punto de partida' : `Versión ${versionNum} de rutina`,
      badgeTone: isFoundation ? 'gold' : 'muted',
      title: isFoundation ? 'Reconociste tu rutina habitual' : 'Actualizaste tu rutina habitual',
      excerpt: null,
      meta: `${snap.activityCount} ${snap.activityCount === 1 ? 'actividad reconocida' : 'actividades reconocidas'}`,
      href: canCompareRoutine ? '/memoria?vista=evolucion' : '/semana?vista=habitual',
      hrefLabel: canCompareRoutine ? 'Comparar versiones' : 'Consultar rutina',
    });
  });

  const dirHistory = input.memory.directionHistory ?? [];
  const currentRev = dirHistory.length ? Math.max(...dirHistory.map((row) => row.revision)) : null;
  for (const row of dirHistory) {
    if (!row.statement?.trim()) continue;
    const isCurrent = currentRev !== null && row.revision === currentRev;
    events.push({
      key: `dir:${row.id}`,
      kind: 'DIRECTION_VERSION',
      category: 'self',
      civilDay: isoToCivilDay(row.createdAt),
      timestamp: row.createdAt,
      badge: isCurrent ? 'Mi dirección vigente' : `Mi dirección, v${row.revision}`,
      badgeTone: isCurrent ? 'gold' : 'muted',
      title: isCurrent ? 'Le diste forma a tu dirección' : 'Guardaste una versión de tu dirección',
      excerpt: row.statement.trim(),
      meta: directionStatusLabel(row.mode ?? null),
      href: '/proposito',
      hrefLabel: 'Consultar dirección',
    });
  }

  for (const ev of input.intelligence?.outcomeHistory ?? []) {
    events.push({
      key: `out:${ev.id}`,
      kind: 'OUTCOME_CHECK',
      category: 'changes',
      civilDay: isoToCivilDay(ev.createdAt),
      timestamp: ev.createdAt,
      badge: 'Resultado comprobado',
      badgeTone: 'gold',
      title: ev.planTitle,
      excerpt: ev.text?.trim() && ev.text.trim() !== ev.planTitle ? ev.text.trim() : null,
      meta: ev.territory ? TERRITORY_NAME[ev.territory] ?? ev.territory : null,
      href: `/planes/${ev.planId}`,
      hrefLabel: 'Ver plan',
    });
  }

  for (const cut of input.intelligence?.territoryCuts ?? []) {
    const scope = TERRITORY_NAME[cut.territory] ?? cut.territory;
    const changed = cut.changes?.length ?? 0;
    events.push({
      key: `tcut:${cut.id}`,
      kind: 'TERRITORY_CUT',
      category: 'self',
      civilDay: isoToCivilDay(cut.createdAt),
      timestamp: cut.createdAt,
      badge: 'Actualización de ámbito',
      badgeTone: changed > 0 ? 'gold' : 'muted',
      title: `Actualizaste ${scope}`,
      excerpt:
        changed > 0
          ? `${changed} ${changed === 1 ? 'respuesta distinta' : 'respuestas distintas'} respecto a la lectura anterior.`
          : 'Sin cambios respecto a tus respuestas anteriores.',
      meta: scope,
      href: '/perfil',
      hrefLabel: 'Ver Perfil Maestro',
    });
  }

  for (const plan of input.memory.plans) {
    if (plan.stage !== 'CLOSED') continue;
    const ts = plan.closedAt ?? plan.achievedAt ?? null;
    if (!ts) continue;
    events.push({
      key: `plan:${plan.id}`,
      kind: 'PLAN_CLOSED',
      category: 'changes',
      civilDay: isoToCivilDay(ts),
      timestamp: ts,
      badge: plan.achievedAt ? 'Plan cerrado con logro' : 'Plan cerrado',
      badgeTone: plan.achievedAt ? 'gold' : 'muted',
      title: plan.title,
      excerpt: plan.learningNote?.trim() || null,
      meta: plan.closedReason ?? null,
      href: `/planes/${plan.id}`,
      hrefLabel: 'Ver historial del plan',
    });
  }

  // Descending by real instant, stable tie-breaker by key
  events.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.key.localeCompare(a.key));
  return events;
}
