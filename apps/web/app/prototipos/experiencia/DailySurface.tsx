'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calendar, Compass, House, LayoutGrid, Map as MapIcon, Target } from 'lucide-react';
import { BottomTabBar } from '@/components/app-shell/BottomTabBar';
import { MemberSideNav } from '@/components/app-shell/MemberSideNav';
import { WeekSurface, type Period, type Presentation } from '@/components/life/WeekSurface';
import { SessionEditor, type DayPreview, type OverlapNotice } from '@/components/life/SessionEditor';
import { projectAgenda, type AgendaRow } from '@/app/prototipos/vida/v4/agenda';
import type { Activity } from '@/app/prototipos/vida/v4/model';
import { parseClock, remainingMinutes, scheduleContribution } from '@/app/prototipos/vida/v4/time';
import { clockAfter, type WeekSession } from '@/lib/life-overlay';
import { addIsoDays, mondayOf, weekdayFromIso } from '@/lib/life-week';
import {
  applySessionOp,
  lifePhase,
  prepareWeek,
  projectLife,
  reportLife,
  sessionActions,
  type LifeRecord,
  type ProtoOccurrence,
} from './prototype-life';
import { presentActivityName, presentNameByRaw, type Draft } from './experience-model';
import { HomeDashboard } from './components/HomeDashboard';
import styles from './Experience.module.css';

const EXTERNAL = 'Sale del prototipo hacia la aplicación.';

const TABS = [
  { href: '/panel', label: 'Inicio', icon: House },
  { href: '/semana', label: 'Semana', icon: Calendar },
  { href: '/planes', label: 'Planes', icon: LayoutGrid, externalNote: EXTERNAL },
];

const MORE = [
  { href: '/perfil', label: 'Perfil Maestro', icon: Compass, externalNote: EXTERNAL },
  { href: '/disenar', label: 'Diseñar', icon: MapIcon, externalNote: EXTERNAL },
  { href: '/proposito', label: 'Dirección', icon: Target, externalNote: EXTERNAL },
];

const SIDE = [
  { href: '/panel', label: 'Inicio', icon: 'layout-dashboard' as const },
  { href: '/semana', label: 'Semana', icon: 'calendar' as const },
  { href: '/planes', label: 'Planes', icon: 'layout-grid' as const, externalNote: EXTERNAL },
  { href: '/perfil', label: 'Conocerme', icon: 'compass' as const, externalNote: EXTERNAL },
  { href: '/proposito', label: 'Dirección', icon: 'target' as const, externalNote: EXTERNAL },
];

function recordOf(draft: Draft): LifeRecord {
  if (draft.confirmed && draft.habitual) return { confirmed: true, habitual: draft.habitual, weeks: draft.weeks };
  return { confirmed: false, habitual: draft.activities, weeks: draft.weeks };
}

function todayOf(draft: Draft): string {
  return (
    draft.viewIso ??
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  );
}

function effectiveNowMinutes(): number {
  if (typeof window !== 'undefined') {
    const hora = new URLSearchParams(window.location.search).get('hora');
    const match = hora ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora) : null;
    if (match) return Number(match[1]) * 60 + Number(match[2]);
  }
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function toSession(row: ProtoOccurrence, activity: Activity): WeekSession {
  return {
    id: row.id,
    activityId: row.activityId,
    name: presentActivityName(activity),
    type: activity.type,
    minutes: row.nominalMinutes,
    day: row.plannedDay ? weekdayFromIso(row.plannedDay) : null,
    iso: row.plannedDay,
    start: row.plannedStart,
    end: row.plannedEnd,
    spansNextDay: row.spansNextDay,
    revision: row.revision,
    shield: row.shield,
    status: row.status,
  };
}

export function DailySurface({
  draft,
  onDraft,
  onScene,
}: {
  draft: Draft;
  onDraft: (recipe: (current: Draft) => Draft) => void;
  onScene: (scene: Draft['scene']) => void;
}) {
  const life = recordOf(draft);
  const today = todayOf(draft);
  const homeWeek = mondayOf(today);
  const weekStart = addIsoDays(homeWeek, draft.weekOffset * 7);
  const phase = lifePhase(life, weekStart);
  const prepared = phase === 'prepared' || phase === 'modified';
  const activities = projectLife(life, weekStart, today);
  const projection = useMemo(() => projectAgenda(activities), [activities]);
  const [scope, setScope] = useState<'habitual' | 'dated'>('dated');
  const [period, setPeriod] = useState<Period>('day');
  const [presentation, setPresentation] = useState<Presentation>('list');
  const [note, setNote] = useState<string | null>(null);
  const [nowMinutes, setNowMinutes] = useState<number>(() => effectiveNowMinutes());

  useEffect(() => {
    setNowMinutes(effectiveNowMinutes());
  }, [today]);

  useEffect(() => {
    if (typeof window === 'undefined' || draft.scene !== 'agenda') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('vista') === 'grid' || (window.innerWidth >= 1024 && !params.get('vista'))) {
      setPeriod('week');
      setPresentation('grid');
    }
  }, [draft.scene]);

  const focusDay = draft.focusDay >= 1 && draft.focusDay <= 7 ? draft.focusDay : weekdayFromIso(today);
  const week = life.weeks[weekStart];
  const occurrence = week?.occurrences.find((row) => row.id === draft.occurrenceId) ?? null;
  const activity = occurrence ? life.habitual.find((row) => row.id === occurrence.activityId) ?? null : null;
  const session = occurrence && activity ? toSession(occurrence, activity) : null;
  const actions = activity ? sessionActions(activity, occurrence) : null;

  function select(href: string) {
    if (href === '/panel') {
      onScene(prepared ? 'day' : 'home');
      return true;
    }
    if (href === '/semana') {
      onScene('agenda');
      return true;
    }
    return false;
  }

  function prepare() {
    onDraft((current) => {
      const next = prepareWeek(recordOf(current), weekStart);
      return {
        ...current,
        confirmed: true,
        habitual: next.habitual,
        weeks: next.weeks,
        scene: current.scene === 'agenda' ? 'agenda' : 'day',
        focusDay: weekdayFromIso(today),
        occurrenceId: null,
      };
    });
  }

  function write(op: 'place' | 'clear-hour' | 'clear-day' | 'omit', input?: { day: number; start: string | null }) {
    if (!draft.occurrenceId) return;
    onDraft((current) => {
      const next = applySessionOp(recordOf(current), weekStart, current.occurrenceId!, op, input);
      return { ...current, weeks: next.weeks, habitual: next.habitual, occurrenceId: null };
    });
  }

  function openRow(row: AgendaRow) {
    setNote(null);
    if (scope === 'habitual' || !prepared) {
      setNote('Esta es tu rutina habitual. Prepara la semana para editar sesiones concretas sin alterar la plantilla.');
      return;
    }
    if (row.bucket === 'week-hours') {
      setNote(`${presentNameByRaw(row.name)} tiene duración semanal flexible y no se convierte en una sesión con hora.`);
      return;
    }
    const targetWeek = draft.scene === 'agenda' ? week : life.weeks[homeWeek];
    const match = targetWeek?.occurrences.find((item) => item.id === row.sourceId && item.status !== 'CANCELLED');
    if (match) {
      onDraft((current) => ({ ...current, occurrenceId: match.id }));
      return;
    }
    const byActivity = targetWeek?.occurrences.find(
      (item) => item.activityId === row.activityId && item.status !== 'CANCELLED',
    );
    if (byActivity) {
      onDraft((current) => ({ ...current, occurrenceId: byActivity.id }));
    }
  }

  const before = reportLife(life, weekStart, today);
  const previewFor = (day: number, start: string | null): DayPreview | null => {
    if (!draft.occurrenceId) return null;
    const next = applySessionOp(life, weekStart, draft.occurrenceId, 'place', { day, start });
    const after = reportLife(next, weekStart, today);
    return { clocked: after.occupiedMinutes, open: after.estimatedMinutes, undescribed: remainingMinutes(after) };
  };

  // Detect real colliding activities using real domain spans (never hardcoded names)
  const overlapFor = (day: number, start: string | null): OverlapNotice | null => {
    if (!session || !start || !activity) return null;
    const from = parseClock(start);
    const endObj = clockAfter(start, session.minutes);
    if (from === null || !endObj) return null;
    const to = endObj.spansNextDay ? 1440 : parseClock(endObj.end) ?? from + session.minutes;

    const hits: { name: string; allowed: boolean }[] = [];
    for (const item of activities) {
      const spans = scheduleContribution(item).spans.filter((s) => s.day === day);
      for (const s of spans) {
        // Ignore the occurrence's own current span if editing same time
        if (
          item.id === session.activityId &&
          session.day === day &&
          session.start &&
          parseClock(session.start) === s.start
        ) {
          continue;
        }
        if (s.start < to && s.end > from) {
          const allowed =
            !activity.exclusive ||
            !item.exclusive ||
            (activity.compatibleWith.includes(item.id) && item.compatibleWith.includes(activity.id));
          hits.push({ name: presentActivityName(item), allowed });
          break;
        }
      }
    }
    if (hits.length === 0) return null;
    const names = [...new Set(hits.map((h) => h.name))];
    const hasConflict = hits.some((h) => !h.allowed);
    return {
      kind: hasConflict ? 'conflict' : 'allowed',
      names,
      rangeLabel: `${start} a ${endObj.end}`,
    };
  };

  const shown = scope === 'habitual' ? life.habitual : activities;
  const shownProjection = scope === 'habitual' ? projectAgenda(life.habitual) : projection;
  const free = (week?.occurrences ?? []).filter((row) => {
    const owner = life.habitual.find((item) => item.id === row.activityId);
    return owner?.schedule.kind === 'weekly_count' && row.status !== 'CANCELLED' && !row.plannedDay;
  });

  return (
    <div
      className={`mk-app-shell mk-app-shell--flat ${styles.dailyShell}`}
      data-mk-surface="member"
      data-phase={phase}
      data-scene={draft.scene}
      data-today={today}
    >
      <MemberSideNav links={SIDE} activePath={draft.scene === 'agenda' ? '/semana' : '/panel'} onSelect={select} />
      <div className="mk-app-main">
        <p className={styles.banner}>Prototipo aislado. No escribe ni guarda datos en tu cuenta.</p>
        <main className={`mk-app-content ${styles.daily}`}>
          {draft.scene === 'agenda' ? (
            <WeekSurface
              scope={scope}
              absent={!prepared && scope === 'dated'}
              readOnly={scope === 'habitual' || !prepared}
              weekStart={weekStart}
              today={today}
              nowMinutes={nowMinutes}
              focusDay={focusDay}
              period={period}
              presentation={presentation}
              activities={shown}
              projection={shownProjection}
              pendingControl={null}
              weekError={null}
              onPeriod={setPeriod}
              onPresentation={setPresentation}
              onFocusDay={(day) => onDraft((current) => ({ ...current, focusDay: day }))}
              onScope={setScope}
              onPrepare={scope === 'dated' && !prepared ? prepare : undefined}
              onRow={openRow}
              onAdd={() =>
                onDraft((current) => ({
                  ...current,
                  scene: 'pick',
                  resume: prepared ? 'day' : 'home',
                  occurrenceId: null,
                }))
              }
              onShiftWeek={(delta) =>
                onDraft((current) => ({ ...current, weekOffset: current.weekOffset + delta, occurrenceId: null }))
              }
              freeSessions={free.map((row) => {
                const owner = life.habitual.find((item) => item.id === row.activityId);
                return {
                  id: row.id,
                  name: owner ? presentActivityName(owner) : 'Sesión',
                  minutes: row.nominalMinutes,
                  type: owner?.type ?? 'other',
                };
              })}
            />
          ) : (
            <HomeDashboard
              today={today}
              weekStart={homeWeek}
              prepared={lifePhase(life, homeWeek) === 'prepared' || lifePhase(life, homeWeek) === 'modified'}
              activities={projectLife(life, homeWeek, today)}
              nowMinutes={nowMinutes}
              onPrepare={() => {
                onDraft((current) => {
                  const next = prepareWeek(recordOf(current), homeWeek);
                  return {
                    ...current,
                    confirmed: true,
                    habitual: next.habitual,
                    weeks: next.weeks,
                    scene: 'day',
                    weekOffset: 0,
                    focusDay: weekdayFromIso(today),
                    occurrenceId: null,
                  };
                });
              }}
              onAgenda={() => onScene('agenda')}
              onAdd={() =>
                onDraft((current) => ({
                  ...current,
                  scene: 'pick',
                  resume: prepared ? 'day' : 'home',
                  occurrenceId: null,
                }))
              }
              onRow={openRow}
              onOrganize={(activityId) => {
                const row = life.weeks[homeWeek]?.occurrences.find(
                  (item) => item.activityId === activityId && !item.plannedDay && item.status !== 'CANCELLED',
                );
                onDraft((current) => ({
                  ...current,
                  scene: 'agenda',
                  weekOffset: 0,
                  occurrenceId: row?.id ?? null,
                  focusDay: weekdayFromIso(today),
                }));
              }}
            />
          )}

          {note ? (
            <p className={styles.note} role="status" style={{ marginTop: '12px' }}>
              {note}
            </p>
          ) : null}

          <SessionEditor
            session={session}
            weekStart={weekStart}
            pending={null}
            error={null}
            conflict={false}
            before={{
              clocked: before.occupiedMinutes,
              open: before.estimatedMinutes,
              undescribed: remainingMinutes(before),
            }}
            previewFor={previewFor}
            overlapFor={overlapFor}
            previewTitle="Cómo cambia tu semana"
            figureLabels={['Con horario', 'Sin hora fija', 'Sin describir']}
            previewNote="Tu rutina habitual no cambia."
            onDismiss={() => onDraft((current) => ({ ...current, occurrenceId: null }))}
            onSave={(input) => write('place', input)}
            onClearHour={() => actions?.clearHour && write('clear-hour')}
            onClearDay={() => actions?.clearDay && write('clear-day')}
            onOmit={() => actions?.omit && write('omit')}
            onLoadAccepted={() => onDraft((current) => ({ ...current, occurrenceId: null }))}
            onReplace={(input) => write('place', input)}
          />
        </main>
        <BottomTabBar
          tabs={TABS}
          moreLinks={MORE}
          activePath={draft.scene === 'agenda' ? '/semana' : '/panel'}
          onSelect={select}
        />
      </div>
    </div>
  );
}
