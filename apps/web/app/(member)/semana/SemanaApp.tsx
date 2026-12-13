'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { fetchAuthed, refreshAccessOnce } from '@/lib/api';
import { ButtonLink } from '@/components/ui/Button';
import { MemberError, MemberLoading, MemberNote } from '@/components/member/MemberState';
import { foundationPath } from '@/lib/foundation-access';
import { getAccessToken } from '@/lib/auth-storage';
import { addIsoDays, lifeErrorCopy, mondayOf } from '@/lib/life-week';
import { mergeV4IntoDoc } from '@/lib/life-schedule-map';
import { ConflictSheet } from '@/app/prototipos/vida/v4/ConflictSheet';
import { InsightScreen } from '@/app/prototipos/vida/v4/InsightScreen';
import { InventoryScreen } from '@/app/prototipos/vida/v4/InventoryScreen';
import { suggestionByKey } from '@/app/prototipos/vida/v4/catalog';
import styles from '@/app/prototipos/vida/v4/Fundacion.module.css';
import type { Incorporation, Schedule, WeekView } from '@/app/prototipos/vida/v4/model';
import { analyzeWeek, formatMinutes, type ConflictPair } from '@/app/prototipos/vida/v4/time';
import { LineSheet, type Draft } from '@/app/prototipos/vida/LineSheet';
import { RealWeek } from '@/app/prototipos/vida/RealWeek';
import { WeekBoard } from '@/app/prototipos/vida/v4/WeekBoard';
import type {
  DatedWeekResponse,
  OccurrenceView,
  SnapshotResponse,
  TemplateResponse,
  VirtualItem,
} from '@/app/prototipos/vida/life-types';
import { commandKey, defaultSchedule, toInventoryActivity } from '@/app/prototipos/vida/present';

type Surface = 'habitual' | 'dated' | 'analysis' | 'inventory';

async function api(path: string, token: string, init?: RequestInit) {
  const response = await fetchAuthed(token, `/api/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

function weekFigures(activities: SnapshotResponse['activities']) {
  return activities
    .filter((row) => !row.archivedAt)
    .reduce(
      (sum, row) => ({
        reservedMinutes: sum.reservedMinutes + row.figures.reservedMinutes,
        estimatedMinutes: sum.estimatedMinutes + row.figures.estimatedMinutes,
        totalMinutes: sum.totalMinutes + row.figures.totalMinutes,
      }),
      { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
    );
}

function virtualAsSnapshot(week: DatedWeekResponse, template: TemplateResponse): SnapshotResponse {
  return {
        today: template.today,
        weekStart: week.weekStart,
        mode: week.mode === 'ABSENT' ? 'VIRTUAL' : week.mode,
    activities: week.activities.map((activity) => {
      const habitual = template.activities.find((row) => row.id === activity.id);
      const policy = activity.policy ?? habitual?.policy ?? activity.policies?.find((row) => row.effectiveTo === null) ?? null;
      const virtual: OccurrenceView[] = (activity.items ?? []).map((item: VirtualItem) => ({
        id: null,
        persisted: false,
        ref: item.ref,
        slot: item.lineOrdinal,
        habitualKey: item.habitualKey,
        lineOrdinal: item.lineOrdinal,
        plannedDay: item.plannedDay,
        plannedStart: item.plannedStart,
        plannedEnd: item.plannedEnd,
        spansNextDay: item.spansNextDay,
        origin: 'PROJECTED',
        status: 'EXPECTED',
        revision: 0,
        nominalMinutes: item.nominalMinutes,
        shield: null,
      }));
      const occs = activity.occurrences ?? virtual;
      return {
        id: activity.id,
        catalogKey: habitual?.catalogKey ?? null,
        archivedAt: activity.archivedAt ?? null,
        policyRevision: habitual?.policyRevision ?? 0,
        policy,
        occurrences: occs.filter((row) => row.status !== 'CANCELLED'),
        allOccurrences: occs,
        figures: activity.figures ?? habitual?.figures ?? { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
      };
    }),
  };
}

export function SemanaApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState<string | null>(null);
  const vista = searchParams.get('vista');
  const lifeWeek = searchParams.get('lifeWeek');
  const [template, setTemplate] = useState<TemplateResponse | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(null);
  const [dated, setDated] = useState<SnapshotResponse | null>(null);
  const [datedMode, setDatedMode] = useState<'REALIZED' | 'VIRTUAL' | 'FORECAST' | 'ABSENT' | null>(null);
  const [surface, setSurface] = useState<Surface>(lifeWeek || vista === 'reloj' ? 'dated' : 'habitual');
  const [view, setView] = useState<WeekView>('day');
  const [focusDay, setFocusDay] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConflictPair | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState<'loading' | 'ok' | 'blocked' | 'mismatch' | 'error' | 'guest'>('loading');
  const [datedStatus, setDatedStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [datedTick, setDatedTick] = useState(0);

  const currentMonday = template ? mondayOf(template.today) : null;
  const selectedMonday = lifeWeek && /^\d{4}-\d{2}-\d{2}$/.test(lifeWeek) ? mondayOf(lifeWeek) : currentMonday;

  const refresh = useCallback(
    async (access: string) => {
      try {
        const habit = await api('/life/template', access, { method: 'GET' });
        if (habit.status === 401) {
          setGate('guest');
          return;
        }
        if (habit.status === 403) {
          setGate('blocked');
          return;
        }
        if (habit.status === 404) {
          setGate('mismatch');
          return;
        }
        if (habit.status >= 400) {
          setError(lifeErrorCopy(habit.body.code, habit.body.message ?? 'No se pudo leer la plantilla.'));
          setGate('error');
          return;
        }
        const snap = await api('/life/snapshot', access, { method: 'GET' });
        if (snap.status >= 400) {
          setError(lifeErrorCopy(snap.body.code, snap.body.message ?? 'No se pudo leer la semana.'));
          setGate('error');
          return;
        }
        setTemplate(habit.body as TemplateResponse);
        setSnapshot(snap.body as SnapshotResponse);
        setGate('ok');
        setError(null);
      } catch {
        setError('No se pudo leer la semana. Comprueba la conexión e inténtalo de nuevo.');
        setGate('error');
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        let access = getAccessToken();
        if (!access) access = await refreshAccessOnce();
        if (cancelled) return;
        if (!access) {
          setGate('guest');
          return;
        }
        setToken(access);
        await refresh(access);
      } catch {
        if (cancelled) return;
        setError('No se pudo abrir Semana.');
        setGate('error');
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (lifeWeek || vista === 'reloj') setSurface('dated');
    else if (vista === 'habitual') setSurface('habitual');
  }, [lifeWeek, vista]);

  useEffect(() => {
    if (gate === 'blocked') router.replace(foundationPath('/semana'));
    if (gate === 'guest') router.replace(`/login?next=${encodeURIComponent('/semana')}`);
  }, [gate, router]);

  useEffect(() => {
    if (!token || !template || !selectedMonday || selectedMonday === currentMonday) {
      setDated(null);
      setDatedMode(null);
      setDatedStatus('idle');
      return;
    }
    let cancelled = false;
    setDatedStatus('loading');
    void api(`/life/week?weekStart=${selectedMonday}`, token, { method: 'GET' })
      .then((result) => {
        if (cancelled) return;
        if (result.status >= 400) {
          setError(lifeErrorCopy(result.body.code, result.body.message ?? 'No se pudo leer esa semana.'));
          setDatedStatus('error');
          return;
        }
        const week = result.body as DatedWeekResponse;
        setDatedMode(week.mode);
        setDated(virtualAsSnapshot(week, template));
        setDatedStatus('ok');
        setError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setError('No se pudo leer esa semana.');
        setDatedStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [token, template, selectedMonday, currentMonday, datedTick]);

  async function mutate(path: string, body: Record<string, unknown>, opts?: { skipTemplate?: boolean }) {
    if (!token) return null;
    setBusy(true);
    const result = await api(path, token, { method: 'POST', body: JSON.stringify(body) });
    if (result.status >= 400) {
      setBusy(false);
      setError(lifeErrorCopy(result.body.code, result.body.message ?? 'No se pudo guardar.'));
      return null;
    }
    if (result.body && typeof result.body === 'object' && 'mode' in result.body) {
      setSnapshot(result.body as SnapshotResponse);
    }
    if (!opts?.skipTemplate) await refresh(token);
    setBusy(false);
    setError(null);
    return result.body;
  }

  const activities = (template?.activities ?? []).filter((row) => !row.archivedAt);
  const editing = activities.find((row) => row.id === editingId) ?? null;
  const inventory = activities.map(toInventoryActivity);
  const report = useMemo(() => analyzeWeek(inventory), [inventory]);
  const metrics = template?.metrics ?? [];
  const liveSnapshot = dated ?? snapshot;
  const viewingCurrent = !selectedMonday || selectedMonday === currentMonday;
  const readOnly = Boolean(datedMode && datedMode !== 'REALIZED');
  const modeLabel =
    datedMode === 'VIRTUAL'
      ? 'Historial no materializado'
      : datedMode === 'FORECAST'
        ? 'Previsión futura'
        : datedMode === 'REALIZED' && !viewingCurrent
          ? 'Semana persistida'
          : 'Semana actual';

  async function createActivity(title: string, typeKey: string, incorporation: Incorporation, catalogKey: string | null) {
    const created = await mutate('/life/activities', {
      commandKey: commandKey('create'),
      catalogKey,
      title,
      typeKey,
      commitment: typeKey === 'sleep' ? 'NON_NEGOTIABLE' : typeKey === 'work' ? 'REQUIRED' : 'DESIRED',
      tracking: catalogKey === 'gym' ? 'OPTIONAL' : 'NONE',
      incorporation,
      schedule: defaultSchedule(typeKey, catalogKey, incorporation),
    });
    const id =
      created?.activities?.find((row: { policy?: { title?: string } }) => row.policy?.title === title)?.id ??
      created?.activities?.at(-1)?.id;
    if (id) setEditingId(id);
    setSurface('inventory');
  }

  function goWeek(monday: string | null, nextSurface: Surface) {
    const params = new URLSearchParams();
    if (nextSurface === 'habitual') params.set('vista', 'habitual');
    if (nextSurface === 'dated') params.set('vista', 'reloj');
    if (monday && template && monday !== mondayOf(template.today)) params.set('lifeWeek', monday);
    const href = params.toString() ? `/semana?${params.toString()}` : '/semana';
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) router.replace(href);
    setSurface(nextSurface);
  }

  if (gate === 'loading' || gate === 'blocked' || gate === 'guest') {
    return (
      <div className={`${styles.shell} ${styles.weekShell}`} data-ready="0" data-gate={gate}>
        <MemberLoading label="Cargando tu semana" />
      </div>
    );
  }

  if (gate === 'mismatch') {
    return (
      <MemberError
        title="Esta copia no coincide con la API"
        message="El candidato web está encendido y el acceso de fundación no responde. No se abre el producto anterior."
        onRetry={() => token && void refresh(token)}
      />
    );
  }

  if (gate === 'error' && !template) {
    return (
      <MemberError
        title="No se pudo abrir Semana"
        message={error ?? 'Fallo de red o de configuración.'}
        onRetry={() => token && void refresh(token)}
      />
    );
  }

  return (
    <div className={`${styles.shell} ${styles.weekShell}`} data-mk-hm="true" data-busy={busy ? '1' : '0'} data-ready={template ? '1' : '0'} data-surface={surface}>
      <header className={styles.top}>
        <p className={styles.progressLabel}>MK · SEMANA</p>
        <ButtonLink variant="ghost" href="/semana/acciones">
          Ver acciones de planes
        </ButtonLink>
      </header>
      <main className={styles.main}>
        <div className={styles.tabs} role="tablist" aria-label="Semana personal">
          <button type="button" role="tab" aria-selected={surface === 'habitual'} className={surface === 'habitual' ? styles.tabOn : styles.tab} onClick={() => goWeek(null, 'habitual')}>
            Rutina habitual
          </button>
          <button type="button" role="tab" aria-selected={surface === 'dated'} className={surface === 'dated' ? styles.tabOn : styles.tab} onClick={() => goWeek(currentMonday, 'dated')}>
            Esta semana
          </button>
          <button type="button" role="tab" aria-selected={surface === 'analysis'} className={surface === 'analysis' ? styles.tabOn : styles.tab} onClick={() => setSurface('analysis')}>
            Tiempo
          </button>
          <button type="button" role="tab" aria-selected={surface === 'inventory'} className={surface === 'inventory' ? styles.tabOn : styles.tab} onClick={() => setSurface('inventory')}>
            Actividades
          </button>
        </div>
        <MemberNote tone="info">
          <p>Las acciones de planes siguen en su calendario. No se mezclan con estas actividades personales.</p>
        </MemberNote>
        {surface === 'dated' ? (
          <nav className={styles.segment} aria-label="Navegación temporal">
            <button
              type="button"
              className={styles.seg}
              onClick={() => selectedMonday && goWeek(addIsoDays(selectedMonday, -7), 'dated')}
            >
              Anterior
            </button>
            <button type="button" className={viewingCurrent ? styles.segOn : styles.seg} onClick={() => goWeek(currentMonday, 'dated')}>
              Esta semana
            </button>
            <button
              type="button"
              className={styles.seg}
              onClick={() => selectedMonday && goWeek(addIsoDays(selectedMonday, 7), 'dated')}
            >
              Siguiente
            </button>
          </nav>
        ) : null}
        {surface === 'dated' && !viewingCurrent && datedMode ? (
          <p className={styles.muted}>
            {datedMode === 'VIRTUAL'
              ? 'Semana pasada no materializada. Consulta sin crear ocurrencias.'
              : datedMode === 'FORECAST'
                ? 'Previsión futura de solo lectura. No se materializa ni se edita.'
                : 'Semana persistida.'}{' '}
            Las 168 horas de la rutina habitual no son la duración civil de una semana con cambio de hora.
          </p>
        ) : null}
        {surface === 'habitual' && template ? (
          <WeekBoard
            view={view}
            focusDay={focusDay}
            activities={inventory.filter((row) => row.incorporation === 'INCORPORATED')}
            report={report}
            sessionEdit={false}
            onView={(next, day) => {
              setView(next);
              if (day) setFocusDay(day);
            }}
            onEdit={setEditingId}
            onOpenConflict={setConflict}
            onAdd={() => setSurface('inventory')}
            onOrganizeWeek={() => goWeek(currentMonday, 'dated')}
            onSchedule={(id, schedule: Schedule) => {
              const row = activities.find((item) => item.id === id);
              if (!row?.policy || schedule.kind === 'weekly_count') return;
              void mutate(`/life/activities/${id}/policy`, {
                commandKey: commandKey('policy'),
                expectedPolicyRevision: row.policyRevision,
                schedule: mergeV4IntoDoc(row.policy.schedule, schedule),
              });
            }}
          />
        ) : null}
        {surface === 'habitual' && template ? (
          <dl className={styles.dayStats} data-testid="template-figures">
            <div>
              <b data-testid="reserved" data-minutes={template.figures.reservedMinutes}>
                {formatMinutes(template.figures.reservedMinutes)}
              </b>
              <span>Con horario</span>
            </div>
            <div>
              <b data-testid="estimated" data-minutes={template.figures.estimatedMinutes}>
                {formatMinutes(template.figures.estimatedMinutes)}
              </b>
              <span>Flexibles</span>
            </div>
            <div>
              <b data-testid="total" data-minutes={template.figures.totalMinutes}>
                {formatMinutes(template.figures.totalMinutes)}
              </b>
              <span>Total estimado</span>
            </div>
            <div>
              <b data-testid="unblocked" data-minutes={template.figures.unblockedMinutes ?? 0}>
                {formatMinutes(template.figures.unblockedMinutes ?? 0)}
              </b>
              <span>Sin horario definido</span>
            </div>
          </dl>
        ) : null}
        {surface === 'habitual' && template ? (
          <p data-testid="counts" data-incorporated={template.incorporatedCount} data-wishes={template.wishCount} className={styles.muted}>
            {template.incorporatedCount} incorporadas, {template.wishCount === 1 ? '1 deseo' : `${template.wishCount} deseos`}. La rutina habitual es el patrón. Las sesiones sin día se asignan en esta semana.
          </p>
        ) : null}
        {surface === 'habitual' && metrics.length > 0 ? (
          <div className={styles.panel} data-testid="metrics">
            <h2 className={styles.sectionTitle}>Indicadores</h2>
            <p className={styles.muted}>No reservan tiempo ni generan ocurrencias. El registro diario todavía no está en esta fase.</p>
            {metrics.map((metric) => (
              <div key={metric.id} className={styles.activityCard}>
                <span className={styles.activityName}>{metric.title}</span>
                <p className={styles.activityMeta}>
                  {metric.unit}
                  {metric.targetValue != null ? `, objetivo ${metric.targetValue}` : ''}
                </p>
              </div>
            ))}
          </div>
        ) : null}
        {surface === 'dated' && !viewingCurrent && datedStatus === 'loading' && !dated ? (
          <MemberLoading label="Cargando esa semana" lines={2} />
        ) : null}
        {surface === 'dated' && datedStatus === 'error' && !dated ? (
          <MemberError
            title="No se pudo leer esa semana"
            message={error ?? 'Fallo de red o de configuración.'}
            onRetry={() => setDatedTick((tick) => tick + 1)}
          />
        ) : null}
        {surface === 'dated' && liveSnapshot && (viewingCurrent || dated) ? (
          <RealWeek
            snapshot={liveSnapshot}
            templateActivities={activities}
            busy={busy}
            readOnly={readOnly || !viewingCurrent}
            modeLabel={modeLabel}
            figures={viewingCurrent ? weekFigures(liveSnapshot.activities) : undefined}
            onOpenWeek={() =>
              mutate('/life/weeks/open', {
                commandKey: commandKey('open'),
                weekStart: liveSnapshot.weekStart,
              })
            }
            onPlace={(occ, day, start) =>
              occ.id
                ? mutate(
                    `/life/occurrences/${occ.id}/place`,
                    { commandKey: commandKey('place'), expectedRevision: occ.revision, day, start, exception: true },
                    { skipTemplate: true },
                  )
                : Promise.resolve()
            }
            onMove={(occ, day, start) =>
              occ.id
                ? mutate(
                    `/life/occurrences/${occ.id}/move`,
                    { commandKey: commandKey('move'), expectedRevision: occ.revision, day, start, exception: true },
                    { skipTemplate: true },
                  )
                : Promise.resolve()
            }
            onUnanchor={(occ) =>
              occ.id
                ? mutate(
                    `/life/occurrences/${occ.id}/unanchor`,
                    { commandKey: commandKey('unanchor'), expectedRevision: occ.revision },
                    { skipTemplate: true },
                  )
                : Promise.resolve()
            }
            onCancel={(occ: OccurrenceView) =>
              occ.id
                ? mutate(
                    `/life/occurrences/${occ.id}/cancel`,
                    { commandKey: commandKey('cancel'), expectedRevision: occ.revision },
                    { skipTemplate: true },
                  )
                : Promise.resolve()
            }
          />
        ) : null}
        {surface === 'analysis' ? (
          <InsightScreen
            activities={inventory}
            report={report}
            focusDay={focusDay}
            overloadAccepted
            onAcceptOverload={() => undefined}
            onEdit={setEditingId}
            onOrganize={() => goWeek(currentMonday, 'dated')}
            onFocusDay={setFocusDay}
          />
        ) : null}
        {surface === 'inventory' ? (
          <InventoryScreen
            activities={inventory}
            onIntent={(key, incorporation) => {
              const current = activities.find((row) => row.catalogKey === key);
              if (current) {
                setEditingId(current.id);
                return;
              }
              const suggestion = suggestionByKey(key);
              if (!suggestion || suggestion.type === 'metric') return;
              void createActivity(suggestion.name, suggestion.type, incorporation, suggestion.key);
            }}
            onCustom={(name, type, incorporation) => {
              void createActivity(name, type, incorporation ?? 'INCORPORATED', null);
            }}
            onEdit={(id) => setEditingId(id)}
            showIndicators={false}
            onSleepMode={() => {
              const rest = inventory.find((row) => row.role === 'rest');
              if (rest) setEditingId(rest.id);
            }}
            onSleepSchedule={(id) => setEditingId(id)}
            onRemove={(id) => {
              const row = activities.find((item) => item.id === id);
              if (!row) return;
              void mutate(`/life/activities/${id}/archive`, {
                commandKey: commandKey('archive'),
                expectedPolicyRevision: row.policyRevision,
              });
            }}
          />
        ) : null}
        {error ? (
          <p className={styles.muted} role="alert">
            {error}
          </p>
        ) : null}
        {template ? (
          <p
            data-testid="ids"
            hidden
            data-activity-ids={activities.map((row) => row.id).join(' ')}
            data-policy-ids={activities.map((row) => row.policy?.id ?? '').join(' ')}
            data-line-keys={activities.map((row) => row.lineKeys.join(',')).join('|')}
            data-realization-count={String(template.realizationCount)}
            data-snapshot-mode={snapshot?.mode ?? ''}
            data-dated-mode={datedMode ?? ''}
          />
        ) : null}
      </main>
      <LineSheet
        activity={editing}
        busy={busy}
        onClose={() => setEditingId(null)}
        onSave={(draft: Draft) => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/policy`, {
            commandKey: commandKey('policy'),
            expectedPolicyRevision: editing.policyRevision,
            title: draft.title,
            commitment: draft.commitment,
            tracking: draft.tracking,
            incorporation: draft.incorporation,
            schedule: draft.schedule,
          }).then((result) => {
            if (result) setEditingId(null);
          });
        }}
        onArchive={() => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/archive`, {
            commandKey: commandKey('archive'),
            expectedPolicyRevision: editing.policyRevision,
          }).then(() => setEditingId(null));
        }}
        onIncorporate={() => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/policy`, {
            commandKey: commandKey('incorporate'),
            expectedPolicyRevision: editing.policyRevision,
            incorporation: 'INCORPORATED',
          });
        }}
      />
      <ConflictSheet
        pair={conflict}
        activities={inventory}
        onClose={() => setConflict(null)}
        onMove={(id, schedule) => {
          const row = activities.find((item) => item.id === id);
          if (!row?.policy || schedule.kind === 'weekly_count') return;
          void mutate(`/life/activities/${id}/policy`, {
            commandKey: commandKey('policy'),
            expectedPolicyRevision: row.policyRevision,
            schedule: mergeV4IntoDoc(row.policy.schedule, schedule),
          });
          setConflict(null);
        }}
        onEdit={(id) => {
          setConflict(null);
          setEditingId(id);
        }}
        onCompatible={() => setConflict(null)}
      />
    </div>
  );
}
