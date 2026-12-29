import type { DailyReflectionDto, LifeWeekReviewDto, RoutineSnapshotDto } from '@/lib/life/life-records-api';
import type { MemoryView, MemberIntelligenceView } from '@/lib/journey-api';
import type { IkigaiMemberSessionSummary } from '@/lib/ikigai-api';
import { directionStatusLabel } from '@/lib/direction-ui';
import { santiagoToday } from '@/lib/life/life-week';

export type MemoryEventCategory = 'reflections' | 'changes' | 'routine' | 'self';

export type MemoryEventKind =
  | 'REFLECTION'
  | 'WEEK_DECISION'
  | 'ADJUSTMENT_APPLIED'
  | 'ROUTINE_SNAPSHOT'
  | 'DIRECTION_VERSION'
  | 'TERRITORY_CUT'
  | 'OUTCOME_CHECK'
  | 'PLAN_CLOSED'
  | 'IKIGAI_COMPLETED';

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

const CIVIL_DAY = /^\d{4}-\d{2}-\d{2}$/;

function isCivilDay(value: string): boolean {
  if (!CIVIL_DAY.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/** Civil dates stay as written. Instants convert in America/Santiago. Invalid input yields null. */
export function isoToCivilDay(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  if (isCivilDay(value)) return value;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return santiagoToday(new Date(ms));
}

function compareTimeline(a: MemoryTimelineEvent, b: MemoryTimelineEvent): number {
  const day = b.civilDay.localeCompare(a.civilDay);
  if (day) return day;
  const aMs = Date.parse(a.timestamp);
  const bMs = Date.parse(b.timestamp);
  if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) return bMs - aMs;
  return b.key.localeCompare(a.key);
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

export function formatCivilDayLong(civilDay: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civilDay);
  if (!m) return civilDay;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dt);
}

function isCompletedIkigai(status: string): boolean {
  return status === 'COMPLETED' || status === 'FOLLOW_UP';
}

export function buildMemoryTimeline(input: {
  memory: MemoryView;
  intelligence: MemberIntelligenceView | null;
  reflections: DailyReflectionDto[];
  weekReviews: LifeWeekReviewDto[];
  routineSnapshots: RoutineSnapshotDto[];
  ikigaiSessions?: IkigaiMemberSessionSummary[];
}): MemoryTimelineEvent[] {
  const events: MemoryTimelineEvent[] = [];

  for (const ref of input.reflections) {
    if (!ref.note?.trim() && !ref.deepNote?.trim()) continue;
    const civilDay = isoToCivilDay(ref.day);
    if (!civilDay) continue;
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
      civilDay,
      timestamp: ref.updatedAt || ref.createdAt || civilDay,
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
    const civilDay = isoToCivilDay(rev.savedAt);
    if (!civilDay) continue;
    const applied = rev.appliedScope === 'NEXT_WEEK' || rev.appliedScope === 'ROUTINE';
    events.push({
      key: `rev:${rev.id}`,
      kind: applied ? 'ADJUSTMENT_APPLIED' : 'WEEK_DECISION',
      category: applied ? 'routine' : 'reflections',
      civilDay,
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

  const orderedSnaps = [...input.routineSnapshots].sort((a, b) => {
    const aMs = Date.parse(a.capturedAt);
    const bMs = Date.parse(b.capturedAt);
    if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) return aMs - bMs;
    return a.id.localeCompare(b.id);
  });
  const canCompareRoutine = orderedSnaps.length >= 2;
  orderedSnaps.forEach((snap, idx) => {
    const civilDay = isoToCivilDay(snap.capturedAt);
    if (!civilDay) return;
    const isFoundation = snap.source === 'FOUNDATION_CONFIRMED';
    const versionNum = idx + 1;
    const names = (snap.payload?.activities ?? [])
      .filter((row) => row.incorporation === 'INCORPORATED' && row.title?.trim())
      .map((row) => row.title.trim());
    events.push({
      key: `snap:${snap.id}`,
      kind: 'ROUTINE_SNAPSHOT',
      category: 'routine',
      civilDay,
      timestamp: snap.capturedAt,
      badge: isFoundation ? 'Punto de partida' : `Versión ${versionNum} de rutina`,
      badgeTone: isFoundation ? 'gold' : 'muted',
      title: isFoundation ? 'Tu primera rutina' : 'Actualizaste tu rutina habitual',
      excerpt: names.length > 0 ? names.join(', ') : null,
      meta: `${snap.activityCount} ${snap.activityCount === 1 ? 'actividad incorporada' : 'actividades incorporadas'}`,
      href: isFoundation || !canCompareRoutine ? '/semana?vista=habitual' : '/memoria?vista=historia&filtro=rutina',
      hrefLabel: isFoundation || !canCompareRoutine ? 'Ver rutina actual' : 'Comparar versiones',
    });
  });

  const dirHistory = input.memory.directionHistory ?? [];
  const currentRev = dirHistory.length ? Math.max(...dirHistory.map((row) => row.revision)) : null;
  for (const row of dirHistory) {
    if (!row.statement?.trim()) continue;
    const civilDay = isoToCivilDay(row.createdAt);
    if (!civilDay) continue;
    const isCurrent = currentRev !== null && row.revision === currentRev;
    events.push({
      key: `dir:${row.id}`,
      kind: 'DIRECTION_VERSION',
      category: 'self',
      civilDay,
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
    const civilDay = isoToCivilDay(ev.createdAt);
    if (!civilDay) continue;
    events.push({
      key: `out:${ev.id}`,
      kind: 'OUTCOME_CHECK',
      category: 'changes',
      civilDay,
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
    const civilDay = isoToCivilDay(cut.createdAt);
    if (!civilDay) continue;
    const scope = TERRITORY_NAME[cut.territory] ?? cut.territory;
    const changed = cut.changes?.length ?? 0;
    events.push({
      key: `tcut:${cut.id}`,
      kind: 'TERRITORY_CUT',
      category: 'self',
      civilDay,
      timestamp: cut.createdAt,
      badge: 'Actualización de ámbito',
      badgeTone: changed > 0 ? 'gold' : 'muted',
      title: `Actualizaste ${scope}`,
      excerpt:
        changed > 0
          ? `${changed} ${changed === 1 ? 'respuesta distinta' : 'respuestas distintas'} respecto a la lectura anterior.`
          : 'Sin cambios respecto a tus respuestas anteriores.',
      meta: scope,
      href: '/explorar',
      hrefLabel: 'Ir a Mi vida',
    });
  }

  for (const plan of input.memory.plans) {
    if (plan.stage !== 'CLOSED') continue;
    const ts = plan.closedAt ?? plan.achievedAt ?? null;
    const civilDay = isoToCivilDay(ts);
    if (!ts || !civilDay) continue;
    events.push({
      key: `plan:${plan.id}`,
      kind: 'PLAN_CLOSED',
      category: 'changes',
      civilDay,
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

  const seenIkigai = new Set<string>();
  for (const session of input.ikigaiSessions ?? []) {
    if (!isCompletedIkigai(session.status)) continue;
    const civilDay = isoToCivilDay(session.completedAt);
    if (!session.completedAt || !civilDay) continue;
    const key = `ikigai:${session.id}`;
    if (seenIkigai.has(key)) continue;
    seenIkigai.add(key);
    events.push({
      key,
      kind: 'IKIGAI_COMPLETED',
      category: 'self',
      civilDay,
      timestamp: session.completedAt,
      badge: 'IKIGAI',
      badgeTone: 'gold',
      title: 'Completaste tu exploración de IKIGAI',
      excerpt: null,
      meta: null,
      href: `/ikigai/s/${session.id}/resultado`,
      hrefLabel: 'Ver resultado',
    });
  }

  events.sort(compareTimeline);
  return events;
}
