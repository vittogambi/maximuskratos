'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { civilDayLabel, dashboardNextStep, type DashboardNext } from '@/lib/dashboard-next';
import { homeHeroUsesOccasion, selectHomeOccasions, type HomeOccasion } from '@/lib/home-today';
import { homeWeekStrip, type HomeWeekStripItem } from '@/lib/home-week-strip';
import {
  dismissContinuity,
  fetchDashboard,
  fetchOccasionSummary,
  fetchReturnReading,
  journeyCalendar,
  JourneyApiError,
  saveRecord,
  transitionPlanStage,
  type CalendarPayload,
  type MatrixPlan,
  type MatrixRow,
  type MemberDashboard,
  type OccasionSummaryPayload,
  type ReturnReading,
} from '@/lib/journey-api';
import { fetchWeekPlanEntry, fetchWeekPlanWeek, type WeekPlanEntryView, type WeekPlanWeekView } from '@/lib/week-plan-api';
import {
  applyLifeWeekEntry,
  freshAlternatives,
  freshPrimary,
  homePattern,
  homeToolAlternatives,
  lifeHomeWeekAction,
  matrixAddsContext,
} from '@/features/home/home-composition';
import { readFoundationAccess } from '@/lib/foundation-access';
import { fetchAuthed } from '@/lib/api';
import { habitualHomeSummary, pendingSessionPhrase, type HabitualHomeSummary } from '@/features/home/habitual-home';
import { getLife, postLife } from '@/lib/life/life-client';
import { carryInOvernightSessions, overlayWeek, snapshotFromDatedWeek, weekSessions } from '@/lib/life/life-overlay';
import { commandKey, toInventoryActivity } from '@/lib/life/present';
import { projectAgenda, withMondayCarryIn } from '@/lib/life/agenda';
import { LifeHome } from '@/features/home/LifeHome';
import { formatMinutes } from '@/lib/life/time';
import { addIsoDays } from '@/lib/life/life-week';
import type { SnapshotResponse, TemplateResponse } from '@/lib/life/life-types';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';
import { readWelcomePass, territoryHref } from '@/lib/welcome';
import { fetchDesign } from '@/lib/intervention-api';
import { DESIGN_STEPS } from '@/lib/plan-design';
import { preparingPlanHref } from '@/lib/design-resume';
import { buildWeekAgenda } from '@/lib/life/week-agenda';
import { useDayClock } from '@/lib/dates/calendar-clock';
import { findCurrentOrNextBlock } from '@/lib/dates/day-timeline';
import { AppIcon } from '@/components/app-icon';
import { MkIcon } from '@/components/ui/MkIcon';
import { TerritoryOverview } from '@/features/profile/TerritoryOverview';
import { ExplorationWidget } from '@/features/profile/ExplorationWidget';
import { MemberError, MemberLoading, MemberNote } from '@/components/member/MemberState';
import { memberSectionGeneration, peekHomeSection, rememberedMemberAccountId, writeHomeSection } from '@/lib/member-section-cache';
import { JourneyMatrix } from '@/components/member/JourneyMatrix';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import {
  TodayCommitmentWidget,
  ContinuityCard,
  WeeklyPulseWidget,
  buildCalendarWeekCadence,
} from '@/components/widgets';
import styles from './StartDashboard.module.css';

function matrixPlanById(rows: MatrixRow[], planId: string | null | undefined): MatrixPlan | null {
  if (!planId) return null;
  const row = rows.find((item) => item.plan?.id === planId);
  return row?.plan ?? null;
}

function presentHomeNext(next: DashboardNext): { title: string; body: string | null } {
  const repeatedAction = next.description.match(/^Tu próxima acción es: (.+)\.$/);
  if (repeatedAction) {
    return { title: repeatedAction[1], body: 'Regístrala en el día que corresponde.' };
  }
  if ((next.kind === 'active' || next.kind === 'maintenance') && next.title === 'Tu siguiente paso') {
    const body = next.description === 'No tienes otra acción programada por ahora.'
      ? 'Abre la semana y elige el día que quieres registrar.'
      : next.description;
    return { title: 'Continúa tu semana', body };
  }
  if (next.kind === 'draft' && next.planId && next.primaryHref?.startsWith('/disenar/')) {
    return { title: next.title, body: next.description?.trim() ? next.description : null };
  }
  return { title: next.title, body: next.description || null };
}

function exploredMatrixRows(rows: MatrixRow[]): MatrixRow[] {
  return rows.filter((row) => row.discover.state !== 'NOT_STARTED' || row.discover.settled > 0);
}

function resumeTerritory(rows: MatrixRow[]): MatrixRow | null {
  const started = exploredMatrixRows(rows);
  if (!started.length) return null;
  return [...started].sort((a, b) => {
    const rank = (row: MatrixRow) => (row.discover.state === 'PARTIAL' ? 0 : row.discover.state === 'EXPLORED' ? 1 : 2);
    const ratio = (row: MatrixRow) => (row.discover.required > 0 ? row.discover.settled / row.discover.required : 1);
    return rank(a) - rank(b) || ratio(a) - ratio(b);
  })[0];
}

function plansLinkLabel(otherActivePlans: number, hasFocusInCard: boolean): string {
  const total = hasFocusInCard ? otherActivePlans + 1 : otherActivePlans;
  if (total <= 1) return 'Ver tu plan';
  return `Ver tus ${total} planes`;
}

const HOME_WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function productDateLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [year, month, day] = iso.split('-').map(Number);
  const weekday = HOME_WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday} ${civilDayLabel(iso)}`;
}

function HomeUpcoming({ items }: { items: HomeOccasion[] }) {
  if (!items.length) return null;
  return (
    <section className="mk-home-upcoming" aria-label="Lo próximo">
      <h2 className="mk-home-upcoming__title">Lo próximo</h2>
      <ul className="mk-home-upcoming__list">
        {items.map((item) => (
          <li key={`${item.actionId}-${item.day}`}>
            <Link href={`/semana?dia=${item.day}&planId=${encodeURIComponent(item.planId)}`}>
              <span className="mk-home-upcoming__when">{civilDayLabel(item.day)}</span>
              <span className="mk-home-upcoming__name">{item.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NextStepCardSkeleton() {
  return (
    <section className={styles.heroCard} aria-label="Siguiente paso" aria-busy="true">
      <div className="mk-mx-skeleton" aria-hidden>
        <span />
        <span />
        <span />
      </div>
    </section>
  );
}

function NextStepCard({
  next,
  data,
  resuming,
  suppressDuplicateWeekCta = false,
  weekAction,
  onResume,
}: {
  next: DashboardNext;
  data: MemberDashboard;
  resuming: boolean;
  suppressDuplicateWeekCta?: boolean;
  weekAction: { href: string; label: string } | null;
  onResume: () => void;
}) {
  const presented = presentHomeNext(next);
  const isEmptyStart = next.kind === 'empty';
  const title = isEmptyStart ? 'Tu punto de partida' : presented.title;
  const body = isEmptyStart
    ? 'Empieza por lo que necesitas hoy.'
    : suppressDuplicateWeekCta && next.kind === 'organized'
      ? 'Si quieres dar seguimiento a un cambio concreto, puedes crear un plan sin perder tu agenda.'
      : presented.body;
  const showPlansLink = data.otherActivePlans > 0;
  const showPrimaryLink = Boolean(next.primaryHref && !(suppressDuplicateWeekCta && next.kind === 'organized'));

  return (
    <section className={styles.heroCard} aria-label="Siguiente paso">
      {next.eyebrow && !isEmptyStart ? <p className={styles.eyebrow}>{next.eyebrow}</p> : null}
      <h2 className={styles.heroTitle}>{title}</h2>
      {body ? <p className={styles.heroBody}>{body}</p> : null}
      {isEmptyStart ? (
        <nav className={styles.actions} aria-label="Por dónde empezar">
          {weekAction ? (
            <ButtonLink variant="primary" href={weekAction.href}>
              {weekAction.label}
            </ButtonLink>
          ) : null}
          <ButtonLink variant="secondary" href="/disenar">Crear un plan</ButtonLink>
          <ButtonLink variant="secondary" href="/explorar">Explorar con preguntas</ButtonLink>
          <ButtonLink variant="ghost" href="/ikigai/empezar">Explorar mi IKIGAI</ButtonLink>
          <ButtonLink variant="ghost" href="/proposito">Definir mi dirección</ButtonLink>
        </nav>
      ) : (
        <div className={styles.actions}>
          {next.resumePaused && next.planId ? (
            <>
              <Button variant="primary" loading={resuming} loadingLabel="Retomando" onClick={onResume}>
                {next.primaryAction}
              </Button>
              {next.secondaryHref ? (
                <ButtonLink variant="ghost" href={next.secondaryHref}>
                  {next.secondaryAction}
                </ButtonLink>
              ) : null}
            </>
          ) : showPrimaryLink && next.primaryHref ? (
            <ButtonLink variant="primary" href={next.primaryHref}>
              {next.primaryAction}
            </ButtonLink>
          ) : !suppressDuplicateWeekCta ? (
            <Button
              variant="primary"
              onClick={() => {
                const node = document.getElementById('recorrido');
                node?.scrollIntoView({ block: 'start' });
                node?.focus();
              }}
            >
              {next.primaryAction}
            </Button>
          ) : null}
          {!next.resumePaused && next.secondaryHref ? (
            <ButtonLink variant="secondary" href={next.secondaryHref}>
              {next.secondaryAction}
            </ButtonLink>
          ) : null}
        </div>
      )}
      {showPlansLink ? (
        <p className={styles.plansLink}>
          <Link className={styles.textLink} href="/planes">
            {plansLinkLabel(data.otherActivePlans, Boolean(next.planId))}
          </Link>
        </p>
      ) : null}
    </section>
  );
}

export function StartDashboard({ lifeEnabled = false }: { lifeEnabled?: boolean }) {
  const { user } = useAuthSession();
  const accountId = user?.id ?? rememberedMemberAccountId();
  const [data, setData] = useState<MemberDashboard | null>(null);
  const [retorno, setRetorno] = useState<ReturnReading | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [secondaryReady, setSecondaryReady] = useState(false);
  const [lifeAccess, setLifeAccess] = useState<'skip' | 'loading' | 'open' | 'confirmed'>('skip');
  const [habit, setHabit] = useState<HabitualHomeSummary | null>(null);
  const [habitError, setHabitError] = useState(false);
  const [todayOpen, setTodayOpen] = useState<{ day: string; name: string; minutes: number } | null>(null);
  const [lifeTemplate, setLifeTemplate] = useState<TemplateResponse | null>(null);
  const [lifeSnapshot, setLifeSnapshot] = useState<SnapshotResponse | null>(null);
  const [previousLifeWeek, setPreviousLifeWeek] = useState<SnapshotResponse | null>(null);
  const [lifeWeekError, setLifeWeekError] = useState(false);
  const [preparingWeek, setPreparingWeek] = useState(false);
  const openKey = useRef<string | null>(null);
  const [resuming, setResuming] = useState(false);
  const [dismissedContinuityId, setDismissedContinuityId] = useState<string | null>(null);
  const [dismissingContinuity, setDismissingContinuity] = useState(false);
  const [weekEntry, setWeekEntry] = useState<WeekPlanEntryView['entry'] | null>(null);
  const [weekPlanView, setWeekPlanView] = useState<WeekPlanWeekView | null>(null);
  const [calendar, setCalendar] = useState<CalendarPayload | null>(null);
  const [summary, setSummary] = useState<OccasionSummaryPayload | null>(null);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const nowMin = useDayClock(calendar?.today, calendar?.timezone);
  const [draftFacts, setDraftFacts] = useState<{ planId: string; change: string; step: 1 | 2 | 3 | 4 | 5 } | null>(null);
  const [justDone, setJustDone] = useState<{
    title: string;
    actionId: string;
    day: string;
    previousStatus: string;
    confirmedRevision: number | null;
    seq: number;
  } | null>(null);
  const markingRef = useRef(false);
  const mutationSeqRef = useRef(0);
  const loadGenRef = useRef(0);

  useLayoutEffect(() => {
    const cached = peekHomeSection(accountId);
    if (!cached) return;
    setData(cached.data);
    setRetorno(cached.retorno);
    setWeekEntry(cached.weekEntry);
    setWeekPlanView(cached.weekPlanView);
    setCalendar(cached.calendar);
    setSummary(cached.summary);
    setLifeAccess(cached.lifeAccess);
    setHabit(cached.habit);
    setLifeTemplate(cached.lifeTemplate);
    setLifeSnapshot(cached.lifeSnapshot);
    setTodayOpen(cached.todayOpen);
    setDashboardLoading(false);
    setSecondaryReady(true);
  }, [accountId]);

  const load = useCallback(() => {
    const reqId = ++loadGenRef.current;
    const cacheGen = memberSectionGeneration();
    const isCurrent = () => reqId === loadGenRef.current && cacheGen === memberSectionGeneration();
    const token = getAccessToken();
    if (!token) {
      setData(null);
      setRetorno(null);
      setWeekEntry(null);
      setWeekPlanView(null);
      setCalendar(null);
      setSummary(null);
      setError('Inicia sesión para ver tu recorrido.');
      setDashboardLoading(false);
      setSecondaryReady(true);
      setLifeAccess('skip');
      setHabit(null);
      setLifeTemplate(null);
      setLifeSnapshot(null);
      setHabitError(false);
      return;
    }
    const cached = peekHomeSection(accountId);
    if (!cached) {
      setDashboardLoading(true);
      setSecondaryReady(false);
    }
    setError(null);
    const sliceOn = lifeEnabled || lifeSliceEnabled();
    if (!cached) setLifeAccess(sliceOn ? 'loading' : 'skip');
    if (!sliceOn) {
      // Life is off in this environment: keep WeekPlan entry points.
    } else {
      void readFoundationAccess(token)
        .then(async (access) => {
          if (!isCurrent()) return;
          if (access.status === 'unauthenticated') {
            setLifeAccess('skip');
            setHabit(null);
            return;
          }
          if (access.status === 'off' || access.status === 'error') {
            setLifeAccess('open');
            setHabit(null);
            return;
          }
          const confirmed =
            access.status === 'allowed' || access.status === 'admin' || Boolean(access.confirmed);
          setLifeAccess(confirmed ? 'confirmed' : 'open');
          if (!confirmed) {
            setHabit(null);
            setHabitError(false);
            return;
          }
          const response = await fetchAuthed(token, '/api/v1/life/template');
          if (!isCurrent()) return;
          if (!response.ok) {
            setHabit(null);
            setHabitError(true);
            return;
          }
          setHabitError(false);
          const templateBody = (await response.json()) as TemplateResponse;
          if (!isCurrent()) return;
          setLifeTemplate(templateBody);
          setHabit(habitualHomeSummary(templateBody));
          const week = await fetchAuthed(token, '/api/v1/life/snapshot');
          if (!isCurrent()) return;
          if (!week.ok) {
            setTodayOpen(null);
            setLifeSnapshot(null);
            setLifeWeekError(true);
            return;
          }
          setLifeWeekError(false);
          const snapshot = (await week.json()) as SnapshotResponse;
          if (!isCurrent()) return;
          setLifeSnapshot(snapshot);
          const previousMonday = addIsoDays(snapshot.weekStart, -7);
          const previous = await fetchAuthed(token, `/api/v1/life/week?weekStart=${previousMonday}`);
          if (!isCurrent()) return;
          if (previous.ok) {
            setPreviousLifeWeek(snapshotFromDatedWeek(await previous.json(), snapshot.today));
          } else {
            setPreviousLifeWeek(null);
          }
          if (snapshot.mode !== 'REALIZED') {
            setTodayOpen(null);
            return;
          }
          const open = snapshot.activities.flatMap((activity) =>
            (activity.occurrences ?? []).map((occ) => ({ activity, occ })),
          ).find((row) => row.occ.plannedDay === snapshot.today && !row.occ.plannedStart && row.occ.status !== 'CANCELLED');
          setTodayOpen(open
            ? { day: snapshot.today, name: open.activity.policy?.title ?? 'Sesión', minutes: open.occ.nominalMinutes ?? 0 }
            : null);
        })
        .catch(() => {
          if (!isCurrent()) return;
          setLifeAccess('open');
          setHabit(null);
        });
    }

    void fetchDashboard(token)
      .then((dashboard) => {
        if (!isCurrent()) return;
        setData(dashboard);
        setError(null);
        setDashboardLoading(false);
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return;
        const status = err instanceof JourneyApiError ? err.status : 0;
        setError(
          status === 401 || status === 403
            ? 'Tu sesión venció. Inicia sesión para ver tu recorrido.'
            : 'No se pudo leer tu recorrido.',
        );
        setDashboardLoading(false);
      });

    void Promise.all([
      fetchReturnReading(token).catch(() => null),
      fetchWeekPlanEntry(token).catch(() => null),
      journeyCalendar(token).catch(() => null),
    ])
      .then(([reading, weekPlan, nextCalendar]) => {
        if (!isCurrent()) return;
        setRetorno(reading);
        setWeekEntry(weekPlan?.entry ?? null);
        setCalendar(nextCalendar);
        setSecondaryReady(true);
        if (nextCalendar?.weekStart) {
          void fetchOccasionSummary(token, nextCalendar.weekStart).then((next) => {
            if (isCurrent()) setSummary(next);
          }).catch(() => {
            if (isCurrent()) setSummary(null);
          });
        }
        if (weekPlan?.entry?.currentWeekOrganized && weekPlan.entry.currentWeekStart) {
          void fetchWeekPlanWeek(token, weekPlan.entry.currentWeekStart).then((view) => {
            if (isCurrent()) setWeekPlanView(view);
          }).catch(() => {
            if (isCurrent()) setWeekPlanView(null);
          });
        } else {
          setWeekPlanView(null);
        }
      })
      .catch(() => {
        if (!isCurrent()) return;
        setRetorno(null);
        setWeekEntry(null);
        setSecondaryReady(true);
      });
  }, [lifeEnabled, user?.id]);

  useEffect(() => {
    const cached = peekHomeSection(accountId);
    if (!cached) {
      setData(null);
      setRetorno(null);
      setWeekEntry(null);
      setCalendar(null);
      setSummary(null);
    }
    load();
  }, [load, accountId]);

  useEffect(() => {
    if (!accountId || !data || dashboardLoading) return;
    if (lifeAccess === 'loading') return;
    writeHomeSection({
      userId: accountId,
      data,
      retorno,
      weekEntry,
      weekPlanView,
      calendar,
      summary,
      lifeAccess,
      habit,
      lifeTemplate,
      lifeSnapshot,
      todayOpen,
    }, memberSectionGeneration());
  }, [accountId, data, dashboardLoading, retorno, weekEntry, weekPlanView, calendar, summary, lifeAccess, habit, lifeTemplate, lifeSnapshot, todayOpen]);

  useEffect(() => {
    const token = getAccessToken();
    const row = data?.matrix?.find((item) => item.plan?.stage === 'PREPARING');
    if (!token || !row?.plan) {
      setDraftFacts(null);
      return;
    }
    const planId = row.plan.id;
    let cancel = false;
    void fetchDesign(token, row.territory, planId)
      .then((view) => {
        if (cancel) return;
        setDraftFacts({
          planId,
          change: view.change?.text?.trim() ?? '',
          step: view.resumeStep,
        });
      })
      .catch(() => {
        if (!cancel) setDraftFacts(null);
      });
    return () => {
      cancel = true;
    };
  }, [data]);

  if ((dashboardLoading && !data) || (lifeAccess === 'loading' && !lifeTemplate && !data)) {
    return <MemberLoading label="Cargando tu inicio" />;
  }

  if (!data?.matrix) {
    const detail =
      error === 'Inicia sesión para ver tu recorrido.' || error === 'Tu sesión venció. Inicia sesión para ver tu recorrido.'
        ? error
        : 'No pudimos leer tu recorrido. Revisa tu conexión e inténtalo de nuevo.';
    return (
      <MemberError
        title="No pudimos cargar tu inicio"
        message={detail}
        onRetry={() => void load()}
      />
    );
  }

  const next = secondaryReady
    ? dashboardNextStep(data.matrix, retorno, { reviewAt: data.cycle?.reviewAt ?? null, weekStart: data.weekStart ?? null }, weekEntry)
    : null;
  const weekAction = lifeHomeWeekAction({
    lifeEnabled: lifeAccess !== 'skip',
    loading: false,
    foundationConfirmed: lifeAccess === 'confirmed',
  });
  const focusPlan = next ? matrixPlanById(data.matrix, next.planId) : null;
  const weekFacts = next ? homeWeekStrip(focusPlan, data.weekStart) : null;
  const direction = data.cycle?.directionStatement?.trim() || null;
  const occasions = calendar ? selectHomeOccasions(calendar) : { today: [], upcoming: [] };
  const featured = homeHeroUsesOccasion(next?.kind, occasions.today.length) ? (occasions.today[0] ?? null) : null;
  const planDesignDraft =
    next?.kind === 'draft' && Boolean(next.primaryHref?.startsWith('/disenar/'));
  const showHomeDate = Boolean(
    calendar?.today &&
      !planDesignDraft &&
      (featured ||
        occasions.today.length > 0 ||
        next?.kind === 'organized' ||
        next?.kind === 'active' ||
        next?.kind === 'maintenance' ||
        next?.kind === 'records' ||
        next?.kind === 'review'),
  );
  const summaryItems: HomeWeekStripItem[] = summary
    ? ([
        summary.done > 0 ? { key: 'done', count: summary.done, label: summary.done === 1 ? 'hecha' : 'hechas', tone: 'success' as const } : null,
        summary.noInformation > 0 ? { key: 'open', count: summary.noInformation, label: 'sin anotar', tone: 'neutral' as const } : null,
        summary.upcoming > 0 ? { key: 'ahead', count: summary.upcoming, label: 'por delante', tone: 'muted' as const } : null,
      ] as Array<HomeWeekStripItem | null>).filter((item): item is HomeWeekStripItem => Boolean(item))
    : (weekFacts?.items ?? []);

  const weekPeriod = summary
    ? `Semana del ${civilDayLabel(summary.weekStart)} a ${civilDayLabel(summary.weekEnd)}`
    : (weekFacts?.period ?? null);
  const showPulseWidget = Boolean(
    (summary && (summary.totalCounted > 0 || summary.done > 0)) ||
      summaryItems.length > 0 ||
      next?.meta,
  );
  const cadence = buildCalendarWeekCadence(calendar);
  const pattern = homePattern(data.matrix, weekEntry, data.cycle?.directionStatement ?? null);
  const showMatrix = matrixAddsContext(pattern, data.matrix);
  const welcomeIntent = user?.welcome?.status === 'completed' || user?.welcome?.status === 'skipped'
    ? user.welcome.intent
    : null;
  const welcomePending = user ? readWelcomePass(user.id)?.pending === true : false;
  const pulseLegendParts = summary
    ? [
        summary.noInformation > 0 ? `${summary.noInformation} sin anotar` : null,
        summary.upcoming > 0 ? `${summary.upcoming} por delante` : null,
        summary.skipped > 0 ? `${summary.skipped} omitidas` : null,
      ].filter((part): part is string => Boolean(part))
    : [];

  const refreshWeek = async (token: string) => {
    const [nextCalendar, nextSummary] = await Promise.all([
      journeyCalendar(token).catch(() => calendar),
      calendar?.weekStart ? fetchOccasionSummary(token, calendar.weekStart).catch(() => summary) : Promise.resolve(summary),
    ]);
    setCalendar(nextCalendar);
    setSummary(nextSummary);
  };

  const handleMarkToday = () => {
    const token = getAccessToken();
    if (!token || !featured || markingRef.current) return;
    markingRef.current = true;
    setMarking(true);
    setMarkError(null);
    const target = featured;
    const priorRecord = calendar?.records.find(
      (r) => r.actionId === target.actionId && r.day === target.day,
    );
    const previousStatus = priorRecord?.status ?? 'PENDING';
    const expectedRevision = typeof priorRecord?.revision === 'number' ? priorRecord.revision : null;
    const seq = ++mutationSeqRef.current;

    void saveRecord(token, { actionId: target.actionId, day: target.day, status: 'DONE', expectedRevision })
      .then(async (saved) => {
        if (mutationSeqRef.current !== seq) return;
        setMarkError(null);
        setJustDone({
          title: target.title,
          actionId: target.actionId,
          day: target.day,
          previousStatus,
          confirmedRevision: typeof saved?.revision === 'number' ? saved.revision : null,
          seq,
        });
        await refreshWeek(token);
      })
      .catch(async (err) => {
        if (err instanceof JourneyApiError && err.status === 409) {
          setMarkError('Este registro cambió en otra ventana. Actualizamos tu semana con el estado vigente.');
          await refreshWeek(token);
          return;
        }
        setMarkError('No se pudo anotar. Sigue pendiente.');
      })
      .finally(() => {
        markingRef.current = false;
        setMarking(false);
      });
  };

  const handleUndoToday = () => {
    const token = getAccessToken();
    if (!token || !justDone || markingRef.current) return;
    if (justDone.seq !== mutationSeqRef.current) return;
    markingRef.current = true;
    const prev = justDone;
    const seq = ++mutationSeqRef.current;
    setJustDone(null);
    setMarkError(null);
    void saveRecord(token, {
      actionId: prev.actionId,
      day: prev.day,
      status: prev.previousStatus,
      expectedRevision: prev.confirmedRevision ?? null,
    })
      .then(async () => {
        if (mutationSeqRef.current !== seq) return;
        await refreshWeek(token);
      })
      .catch(async (err) => {
        if (err instanceof JourneyApiError && err.status === 409) {
          setMarkError('Este registro cambió en otra ventana. Actualizamos tu semana con el estado vigente.');
          await refreshWeek(token);
          return;
        }
        setMarkError('No se pudo deshacer el registro.');
      })
      .finally(() => {
        markingRef.current = false;
      });
  };

  const isQuietActiveDay = Boolean(
    !featured &&
      calendar &&
      occasions.today.length === 0 &&
      next &&
      (next.kind === 'active' || next.kind === 'maintenance' || next.kind === 'records'),
  );
  const mergeQuietIntoPulse = isQuietActiveDay && showPulseWidget;

  const handleDismissContinuity = (stableKey: string, expiresDigest: string) => {
    const token = getAccessToken();
    if (!token || dismissingContinuity) return;
    setDismissingContinuity(true);
    void dismissContinuity(token, { stableKey, expiresDigest, outcome: 'DISMISSED' })
      .then(() => {
        setDismissedContinuityId(stableKey);
      })
      .finally(() => setDismissingContinuity(false));
  };

  const handlePostponeContinuity = (stableKey: string, expiresDigest: string) => {
    const token = getAccessToken();
    if (!token || dismissingContinuity) return;
    const base = calendar?.today ?? new Date().toISOString().slice(0, 10);
    const dt = new Date(`${base}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 3);
    const postponedUntil = dt.toISOString().slice(0, 10);
    setDismissingContinuity(true);
    void dismissContinuity(token, { stableKey, expiresDigest, outcome: 'POSTPONED', postponedUntil })
      .then(() => {
        setDismissedContinuityId(stableKey);
      })
      .finally(() => setDismissingContinuity(false));
  };

  const continuityHref = data.continuity?.primary?.actions[0]?.href ?? null;
  const sameOrganizationReview = Boolean(
    data.continuity?.primary?.type === 'ORGANIZATION_REVIEW_DUE' &&
      next?.kind === 'review' &&
      continuityHref?.split('?')[0] === '/semana/organizacion' &&
      next.href?.split('?')[0] === '/semana/organizacion',
  );
  const showContinuity = Boolean(
    data.continuity?.primary &&
      data.continuity.primary.level !== 'NONE' &&
      data.continuity.primary.id !== dismissedContinuityId &&
      !sameOrganizationReview &&
      !(
        !featured &&
        !isQuietActiveDay &&
        next?.href &&
        continuityHref === next.href
      ),
  );
  const hasContinuityLeadingAction = Boolean(showContinuity && data.continuity?.primary?.actions[0]?.href);

  const agendaNowBlock = (() => {
    if (!weekPlanView?.organization || !calendar?.today) return null;
    const days = buildWeekAgenda(
      weekPlanView.organization.payload,
      weekPlanView.weekStart,
      weekPlanView.today,
      weekPlanView.catalog,
      weekPlanView.previousWeekPayload,
      { hideRegistrableActionIds: new Set(weekPlanView.registrableActionIds ?? []) },
    );
    const todayDay = days.find((d) => d.day === calendar.today) ?? null;
    return findCurrentOrNextBlock(todayDay, nowMin);
  })();

  const lifeActivities = (lifeTemplate?.activities ?? [])
    .filter((row) => !row.archivedAt)
    .map(toInventoryActivity)
    .filter((row) => row.incorporation === 'INCORPORATED');
  const previousSunday = lifeSnapshot ? addIsoDays(lifeSnapshot.weekStart, -1) : null;
  const lifeShown = overlayWeek(lifeActivities, lifeSnapshot);
  const lifeCarrySessions =
    previousSunday ? carryInOvernightSessions(lifeActivities, previousLifeWeek, previousSunday) : [];
  const lifeProjection = lifeTemplate
    ? withMondayCarryIn(
        projectAgenda(lifeShown, undefined, { includeCarried: !lifeSnapshot || lifeSnapshot.mode === 'ABSENT' }),
        lifeShown,
        lifeCarrySessions,
      )
    : null;
  const lifeSessions = weekSessions(lifeActivities, lifeSnapshot);
  const lifeOpen = lifeSessions.find((row) => row.iso === lifeTemplate?.today && !row.start && row.status !== 'CANCELLED');
  const lifeNext = lifeOpen
    ? {
        href: `/semana?vista=reloj&lifeDia=${lifeOpen.day ?? 1}&sesion=${lifeOpen.id}`,
        title: `${lifeOpen.name} · ${formatMinutes(lifeOpen.minutes)}`,
        detail: 'Poner hora',
      }
    : null;
  const lifeAgenda = lifeProjection?.days.find((row) => row.day === (lifeTemplate ? Number(new Date(`${lifeTemplate.today}T12:00:00Z`).getUTCDay() || 7) : 0))?.clock ?? [];

  async function prepareWeekFromHome() {
    const access = getAccessToken();
    if (!access || !lifeTemplate || preparingWeek) return;
    if (!openKey.current) openKey.current = commandKey('open');
    setPreparingWeek(true);
    const result = await postLife(access, '/life/weeks/open', { commandKey: openKey.current, weekStart: lifeTemplate.weekStart });
    if (!result.unknown && result.status < 400 && result.body.mode === 'REALIZED') {
      setLifeSnapshot(result.body as unknown as SnapshotResponse);
      setLifeWeekError(false);
      openKey.current = null;
    } else if (result.unknown || result.status === 0) {
      const fresh = await getLife(access, '/life/snapshot');
      if (!fresh.unknown && fresh.status < 400 && fresh.body.mode === 'REALIZED') {
        setLifeSnapshot(fresh.body as unknown as SnapshotResponse);
        openKey.current = null;
        setLifeWeekError(false);
      }
    }
    setPreparingWeek(false);
  }

  async function refreshLifeFromHome() {
    const access = getAccessToken();
    if (!access) return;
    const [tplRes, snapRes] = await Promise.all([
      fetchAuthed(access, '/api/v1/life/template').catch(() => null),
      fetchAuthed(access, '/api/v1/life/snapshot').catch(() => null),
    ]);
    if (tplRes?.ok) {
      const tpl = (await tplRes.json()) as TemplateResponse;
      setLifeTemplate(tpl);
      setHabit(habitualHomeSummary(tpl));
      setHabitError(false);
    }
    if (snapRes?.ok) {
      const snap = (await snapRes.json()) as SnapshotResponse;
      setLifeSnapshot(snap);
      setLifeWeekError(false);
    }
  }

  // V7-A: Unify Inicio — whenever the member has their real Life template & projection,
  // ALWAYS render the single living LifeHome (with or without active plans, direction, or diagnostics),
  // so activating a plan NEVER drops Mi día / agenda or swaps to the legacy matrix board.
  if (lifeTemplate && lifeProjection) {
    const exploredCount = data.matrix.filter((row) => row.discover.state === 'EXPLORED').length;
    const inProgressCount = data.matrix.filter((row) => row.discover.state === 'PARTIAL').length;
    const draftMatrixRow = data.matrix.find((row) => row.plan?.stage === 'PREPARING') ?? null;
    const lifeDraftPlan = draftMatrixRow?.plan
      ? {
          id: draftMatrixRow.plan.id,
          title: draftMatrixRow.plan.title,
          href: preparingPlanHref(draftMatrixRow.plan.id, draftMatrixRow.territory),
        }
      : null;
    const primaryCont = showContinuity ? data.continuity?.primary ?? null : null;
    const contAction = primaryCont?.actions[0] ?? null;
    const safeContHref =
      contAction?.href && !contAction.href.startsWith('/semana/organizacion')
        ? contAction.href
        : null;
    const lifeContinuity = primaryCont
      ? {
          id: primaryCont.id,
          headline: primaryCont.title,
          summary: primaryCont.because,
          action: safeContHref && contAction ? { label: contAction.label, href: safeContHref } : null,
        }
      : null;
    const lifeReturnHeadline =
      retorno && typeof retorno.daysAway === 'number' && retorno.daysAway >= 7 && retorno.headline
        ? retorno.headline
        : null;

    return (
      <div className={`mk-mx-wrap ${styles.wrap}`} data-life-access={lifeAccess}>
        <h1 className="mk-mx-sr-only">Inicio</h1>
        <div className={`${styles.arrival} ${styles.arrivalLife}`}>
          {welcomePending ? (
            <p className={styles.pending} role="status">No pudimos guardar la introducción. Puedes seguir desde aquí.</p>
          ) : null}
          <LifeHome
            today={lifeTemplate.today}
            weekStart={lifeTemplate.weekStart}
            absent={!lifeSnapshot || lifeSnapshot.mode === 'ABSENT'}
            projection={lifeProjection}
            next={lifeNext}
            agenda={lifeAgenda}
            unquantifiedActivities={lifeActivities
              .filter((act) => act.schedule.kind === 'unquantified')
              .map((act) => ({ id: act.id, name: act.name, type: act.type }))}
            pending={lifeSessions.filter((row) => row.day === null).map((row) => ({
              id: row.id,
              name: row.name,
              minutes: row.minutes,
              type: row.type,
              href: `/semana?vista=reloj&sesion=${row.id}`,
            }))}
            directionStatement={direction ?? null}
            calendar={calendar}
            continuityNotice={lifeContinuity}
            onDismissContinuity={
              primaryCont && primaryCont.dismissible
                ? () => handleDismissContinuity(primaryCont.id, primaryCont.expiresDigest)
                : undefined
            }
            returnHeadline={lifeReturnHeadline}
            draftPlan={lifeDraftPlan}
            territorySummary={{
              explored: exploredCount,
              inProgress: inProgressCount,
              total: data.matrix.length || 4,
            }}
            templateActivities={lifeTemplate.activities}
            onLifeRefresh={refreshLifeFromHome}
            onCalendarRefresh={() => {
              const token = getAccessToken();
              if (token) return refreshWeek(token);
            }}
            preparing={preparingWeek}
            weekError={lifeWeekError}
            onPrepare={!lifeSnapshot || lifeSnapshot.mode === 'ABSENT' ? () => void prepareWeekFromHome() : undefined}
          />
        </div>
      </div>
    );
  }

  if ((pattern === 'fresh' && next?.kind === 'empty') || (pattern === 'early' && !showMatrix)) {
    const primary = applyLifeWeekEntry(freshPrimary(welcomeIntent), weekAction) ?? freshPrimary(welcomeIntent);
    const isFresh = pattern === 'fresh' && next?.kind === 'empty';
    const explored = exploredMatrixRows(data.matrix);
    const focusExplore = resumeTerritory(data.matrix);
    const draftRow = data.matrix.find((row) => row.plan?.id && row.plan.id === next?.planId && row.plan.stage === 'PREPARING') ?? null;
    const isPlanDraft = Boolean(!isFresh && next?.kind === 'draft' && draftRow?.plan);
    const isExploration = Boolean(!isFresh && next?.kind === 'choose' && focusExplore);
    const exploreHref = focusExplore ? territoryHref(focusExplore.territory) : null;
    const draftStep = draftFacts && draftFacts.planId === draftRow?.plan?.id ? draftFacts.step : null;
    const draftHref = draftRow?.plan
      ? (draftStep
        ? `/disenar/${draftRow.plan.id}?territorio=${encodeURIComponent(draftRow.territory)}&paso=${draftStep}`
        : preparingPlanHref(draftRow.plan.id, draftRow.territory))
      : null;
    const earlyLeadHref = isPlanDraft
      ? `/disenar/${draftRow?.plan?.id ?? ''}`
      : isExploration
        ? exploreHref
        : !isFresh
          ? (next && next.kind !== 'empty' ? next.primaryHref : direction ? '/proposito' : null)
          : null;
    const directionLeads = Boolean(!isFresh && !isPlanDraft && !isExploration && direction && (!next || next.kind === 'empty'));
    const alternatives = (isFresh
      ? freshAlternatives(welcomeIntent)
      : homeToolAlternatives(directionLeads ? '/disenar' : earlyLeadHref))
      .map((item) => applyLifeWeekEntry(item, weekAction))
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return (
      <div className={`mk-mx-wrap ${styles.wrap}`} data-life-access={lifeAccess}>
        <h1 className="mk-mx-sr-only">Inicio</h1>
        <div className={`${styles.arrival} ${lifeTemplate && lifeProjection ? styles.arrivalLife : ''}`}>
          {welcomePending ? (
            <p className={styles.pending} role="status">No pudimos guardar la introducción. Puedes seguir desde aquí.</p>
          ) : null}

          {isPlanDraft && draftRow?.plan && draftHref ? (
            <section className={styles.heroCard} aria-label="Borrador de plan">
              {next?.eyebrow ? <p className={styles.eyebrow}>{next.eyebrow}</p> : null}
              <h2 className={styles.heroTitle}>
                {draftFacts?.planId === draftRow.plan.id && draftFacts.change
                  ? draftFacts.change
                  : (draftRow.plan.title?.trim() || next?.title || 'Plan en diseño')}
              </h2>
              {draftStep ? (
                <p className={styles.draftStep}>
                  <span className={styles.draftMarks} aria-hidden="true">
                    {DESIGN_STEPS.map((name, index) => {
                      const n = index + 1;
                      const state = n < draftStep ? 'done' : n === draftStep ? 'current' : 'upcoming';
                      return <span key={name} data-state={state} />;
                    })}
                  </span>
                  <span>{`Paso ${draftStep} de ${DESIGN_STEPS.length}, ${DESIGN_STEPS[draftStep - 1]}`}</span>
                </p>
              ) : (
                <p className={styles.heroBody}>{draftRow.label}</p>
              )}
              <div className={styles.actions}>
                <ButtonLink variant="primary" href={draftHref}>Continuar mi plan</ButtonLink>
              </div>
            </section>
          ) : isExploration && focusExplore && exploreHref ? (
            <section className={styles.heroCard} aria-label="Exploración en curso">
              <p className={styles.eyebrow}>Tu exploración</p>
              <h2 className={styles.heroTitle}>
                {explored.length === 1
                  ? `${focusExplore.label} ya tiene respuestas.`
                  : `Seguiste en ${explored.map((row) => row.label).join(', ')}.`}
              </h2>
              {explored.length > 1 ? (
                <ExplorationWidget
                  settled={explored.reduce((sum, row) => sum + row.discover.settled, 0)}
                  required={explored.reduce((sum, row) => sum + row.discover.required, 0)}
                  exceptions={explored.reduce((sum, row) => sum + row.discover.exceptionCount, 0)}
                />
              ) : null}
              <TerritoryOverview
                heading="Ámbitos con respuestas"
                hrefFor={territoryHref}
                territories={explored.map((row) => ({
                  territory: row.territory,
                  label: row.label,
                  coverage: {
                    settled: row.discover.settled,
                    required: row.discover.required,
                    exceptions: row.discover.exceptionCount,
                  },
                  activePlans: row.plan && row.plan.stage !== 'CLOSED' ? 1 : 0,
                  closedPlans: row.plan?.stage === 'CLOSED' ? 1 : 0,
                }))}
              />
              <div className={styles.actions}>
                <ButtonLink variant="primary" href={exploreHref}>{`Continuar en ${focusExplore.label}`}</ButtonLink>
                <ButtonLink variant="secondary" href="/explorar">Elegir otro ámbito</ButtonLink>
              </div>
            </section>
          ) : !isFresh && next && next.kind !== 'empty' ? (
            <NextStepCard
              next={next}
              data={data}
              resuming={resuming}
              weekAction={weekAction}
              onResume={() => {
                const token = getAccessToken();
                const planId = next.planId;
                if (!token || !planId) return;
                setResuming(true);
                void transitionPlanStage(token, planId, { toStage: 'ACTIVE', reason: 'RETURN' })
                  .then(() => load())
                  .catch(() => setError('No se pudo retomar el plan. Sigue en pausa.'))
                  .finally(() => setResuming(false));
              }}
            />
          ) : lifeTemplate && lifeProjection ? (
            <LifeHome
              today={lifeTemplate.today}
              weekStart={lifeTemplate.weekStart}
              absent={!lifeSnapshot || lifeSnapshot.mode === 'ABSENT'}
              projection={lifeProjection}
              next={lifeNext}
              agenda={!lifeSnapshot || lifeSnapshot.mode === 'ABSENT' ? [] : lifeAgenda}
              pending={lifeSessions.filter((row) => row.day === null).map((row) => ({
                id: row.id,
                name: row.name,
                minutes: row.minutes,
                type: row.type,
                href: `/semana?vista=reloj&sesion=${row.id}`,
              }))}
              directionStatement={!isFresh && direction ? direction : null}
              preparing={preparingWeek}
              weekError={lifeWeekError}
              onPrepare={!lifeSnapshot || lifeSnapshot.mode === 'ABSENT' ? () => void prepareWeekFromHome() : undefined}
            />
          ) : !isFresh && direction ? (
            <section className={styles.heroCard} aria-label="Tu dirección">
              <p className={styles.eyebrow}>Tu dirección</p>
              <h2 className={`${styles.directionEditorial} ${direction.length > 480 ? styles.directionEditorialClamp : ''}`}>
                {direction}
              </h2>
              {direction.length > 480 ? (
                <Link className={styles.textLink} href="/proposito">Leer completa</Link>
              ) : null}
              <div className={styles.actions}>
                <ButtonLink variant="primary" href="/disenar">Crear un plan</ButtonLink>
                <ButtonLink variant="ghost" href="/proposito">Ver mi dirección</ButtonLink>
              </div>
            </section>
          ) : (
            <section className={styles.primaryStartCard} aria-label="Acción recomendada">
              <p className={styles.eyebrow}>{primary.kicker ?? 'Tu primer paso'}</p>
              <div className={styles.primaryStartTop}>
                <span className={styles.primaryStartIcon} aria-hidden="true">
                  <MkIcon concept={primary.concept} size={24} />
                </span>
                <div className={styles.primaryStartBody}>
                  <h2 className={styles.primaryStartTitle}>{primary.title}</h2>
                  <p className={styles.primaryStartLine}>{primary.line}</p>
                </div>
              </div>
              {habitError ? <p className={styles.habitNote}>No pudimos leer el detalle de tu rutina.</p> : null}
              <div className={styles.actions}>
                <ButtonLink variant="primary" href={primary.href}>{primary.label}</ButtonLink>
              </div>
            </section>
          )}

          {!lifeTemplate ? <section className={styles.altGroup} aria-label="Otras herramientas">
            <h3 className={styles.altGroupTitle}>Otras herramientas</h3>
            <nav className={styles.altNav} aria-label="Otras entradas">
              {alternatives.map((item) => (
                <Link key={item.href} href={item.href} className={styles.altLink}>
                  <span className={styles.altIcon} aria-hidden="true">
                    <MkIcon concept={item.concept} size={20} />
                  </span>
                  <span className={styles.altText}>
                    <span className={styles.altLabel}>{item.label}</span>
                    <span className={styles.altLine}>{item.line}</span>
                  </span>
                  <AppIcon name="arrow-right" size={14} className={styles.altArrow} aria-hidden />
                </Link>
              ))}
            </nav>
          </section> : null}

        </div>
      </div>
    );
  }

  return (
    <div className={`mk-mx-wrap ${styles.wrap}`} data-life-access={lifeAccess}>
      <h1 className="mk-mx-sr-only">Inicio</h1>
      {showHomeDate ? <p className={styles.dateBar}>{productDateLabel(calendar!.today)}</p> : null}

      <div className={`${styles.board} ${showMatrix ? '' : styles.boardSingle}`}>
        <div className={styles.leftCol}>
          {markError ? <p className="mk-m-error" role="alert">{markError}</p> : null}
          {showContinuity && data.continuity ? (
            <ContinuityCard
              reading={data.continuity}
              dismissing={dismissingContinuity}
              onDismiss={handleDismissContinuity}
              onPostpone={handlePostponeContinuity}
            />
          ) : null}
          {agendaNowBlock ? (
            <Link href="/semana" className={styles.agendaStrip}>
              <span className={styles.agendaStripText}>
                <span className={styles.agendaStripTag}>
                  {agendaNowBlock.mode === 'current' ? 'Ahora' : 'Próximo en tu agenda'}
                </span>
                <span className={styles.agendaStripLabel}>{agendaNowBlock.label}</span>
                <span className={styles.agendaStripTime}>
                  {agendaNowBlock.start} a {agendaNowBlock.end}
                </span>
              </span>
              <AppIcon name="arrow-right" size={14} aria-hidden />
            </Link>
          ) : null}
          <div className={`${styles.heroGrid} ${showPulseWidget && !mergeQuietIntoPulse ? styles.heroGridSplit : ''}`}>
            {featured ? (
              <TodayCommitmentWidget
                occasion={featured}
                others={Math.max(0, occasions.today.length - 1)}
                saving={marking}
                error={markError}
                onDone={handleMarkToday}
              />
            ) : isQuietActiveDay && !mergeQuietIntoPulse && next ? (
              <section className={styles.heroCard} aria-label="Hoy">
                <p className={styles.eyebrow}>Hoy</p>
                <h2 className={styles.heroTitle}>Hoy no tienes acciones programadas</h2>
                <p className={styles.heroBody}>
                  {occasions.upcoming[0]
                    ? `La siguiente es el ${civilDayLabel(occasions.upcoming[0].day)}: ${occasions.upcoming[0].title}`
                    : 'Puedes revisar la semana y elegir otro día.'}
                </p>
                <div className={styles.actions}>
                  <ButtonLink
                    variant="primary"
                    href={occasions.upcoming[0] ? `/semana?dia=${occasions.upcoming[0].day}` : '/semana'}
                  >
                    Ver mi semana
                  </ButtonLink>
                  {next.secondaryHref ? (
                    <ButtonLink variant="secondary" href={next.secondaryHref}>{next.secondaryAction}</ButtonLink>
                  ) : null}
                </div>
              </section>
            ) : !isQuietActiveDay && secondaryReady && next ? (
              <NextStepCard
                next={next}
                data={data}
                resuming={resuming}
                weekAction={weekAction}
                suppressDuplicateWeekCta={hasContinuityLeadingAction && next.kind === 'organized'}
                onResume={() => {
                  const token = getAccessToken();
                  const planId = next.planId;
                  if (!token || !planId) return;
                  setResuming(true);
                  void transitionPlanStage(token, planId, { toStage: 'ACTIVE', reason: 'RETURN' })
                    .then(() => load())
                    .catch(() => setError('No se pudo retomar el plan. Sigue en pausa.'))
                    .finally(() => setResuming(false));
                }}
              />
            ) : !isQuietActiveDay ? (
              <NextStepCardSkeleton />
            ) : null}

            {showPulseWidget ? (
              <WeeklyPulseWidget
                period={weekPeriod}
                done={summary ? summary.done : null}
                totalCounted={summary ? summary.totalCounted : null}
                hasOpenFlexible={occasions.today.some((o) => o.flexible)}
                compactWidth={false}
                quietDay={
                  mergeQuietIntoPulse && next
                    ? {
                        summary: occasions.upcoming[0]
                          ? `Sin acciones hoy. Próxima el ${civilDayLabel(occasions.upcoming[0].day)}: ${occasions.upcoming[0].title}`
                          : 'Sin acciones programadas hoy.',
                        primaryHref: occasions.upcoming[0] ? `/semana?dia=${occasions.upcoming[0].day}` : '/semana',
                        primaryLabel: 'Ver semana',
                        secondaryHref: next.secondaryHref ?? null,
                        secondaryLabel: next.secondaryAction ?? null,
                      }
                    : null
                }
                items={summary ? [] : summaryItems}
                legendText={pulseLegendParts.length > 0 ? pulseLegendParts.join(', ') : null}
                reviewLine={next?.meta ?? null}
                cadence={cadence}
                href="/semana"
                hrefLabel="Semana"
              />
            ) : null}
          </div>

          <HomeUpcoming items={occasions.upcoming} />

          <section className={styles.directionSection} aria-label="Tu dirección">
            <div className={styles.directionCard}>
              <span className={styles.directionBody}>
                <span className={styles.directionHead}>
                  <span className={styles.directionTitle}>Tu dirección</span>
                  {direction ? null : <span className={styles.optionalBadge}>Opcional</span>}
                </span>
                {direction ? (
                  <p className={direction.length > 480 ? `${styles.directionQuote} ${styles.directionEditorialClamp}` : styles.directionQuote}>
                    {direction}
                  </p>
                ) : (
                  <p className={styles.directionPlaceholder}>
                    Define hacia dónde quieres orientar tu vida, con tus propias palabras y a tu ritmo.
                  </p>
                )}
              </span>
              <span className={styles.directionActions}>
                <ButtonLink variant="ghost" href="/proposito">
                  {direction ? 'Ver mi dirección' : 'Definir mi dirección'}
                </ButtonLink>
              </span>
            </div>
          </section>
        </div>

        {showMatrix || pattern === 'history' ? (
          <div className={styles.rightCol}>
            {showMatrix ? (
              <JourneyMatrix rows={data.matrix} weekStart={data.weekStart} showActNote />
            ) : null}
            {pattern === 'history' ? (
              <p className={styles.quietMap}>
                <Link href="/memoria">Ver aprendizajes y semanas cerradas</Link>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {justDone ? (
        <Toast
          message={`Quedó registrada: ${justDone.title}`}
          actionLabel="Deshacer"
          onAction={handleUndoToday}
        />
      ) : null}
    </div>
  );
}
