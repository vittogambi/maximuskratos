'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { weekPeriodLabel } from '@/lib/dashboard-next';
import { fetchPendingInterventionWeek } from '@/lib/intervention-api';
import { journeyCalendar, journeyWeeks, type CalendarPayload } from '@/lib/journey-api';
import { addDays, buildWeekQuery, formatWeekRange } from '@/lib/week-screen';
import { civilMonday, exactWeekOffset, longCivilDay } from '@/lib/life/life-week';
import { executionStatusLabel, historicalPlanningReliable } from '@/features/week/calendar/plan-day';
import { fetchWeekPlanEntry } from '@/lib/week-plan-api';
import {
  readDailyReflections,
  readLifeActivityLogs,
  readLifeWeekReviews,
  saveLifeWeekReview,
  type DailyReflectionDto,
  type LifeActivityLogDto,
  type LifeWeekReviewDecision,
  type LifeWeekReviewDto,
} from '@/lib/life/life-records-api';
import { IndicatorCheckin } from './IndicatorCheckin';
import { InterventionWeekApplyPanel } from './InterventionWeekApplyPanel';
import { LegacyCalendarWeekReview } from './LegacyCalendarWeekReview';
import { NextWeekAdjustCard } from './NextWeekAdjustCard';
import { WeekScreenShell } from '@/features/week/chrome/WeekScreenShell';
import shellStyles from '@/features/week/chrome/WeekScreenShell.module.css';
import styles from './WeekReview.module.css';

const INTERVENTION_TERRITORIES = new Set(['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA']);

const TERRITORY_LABEL: Record<string, string> = {
  MENTALIDAD: 'mentalidad',
  FINANZAS: 'finanzas',
  RELACIONES: 'relaciones',
  SALUD_FISICA: 'salud_fisica',
};

export function WeekReviewScreen() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const planIdParam = searchParams.get('planId');
  const semanaParam = searchParams.get('semana');
  const territoryParam = searchParams.get('territorio');
  const [data, setData] = useState<CalendarPayload | null>(null);
  const [viewedCalendar, setViewedCalendar] = useState<CalendarPayload | null>(null);
  const [weeks, setWeeks] = useState<{ id: string; weekStart: string; note: string | null; snapshot: unknown }[]>([]);
  const [error, setError] = useState('');
  const [screenReady, setScreenReady] = useState(false);
  const [priorPendingWeek, setPriorPendingWeek] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [organizationHref, setOrganizationHref] = useState<string | null>(null);
  const [openOccasions, setOpenOccasions] = useState(0);
  const [weekReflections, setWeekReflections] = useState<DailyReflectionDto[]>([]);
  const [weekLogs, setWeekLogs] = useState<LifeActivityLogDto[]>([]);
  const [lifeReview, setLifeReview] = useState<LifeWeekReviewDto | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewDecision, setReviewDecision] = useState<LifeWeekReviewDecision | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewSavedMsg, setReviewSavedMsg] = useState<string | null>(null);
  const [reviewSaveError, setReviewSaveError] = useState<string | null>(null);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [showAdjustPanel, setShowAdjustPanel] = useState(false);
  const reviewDraftDirtyRef = useRef(false);
  const [reviewDirty, setReviewDirty] = useState(false);
  useLeaveGuard(reviewDirty);
  const recordsReqRef = useRef(0);

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver tu revisión.');
      setData(null);
      setScreenReady(true);
      return;
    }
    try {
      const [calendar, history] = await Promise.all([journeyCalendar(token), journeyWeeks(token)]);
      setData(calendar);
      setWeeks(history);
      setError('');
    } catch (err) {
      const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
      if (status === 401 || status === 403) {
        setError('Tu sesión venció. Inicia sesión para ver tu revisión.');
      } else {
        setError('No pudimos cargar la revisión. Comprueba tu conexión e inténtalo de nuevo.');
      }
    } finally {
      setScreenReady(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!data?.weekStart) return;
    const monday = civilMonday(semanaParam);
    if (!monday) {
      setOffset(0);
      if (semanaParam) {
        const q = buildWeekQuery({ planId: planIdParam, semana: data.weekStart, territorio: territoryParam });
        router.replace(`/semana/revision${q}`, { scroll: false });
      }
      return;
    }
    if (monday !== semanaParam) {
      const q = buildWeekQuery({ planId: planIdParam, semana: monday, territorio: territoryParam });
      router.replace(`/semana/revision${q}`, { scroll: false });
      return;
    }
    setOffset(exactWeekOffset(data.weekStart, monday));
  }, [data?.weekStart, semanaParam, planIdParam, territoryParam, router]);

  useEffect(() => {
    if (offset !== 0 || !data?.weekStart) {
      setPriorPendingWeek(null);
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    const priorWeek = addDays(data.weekStart, -7);
    let cancelled = false;
    void fetchPendingInterventionWeek(token, priorWeek)
      .then((row) => {
        if (cancelled) return;
        if (row.pending.length > 0 && !row.weekClosed && !row.laterCloseWeek) {
          setPriorPendingWeek(priorWeek);
        } else {
          setPriorPendingWeek(null);
        }
      })
      .catch(() => {
        if (!cancelled) setPriorPendingWeek(null);
      });
    return () => { cancelled = true; };
  }, [offset, data?.weekStart, refreshToken]);

  const currentWeek = data?.weekStart ?? '';
  const viewedWeek = currentWeek ? addDays(currentWeek, offset * 7) : '';
  const weekEnd = viewedWeek ? addDays(viewedWeek, 6) : '';
  const civilToday = data?.today ?? '';
  const isCurrentWeek = Boolean(
    civilToday && viewedWeek && weekEnd
      ? civilToday >= viewedWeek && civilToday <= weekEnd
      : offset === 0,
  );
  const isFutureWeek = Boolean(civilToday && viewedWeek && viewedWeek > civilToday);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !viewedWeek) {
      setOrganizationHref(null);
      return;
    }
    let cancelled = false;
    void fetchWeekPlanEntry(token)
      .then((entryView) => {
        if (cancelled) return;
        const entry = entryView.entry;
        if (entry.primaryEntry === 'review_organization' && entry.reviewDueWeekStarts.includes(viewedWeek)) {
          setOrganizationHref(`/semana/organizacion?semana=${viewedWeek}`);
        } else {
          setOrganizationHref(null);
        }
      })
      .catch(() => {
        if (!cancelled) setOrganizationHref(null);
      });
    return () => { cancelled = true; };
  }, [viewedWeek]);

  const syncWeek = useCallback(
    (nextOffset: number) => {
      if (!data?.weekStart) return;
      const nextStart = addDays(data.weekStart, nextOffset * 7);
      setOffset(nextOffset);
      const q = buildWeekQuery({
        planId: planIdParam,
        semana: nextStart,
        territorio: territoryParam,
      });
      router.replace(`/semana/revision${q}`, { scroll: false });
    },
    [data?.weekStart, planIdParam, territoryParam, router],
  );

  const query = useMemo(
    () =>
      buildWeekQuery({
        planId: planIdParam,
        semana: viewedWeek || null,
        territorio: territoryParam,
      }),
    [planIdParam, viewedWeek, territoryParam],
  );

  const scopedPlans = planIdParam ? (data?.plans.filter((p) => p.id === planIdParam) ?? []) : (data?.plans.filter((p) => p.status === 'ACTIVE') ?? []);
  const interventionPlans = scopedPlans.filter((p) => p.status === 'ACTIVE' && p.territory && INTERVENTION_TERRITORIES.has(p.territory));
  const legacyPlans = scopedPlans.filter((p) => p.status === 'ACTIVE' && (!p.territory || !INTERVENTION_TERRITORIES.has(p.territory)));
  const weekClosed = weeks.some((week) => week.weekStart === viewedWeek);
  const liveActions = legacyPlans.flatMap((plan) => plan.actions.filter((a) => a.active !== false && !a.pausedAt));
  const pausedActions = legacyPlans.flatMap((plan) => plan.actions.filter((a) => a.active !== false && a.pausedAt));
  const hasReview = interventionPlans.length > 0 || legacyPlans.length > 0;

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !viewedWeek || !weekEnd) return;
    const reqId = ++recordsReqRef.current;
    reviewDraftDirtyRef.current = false;
    setReviewDirty(false);
    setRecordsLoading(true);
    setRecordsError(null);
    Promise.all([
      readDailyReflections(token, { from: viewedWeek, to: weekEnd }),
      readLifeActivityLogs(token, { from: viewedWeek, to: weekEnd }),
      readLifeWeekReviews(token, viewedWeek),
    ]).then(([refs, logs, reviews]) => {
      if (reqId !== recordsReqRef.current) return;
      if (!refs.ok || !logs.ok || !reviews.ok) {
        setRecordsError('No pudimos cargar los registros de esta semana. Inténtalo de nuevo.');
        setRecordsLoading(false);
        return;
      }
      setWeekReflections(refs.rows);
      setWeekLogs(logs.rows);
      const found = reviews.rows.find((r) => r.weekStart === viewedWeek) ?? null;
      setLifeReview(found);
      if (!reviewDraftDirtyRef.current) {
        setReviewNote(found?.note ?? '');
        setReviewDecision(found?.decision ?? null);
      }
      setRecordsLoading(false);
    });
    return () => {
      recordsReqRef.current += 1;
    };
  }, [viewedWeek, weekEnd, refreshToken]);

  const generalLogCounts = useMemo(() => {
    let done = 0;
    let partial = 0;
    let skipped = 0;
    for (const log of weekLogs) {
      if (log.status === 'DONE') done += 1;
      else if (log.status === 'PARTIAL') partial += 1;
      else if (log.status === 'SKIPPED') skipped += 1;
    }
    return { done, partial, skipped, total: weekLogs.length };
  }, [weekLogs]);

  async function handleSaveGeneralReview() {
    const token = getAccessToken();
    if (!token || !viewedWeek || reviewBusy) return;
    if (!reviewNote.trim() && !reviewDecision) return;
    setReviewBusy(true);
    setReviewSavedMsg(null);
    setReviewSaveError(null);
    const appliedScope =
      reviewDecision === 'ADJUST_NEXT_WEEK'
        ? 'NEXT_WEEK'
        : reviewDecision === 'ADJUST_ROUTINE'
          ? 'ROUTINE'
          : 'NONE';
    const adjustmentSummary =
      reviewDecision === 'ADJUST_NEXT_WEEK'
        ? 'Ajuste programado solo para la próxima semana. Tu rutina habitual y el pasado no cambian.'
        : reviewDecision === 'ADJUST_ROUTINE'
          ? 'Ajuste consciente de tu rutina habitual para las próximas semanas.'
          : reviewDecision === 'KEEP'
            ? 'Mantener la organización que está funcionando.'
            : null;
    try {
      const res = await saveLifeWeekReview(token, {
        weekStart: viewedWeek,
        note: reviewNote.trim() || null,
        decision: reviewDecision,
        adjustmentSummary,
        appliedScope: 'NONE',
      });
      if (res.ok && res.review) {
        reviewDraftDirtyRef.current = false;
    setReviewDirty(false);
        setLifeReview(res.review);
        setReviewSavedMsg('Revisión guardada.');
      } else {
        setReviewSaveError(res.message ?? 'No se pudo guardar la revisión.');
      }
    } catch {
      setReviewSaveError('No se pudo guardar la revisión.');
    } finally {
      setReviewBusy(false);
    }
  }

  useEffect(() => {
    if (!viewedWeek || !data?.weekStart || viewedWeek === data.weekStart) {
      setViewedCalendar(null);
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    void journeyCalendar(token, undefined, viewedWeek)
      .then((calendar) => {
        if (cancelled || calendar.weekStart !== viewedWeek) return;
        setViewedCalendar(calendar);
      })
      .catch(() => {
        if (!cancelled) setViewedCalendar(null);
      });
    return () => {
      cancelled = true;
    };
  }, [viewedWeek, data?.weekStart]);

  const weekSummaryCounts = useMemo(() => {
    if (!data || !viewedWeek || !weekEnd) return null;
    const weekRecs = data.records.filter((row) => row.day >= viewedWeek && row.day <= weekEnd && row.status !== 'PENDING');
    const done = weekRecs.filter((row) => row.status === 'DONE').length;
    const partial = weekRecs.filter((row) => row.status === 'PARTIAL').length;
    const skipped = weekRecs.filter((row) => row.status === 'SKIPPED').length;
    const notApplicable = weekRecs.filter((row) => row.status === 'NOT_APPLICABLE').length;
    const past = data.currentWeekStart ? viewedWeek < data.currentWeekStart : viewedWeek < data.weekStart;
    const source = viewedWeek === data.weekStart ? data : viewedCalendar;
    const reliable = !past || historicalPlanningReliable(source?.occasions);
    let planned: number | null = null;
    if (reliable && source?.occasions) {
      planned = source.occasions.reduce((sum, occasion) => {
        if (occasion.days.length > 0) return sum + occasion.days.length;
        const action = source.plans.flatMap((plan) => plan.actions).find((row) => row.id === occasion.actionId);
        return sum + (action?.occasionsPerWeek ?? 0);
      }, 0);
    }
    const recorded = done + partial + skipped + notApplicable;
    const unrecorded = planned == null ? null : Math.max(0, planned - recorded);
    return { done, partial, skipped, notApplicable, unrecorded, planned, reliable };
  }, [data, viewedCalendar, viewedWeek, weekEnd]);

  const onWrite = useCallback(() => {
    setRefreshToken((v) => v + 1);
    void load();
  }, [load]);

  if (!screenReady && !error) {
    return (
      <div className={shellStyles.wrap}>
        <MemberLoading label="Cargando la revisión" lines={2} />
      </div>
    );
  }

  if (screenReady && !data && error) {
    return (
      <div className={shellStyles.wrap}>
        <MemberNote
          tone="error"
          actions={(
            <Button variant="primary" onClick={() => { setScreenReady(false); void load(); }}>
              Reintentar
            </Button>
          )}
        >
          <p>{error}</p>
        </MemberNote>
      </div>
    );
  }

  return (
    <WeekScreenShell
      view="review"
      viewedWeek={viewedWeek}
      weekEnd={weekEnd}
      query={query}
      offset={offset}
      showOrganizeLink={false}
      onPrevWeek={() => syncWeek(offset - 1)}
      onNextWeek={() => syncWeek(offset + 1)}
      onToday={() => syncWeek(0)}
    >
      <div style={{ maxWidth: 780, width: '100%', marginInline: 'auto', display: 'grid', gap: 16 }}>
      <header className={styles.intro}>
        <h1 className={styles.introTitle}>Revisión semanal</h1>
        {viewedWeek && weekEnd && isFutureWeek ? (
          <p className={styles.meta}>Esta semana todavía no comienza.</p>
        ) : viewedWeek && weekEnd && !isCurrentWeek ? (
          <p className={styles.meta}>{formatWeekRange(viewedWeek, weekEnd)}</p>
        ) : null}
        {organizationHref ? (
          <ButtonLink variant="ghost" className={styles.alignStart} href={organizationHref}>
            Revisar la organización
          </ButtonLink>
        ) : null}
      </header>
      {weekSummaryCounts && ((weekSummaryCounts.planned ?? 0) > 0 || weekSummaryCounts.done + weekSummaryCounts.partial + weekSummaryCounts.skipped + weekSummaryCounts.notApplicable > 0) && interventionPlans.length === 0 ? (
        <section
          aria-label="Resumen de registros de la semana"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))',
            gap: '10px',
            padding: '14px',
            borderRadius: '16px',
            border: '1px solid color-mix(in srgb, var(--color-text) 8%, transparent)',
            background: 'var(--mk-surface, #17191c)',
          }}
        >
          <div style={{ display: 'grid', gap: '3px' }}>
            <strong style={{ fontFamily: 'var(--font-display-metric, "Barlow Condensed", sans-serif)', fontSize: '28px', lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: 'var(--color-success, #80c5a5)' }}>
              {weekSummaryCounts.done}
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Realizadas</span>
          </div>
          <div style={{ display: 'grid', gap: '3px' }}>
            <strong style={{ fontFamily: 'var(--font-display-metric, "Barlow Condensed", sans-serif)', fontSize: '28px', lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: 'var(--mk-gold, #d9b87b)' }}>
              {weekSummaryCounts.partial}
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Parciales</span>
          </div>
          <div style={{ display: 'grid', gap: '3px' }}>
            <strong style={{ fontFamily: 'var(--font-display-metric, "Barlow Condensed", sans-serif)', fontSize: '28px', lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: 'var(--color-text-secondary, #b8bac0)' }}>
              {weekSummaryCounts.skipped}
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>No realizadas</span>
          </div>
          {weekSummaryCounts.unrecorded == null ? (
            <p style={{ gridColumn: '1 / -1', margin: 0, fontSize: '12.5px', color: 'var(--color-text-secondary)' }}>
              Esta semana muestra los registros guardados.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '3px' }}>
              <strong style={{ fontFamily: 'var(--font-display-metric, "Barlow Condensed", sans-serif)', fontSize: '28px', lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: 'var(--color-text, #f3f0ea)' }}>
                {weekSummaryCounts.unrecorded}
              </strong>
              <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Sin registro</span>
            </div>
          )}
        </section>
      ) : null}
      {planIdParam && weekReflections.length > 0 ? (
        <section
          aria-label="Reflexiones de esta semana"
          style={{
            display: 'grid',
            gap: '10px',
            padding: '16px',
            borderRadius: '16px',
            border: '1px solid rgba(215, 178, 109, 0.22)',
            background: '#14161a',
          }}
        >
          <p style={{ margin: 0, fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, color: '#d7b26d' }}>
            Lo que escribiste esta semana
          </p>
          {weekReflections.map((ref) => (
            <div key={ref.id} style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{longCivilDay(ref.day)}</span>
              {ref.note ? (
                <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: '16px', lineHeight: 1.45, color: '#f3f1ed' }}>
                  «{ref.note}»
                </p>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
      {error && data ? (
        <MemberNote tone="error">
          <p>{error}</p>
        </MemberNote>
      ) : null}
      {priorPendingWeek && offset === 0 ? (
        <MemberNote
          tone="info"
          actions={(
            <Button onClick={() => syncWeek(-1)}>
              Ir a esa semana
            </Button>
          )}
        >
          <p>
            La semana del {weekPeriodLabel(priorPendingWeek)} tiene decisiones guardadas sin aplicar.
          </p>
        </MemberNote>
      ) : null}
      {!hasReview ? (
        <section
          aria-label="01 Lo que ocurrió"
          style={{
            display: 'grid',
            gap: '14px',
            padding: '18px',
            borderRadius: '18px',
            border: '1px solid rgba(243, 240, 234, 0.085)',
            background: '#17191c',
          }}
        >
          <span style={{ fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, color: 'var(--mk-gold)' }}>
            Tus actividades
          </span>

          {recordsLoading ? (
            <p className={styles.meta}>Cargando tus actividades…</p>
          ) : recordsError ? (
            <MemberNote
              tone="error"
              actions={(
                <Button variant="primary" onClick={() => setRefreshToken((n) => n + 1)}>
                  Reintentar
                </Button>
              )}
            >
              <p>{recordsError}</p>
            </MemberNote>
          ) : generalLogCounts.total > 0 ? (
            <>
              <div style={{ display: 'grid', gap: '4px' }}>
                <h2 style={{ margin: 0, fontSize: '19px', color: '#f3f0ea' }}>Tus actividades</h2>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '10px',
                  padding: '14px',
                  borderRadius: '14px',
                  background: '#101113',
                  border: '1px solid rgba(243, 240, 234, 0.06)',
                }}
              >
                <div style={{ display: 'grid', gap: '2px' }}>
                  <strong style={{ fontFamily: 'var(--font-display, "Barlow Condensed", sans-serif)', fontSize: '28px', lineHeight: 1, color: '#80c5a5', fontVariantNumeric: 'tabular-nums' }}>
                    {generalLogCounts.done}
                  </strong>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Realizadas</span>
                </div>
                <div style={{ display: 'grid', gap: '2px' }}>
                  <strong style={{ fontFamily: 'var(--font-display, "Barlow Condensed", sans-serif)', fontSize: '28px', lineHeight: 1, color: '#d9b87b', fontVariantNumeric: 'tabular-nums' }}>
                    {generalLogCounts.partial}
                  </strong>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Parciales</span>
                </div>
                <div style={{ display: 'grid', gap: '2px' }}>
                  <strong style={{ fontFamily: 'var(--font-display, "Barlow Condensed", sans-serif)', fontSize: '28px', lineHeight: 1, color: '#b8bac0', fontVariantNumeric: 'tabular-nums' }}>
                    {generalLogCounts.skipped}
                  </strong>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>No realizadas</span>
                </div>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '8px' }}>
                {weekLogs.map((log) => (
                  <li
                    key={log.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      paddingTop: '8px',
                      borderTop: '1px solid rgba(243, 240, 234, 0.06)',
                    }}
                  >
                    <div style={{ display: 'grid', gap: '2px', minWidth: 0 }}>
                      <strong style={{ fontSize: '14px', color: '#f3f0ea' }}>{log.title}</strong>
                      <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                        {longCivilDay(log.day)}
                      </span>
                    </div>
                    <span style={{ fontSize: '12px', color: log.status === 'DONE' ? '#80c5a5' : log.status === 'PARTIAL' ? '#d9b87b' : '#b8bac0', fontWeight: 600 }}>
                      {executionStatusLabel(log.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div style={{ display: 'grid', gap: '6px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: '#f3f0ea' }}>
                {isFutureWeek ? 'Esta semana todavía no comienza.' : 'Todavía no registraste actividades esta semana.'}
              </h2>
            </div>
          )}
        </section>
      ) : null}
      <div className={styles.flow}>
      {interventionPlans.length > 1 && !planIdParam && data ? (() => {
        const planRows = interventionPlans.map((plan) => {
          const ids = new Set(plan.actions.filter((a) => a.active !== false).map((a) => a.id));
          const recs = data.records.filter((r) => ids.has(r.actionId) && r.day >= viewedWeek && r.day <= weekEnd);
          const done = recs.filter((r) => r.status === 'DONE').length;
          const partial = recs.filter((r) => r.status === 'PARTIAL').length;
          const skipped = recs.filter((r) => r.status === 'SKIPPED').length;
          return { plan, done, partial, skipped };
        });
        const totalDone = planRows.reduce((s, r) => s + r.done, 0);
        const totalPartial = planRows.reduce((s, r) => s + r.partial, 0);
        const totalSkipped = planRows.reduce((s, r) => s + r.skipped, 0);
        const unlinkedLogs = weekLogs.filter((log) => !log.linkedActionId && !log.linkedPlanId);
        return (
          <section
            aria-label="Resumen unificado de tus planes esta semana"
            style={{
              display: 'grid',
              gap: 12,
              padding: 16,
              borderRadius: 16,
              border: '1px solid rgba(255, 255, 255, 0.08)',
              background: '#14161a',
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#d9b87b' }}>
              01 · Lo que ocurrió
            </span>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#f4f0e8' }}>
              Acciones de tus planes
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              <div style={{ padding: 10, borderRadius: 12, background: '#101113', textAlign: 'center' }}>
                <strong style={{ display: 'block', fontSize: 22, color: '#80c5a5', fontVariantNumeric: 'tabular-nums' }}>{totalDone}</strong>
                <span style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>Realizadas</span>
              </div>
              <div style={{ padding: 10, borderRadius: 12, background: '#101113', textAlign: 'center' }}>
                <strong style={{ display: 'block', fontSize: 22, color: '#d9b87b', fontVariantNumeric: 'tabular-nums' }}>{totalPartial}</strong>
                <span style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>Parcial</span>
              </div>
              <div style={{ padding: 10, borderRadius: 12, background: '#101113', textAlign: 'center' }}>
                <strong style={{ display: 'block', fontSize: 22, color: '#b8bac0', fontVariantNumeric: 'tabular-nums' }}>{totalSkipped}</strong>
                <span style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>No realizadas</span>
              </div>
            </div>
            {unlinkedLogs.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 10,
                  paddingTop: 10,
                  borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                }}
              >
                <div style={{ display: 'grid', gap: 2 }}>
                  <strong style={{ fontSize: 13.5, color: '#f4f0e8' }}>Otras experiencias registradas</strong>
                  <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    {unlinkedLogs.slice(0, 2).map((l) => l.title).join(', ')}
                    {unlinkedLogs.length > 2 ? ` y ${unlinkedLogs.length - 2} más` : ''}
                  </span>
                </div>
                <strong style={{ fontSize: 16, color: '#f4f0e8', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                  {unlinkedLogs.length}
                </strong>
              </div>
            ) : null}
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
              {planRows.map(({ plan, done, partial, skipped }) => {
                const bits = [
                  done > 0 ? `${done} ${done === 1 ? 'realizada' : 'realizadas'}` : null,
                  partial > 0 ? `${partial} ${partial === 1 ? 'parcial' : 'parciales'}` : null,
                  skipped > 0 ? `${skipped} ${skipped === 1 ? 'no hecha' : 'no hechas'}` : null,
                ].filter(Boolean);
                return (
                  <li
                    key={plan.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingTop: 8,
                      borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: 14.5, color: '#f4f0e8' }}>{plan.title}</strong>
                      <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                        {bits.length > 0 ? bits.join(', ') : 'Sin registros esta semana'}
                      </span>
                    </div>
                    <ButtonLink variant="ghost" href={`/planes/${plan.id}`}>
                      Ver plan
                    </ButtonLink>
                  </li>
                );
              })}
            </ul>
            <details style={{ borderTop: '1px solid rgba(255, 255, 255, 0.06)', paddingTop: 10 }}>
              <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#ddb878' }}>
                Revisar indicadores detallados por plan
              </summary>
              <div style={{ display: 'grid', gap: 14, paddingTop: 12 }}>
                {interventionPlans.map((plan) => {
                  const territory = TERRITORY_LABEL[plan.territory ?? 'MENTALIDAD'] ?? territoryParam ?? 'mentalidad';
                  return (
                    <IndicatorCheckin
                      key={plan.id}
                      territory={territory}
                      planId={plan.id}
                      weekStart={viewedWeek}
                      surface="review"
                      planTitle={plan.title}
                      showHeading
                      editable={Boolean(data?.today && viewedWeek && weekEnd && data.today >= viewedWeek && data.today <= weekEnd && !weekClosed)}
                      onOpenOccasions={setOpenOccasions}
                      onActivity={onWrite}
                    />
                  );
                })}
              </div>
            </details>
          </section>
        );
      })() : (
        interventionPlans.map((plan) => {
          const territory = TERRITORY_LABEL[plan.territory ?? 'MENTALIDAD'] ?? territoryParam ?? 'mentalidad';
          return (
            <IndicatorCheckin
              key={plan.id}
              territory={territory}
              planId={plan.id}
              weekStart={viewedWeek}
              surface="review"
              planTitle={plan.title}
              showHeading={false}
              editable={Boolean(data?.today && viewedWeek && weekEnd && data.today >= viewedWeek && data.today <= weekEnd && !weekClosed)}
              onOpenOccasions={setOpenOccasions}
              onActivity={onWrite}
            />
          );
        })
      )}
      {legacyPlans.length > 0 && viewedWeek ? (
        <LegacyCalendarWeekReview
          plans={legacyPlans}
          viewedWeek={viewedWeek}
          weekClosed={weekClosed}
          liveActions={liveActions}
          pausedActions={pausedActions}
          onClosed={() => void load()}
        />
      ) : null}
      {viewedWeek ? (
        <InterventionWeekApplyPanel weekStart={viewedWeek} refreshToken={refreshToken} openOccasions={openOccasions} onApplied={() => void load()} />
      ) : null}
      {!planIdParam && viewedWeek ? (
        <section
          aria-label="02 Lo que aprendiste y 03 Cómo quieres seguir"
          style={{
            display: 'grid',
            gap: 18,
            padding: 18,
            borderRadius: 18,
            border: '1px solid rgba(243, 240, 234, 0.085)',
            background: '#17191c',
            minWidth: 0,
            maxWidth: '100%',
            boxSizing: 'border-box',
          }}
        >
          {/* 02 · Lo que aprendiste */}
          <div style={{ display: 'grid', gap: 10 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--mk-gold)' }}>
              ¿Cómo fue tu semana?
            </span>
            {weekReflections.length > 0 ? (
              <div style={{ display: 'grid', gap: 8 }}>
                {weekReflections.map((ref) => (
                  <blockquote
                    key={`learn-${ref.id}`}
                    style={{
                      margin: 0,
                      padding: '12px 14px',
                      borderRadius: 12,
                      background: '#101113',
                      border: '1px solid rgba(217, 184, 123, 0.18)',
                      display: 'grid',
                      gap: 4,
                    }}
                  >
                    {ref.note ? (
                      <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: 16, lineHeight: 1.48, color: '#f3f0ea' }}>
                        «{ref.note}»
                      </p>
                    ) : null}
                    <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                      {`Tu reflexión, ${longCivilDay(ref.day)}`}
                    </span>
                  </blockquote>
                ))}
              </div>
            ) : null}
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#f3f0ea' }}>
                ¿Qué quieres recordar? <small style={{ fontWeight: 400, color: 'var(--color-text-muted)' }}>Opcional</small>
              </span>
              <textarea
                rows={3}
                maxLength={2000}
                placeholder="Algo que funcionó bien o que quieras conservar…"
                value={reviewNote}
                onChange={(event) => {
                  reviewDraftDirtyRef.current = true;
                  setReviewDirty(true);
                  setReviewNote(event.target.value);
                }}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  borderRadius: 14,
                  border: '1px solid rgba(243, 240, 234, 0.12)',
                  background: '#101113',
                  color: '#f3f0ea',
                  padding: '12px 14px',
                  fontSize: 16,
                  fontFamily: 'inherit',
                }}
              />
            </label>
          </div>

          {/* 03 · Cómo quieres seguir */}
          <div style={{ display: 'grid', gap: 8 }} role="radiogroup" aria-label="Cómo quieres seguir">
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--mk-gold)' }}>
              ¿Qué quieres hacer?
            </span>
            {(
              [
                { value: 'KEEP', label: 'Mantener mi organización', desc: 'Conserva tu rutina y horarios para la próxima semana.' },
                { value: 'ADJUST_NEXT_WEEK', label: 'Ajustar la próxima semana', desc: 'Cambia solo las fechas de la próxima semana sin alterar tu rutina habitual.' },
                { value: 'ADJUST_ROUTINE', label: 'Modificar mi rutina', desc: 'Actualiza tus horarios habituales para las próximas semanas.' },
                { value: 'NO_CHANGE', label: 'Solo guardar mi reflexión', desc: 'Guarda tus notas sin cambiar tu rutina ni la próxima semana.' },
              ] as const
            ).map((opt) => {
              const active = reviewDecision === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    reviewDraftDirtyRef.current = true;
                    setReviewDirty(true);
                    setReviewDecision(opt.value);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: active ? '1px solid #d9b87b' : '1px solid rgba(243, 240, 234, 0.085)',
                    background: active ? 'rgba(217, 184, 123, 0.1)' : '#101113',
                    color: '#f3f0ea',
                    display: 'grid',
                    gap: 3,
                    cursor: 'pointer',
                  }}
                >
                  <strong style={{ fontSize: 14 }}>{opt.label}</strong>
                  <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{opt.desc}</span>
                </button>
              );
            })}
            {reviewDecision === 'ADJUST_NEXT_WEEK' ? (
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#ddb878' }}>
                Alcance: solo fechas concretas de la próxima semana. Tu rutina habitual y el pasado no cambian.
              </p>
            ) : reviewDecision === 'ADJUST_ROUTINE' ? (
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#ddb878' }}>
                Alcance: actualiza tu plantilla habitual para las próximas semanas. Tu historial queda intacto.
              </p>
            ) : null}
          </div>

          {/* 04 · Ajuste opcional (solo si se elige adaptar o se despliega explícitamente) */}
          {(reviewDecision === 'ADJUST_NEXT_WEEK' || showAdjustPanel) ? (
            <div style={{ display: 'grid', gap: 10, paddingTop: 12, borderTop: '1px solid rgba(243, 240, 234, 0.08)' }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--mk-gold)' }}>
                Ajuste opcional
              </span>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>
                Mover una sesión puntual solo modifica la próxima semana. Tu plantilla habitual y tu historial no cambian.
              </p>
              <NextWeekAdjustCard
                viewedWeek={viewedWeek}
                reviewNote={reviewNote}
                onApplied={(summary) => {
                  setReviewSavedMsg(summary);
                  setRefreshToken((n) => n + 1);
                }}
                onSavedOnly={(summary) => {
                  setReviewSavedMsg(summary);
                  setRefreshToken((n) => n + 1);
                }}
              />
            </div>
          ) : null}

          {reviewSavedMsg ? (
            <p style={{ margin: 0, fontSize: 13, color: '#80c5a5' }} role="status">
              {reviewSavedMsg}
            </p>
          ) : null}
          {reviewSaveError ? (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--color-error, #c4252e)' }} role="alert">
              {reviewSaveError}
            </p>
          ) : null}

          <div style={{ display: 'grid', gap: 8 }}>
            {!(reviewDecision === 'ADJUST_NEXT_WEEK' || showAdjustPanel) ? (
              <>
                <Button
                  variant="primary"
                  size="lg"
                  block
                  disabled={!reviewNote.trim() && !reviewDecision}
                  loading={reviewBusy}
                  loadingLabel="Guardando…"
                  onClick={() => void handleSaveGeneralReview()}
                >
                  Guardar revisión
                </Button>
              </>
            ) : null}
            {lifeReview?.decision === 'ADJUST_ROUTINE' ? (
              <ButtonLink variant="secondary" block href="/semana?vista=habitual">
                Ir al editor de mi rutina habitual
              </ButtonLink>
            ) : null}
          </div>
        </section>
      ) : null}
      </div>
      </div>
    </WeekScreenShell>
  );
}
