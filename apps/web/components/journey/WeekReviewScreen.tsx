'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth-storage';
import { weekPeriodLabel } from '@/lib/dashboard-next';
import { fetchPendingInterventionWeek } from '@/lib/intervention-api';
import { journeyCalendar, journeyWeeks, type CalendarPayload } from '@/lib/journey-api';
import { addDays, buildWeekQuery, formatWeekRange, weekOffsetFromStart } from '@/lib/week-screen';
import { fetchWeekPlanEntry } from '@/lib/week-plan-api';
import { fetchDailyReflections, type DailyReflectionDto } from '@/lib/life-v7-api';
import { IndicatorCheckin } from './IndicatorCheckin';
import { InterventionWeekApplyPanel } from './InterventionWeekApplyPanel';
import { LegacyCalendarWeekReview } from './LegacyCalendarWeekReview';
import { WeekScreenShell } from './WeekScreenShell';
import shellStyles from './WeekScreenShell.module.css';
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
  const [weeks, setWeeks] = useState<{ id: string; weekStart: string; note: string | null; snapshot: unknown }[]>([]);
  const [error, setError] = useState('');
  const [screenReady, setScreenReady] = useState(false);
  const [priorPendingWeek, setPriorPendingWeek] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [organizationHref, setOrganizationHref] = useState<string | null>(null);
  const [openOccasions, setOpenOccasions] = useState(0);
  const [weekReflections, setWeekReflections] = useState<DailyReflectionDto[]>([]);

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
      setError(err instanceof Error ? err.message : 'No pudimos cargar la revisión.');
    } finally {
      setScreenReady(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!data?.weekStart || !semanaParam) return;
    setOffset(weekOffsetFromStart(data.weekStart, semanaParam));
  }, [data?.weekStart, semanaParam]);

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
    let cancelled = false;
    fetchDailyReflections(token, { from: viewedWeek, to: weekEnd })
      .then((rows) => {
        if (!cancelled) setWeekReflections(rows);
      })
      .catch(() => {
        if (!cancelled) setWeekReflections([]);
      });
    return () => {
      cancelled = true;
    };
  }, [viewedWeek, weekEnd, refreshToken]);

  const weekSummaryCounts = useMemo(() => {
    if (!data || !viewedWeek || !weekEnd) return null;
    const actionIds = new Set(scopedPlans.flatMap((p) => p.actions.filter((a) => a.active !== false).map((a) => a.id)));
    const planned = scopedPlans.flatMap((p) => p.actions.filter((a) => a.active !== false)).reduce((sum, a) => sum + (a.occasionsPerWeek ?? 1), 0);
    const weekRecs = data.records.filter((r) => actionIds.has(r.actionId) && r.day >= viewedWeek && r.day <= weekEnd);
    const done = weekRecs.filter((r) => r.status === 'DONE').length;
    const skipped = weekRecs.filter((r) => r.status === 'SKIPPED').length;
    const unrecorded = Math.max(0, planned - done - skipped);
    return { done, skipped, unrecorded, planned };
  }, [data, scopedPlans, viewedWeek, weekEnd]);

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
      <header className={styles.intro}>
        <p className={styles.kicker}>Revisión semanal</p>
        <h1 className={styles.introTitle}>
          {interventionPlans.length === 1 ? interventionPlans[0]!.title : 'Mira atrás para seguir adelante.'}
        </h1>
        {viewedWeek && weekEnd ? <p className={styles.meta}>{formatWeekRange(viewedWeek, weekEnd)} · Los registros son un punto de partida, no una nota sobre tu vida.</p> : null}
        {organizationHref ? (
          <ButtonLink variant="ghost" className={styles.alignStart} href={organizationHref}>
            Revisar la organización
          </ButtonLink>
        ) : null}
      </header>
      {weekSummaryCounts && weekSummaryCounts.planned > 0 && interventionPlans.length === 0 ? (
        <section
          aria-label="Resumen de registros de la semana"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '10px',
            padding: '14px',
            borderRadius: '16px',
            border: '1px solid rgba(122, 201, 156, 0.2)',
            background: 'radial-gradient(120% 90% at 0% 0%, rgba(122, 201, 156, 0.09) 0%, #14161a 70%)',
          }}
        >
          <div style={{ display: 'grid', gap: '3px' }}>
            <strong style={{ fontFamily: 'var(--font-display, "Barlow Condensed", sans-serif)', fontSize: '30px', lineHeight: 1, color: '#8fd4ab' }}>
              {weekSummaryCounts.done}
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Realizadas</span>
          </div>
          <div style={{ display: 'grid', gap: '3px' }}>
            <strong style={{ fontFamily: 'var(--font-display, "Barlow Condensed", sans-serif)', fontSize: '30px', lineHeight: 1, color: '#ddb878' }}>
              {weekSummaryCounts.skipped}
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>No realizadas</span>
          </div>
          <div style={{ display: 'grid', gap: '3px' }}>
            <strong style={{ fontFamily: 'var(--font-display, "Barlow Condensed", sans-serif)', fontSize: '30px', lineHeight: 1, color: '#f3f1ed' }}>
              {weekSummaryCounts.unrecorded}
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Sin registro</span>
          </div>
        </section>
      ) : null}
      {weekReflections.length > 0 ? (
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
              <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{ref.day}</span>
              {ref.note ? (
                <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: '16px', lineHeight: 1.45, color: '#f3f1ed' }}>
                  “{ref.note}”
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
        <section className={styles.empty}>
          <h2 className={styles.emptyTitle}>Sin plan en marcha en esta vista</h2>
          <p className={styles.prose}>Activa un plan o elige otro desde Inicio.</p>
        </section>
      ) : null}
      <div className={styles.flow}>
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
              showHeading={interventionPlans.length > 1}
              editable={Boolean(data?.today && viewedWeek && weekEnd && data.today >= viewedWeek && data.today <= weekEnd && !weekClosed)}
              onOpenOccasions={setOpenOccasions}
              onActivity={onWrite}
            />
          );
        })}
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
      </div>
    </WeekScreenShell>
  );
}
