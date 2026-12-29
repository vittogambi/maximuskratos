'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchTerritory } from '@/lib/journey-api';
import { fetchDesignContext, type Reading } from '@/lib/intervention-api';
import { enrichDeclaredEvidenceLine } from '@/lib/declared-response-present';
import { apiDiagnosticDeclaredResponses, apiDiagnosticStartTerritory, type DeclaredResponseModule } from '@/lib/api';
import { getLife } from '@/lib/life/life-client';
import { fetchDailyReflections, type DailyReflectionDto } from '@/lib/life/life-records-api';
import type { TemplateActivity, TemplateResponse } from '@/lib/life/life-types';
import { routeDiagnosticFromState } from '@/lib/diagnostic-continue';
import { preparingPlanHref } from '@/lib/design-resume';
import { planStageLabel } from '@/lib/territory-ui-copy';
import { planStageTone } from '@/components/member/plan-stage-tone';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { Check, ChevronLeft } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { StatusDot, type StatusDotTone } from '@/components/ui/StatusDot';
import { PersonalReadingWidget } from '@/components/widgets';
import { MkMotionProvider } from '@/components/motion/MkMotion';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import { normalizeTerritory, type TerritoryCode } from '@/components/member/visuals/MasteryArt';
import { MemberPage } from '@/components/member/MemberPage';
import styles from './TerritoryScreen.module.css';
import { TerritoryDeclaredModules } from './TerritoryDeclaredModules';
import {
  activityFrequency,
  activityKindLabel,
  closedPlans,
  currentPlans,
  exceptionCount,
  explorationProgressCopy,
  protagonistPlan,
  splitReadings,
  TERRITORY_INVITATION,
  vigentePlan,
  writeTerritoryScroll,
  type TerritoryCoverage,
  type TerritoryPlan,
} from './territory-ficha';

type Props = { territory: string };

type TerritoryException = {
  sourceRef: string;
  prompt: string;
  kind: 'UNKNOWN' | 'NOT_APPLICABLE' | 'DECLINED';
};

type TerritoryPayload = {
  label?: string;
  coverage?: TerritoryCoverage;
  exceptions?: TerritoryException[];
  plans?: TerritoryPlan[];
};

type LoadState = 'loading' | 'ready' | 'error';

const EXCEPTION_LABEL: Record<TerritoryException['kind'], string> = {
  UNKNOWN: 'No sé',
  NOT_APPLICABLE: 'No aplica',
  DECLINED: 'No quiero responder',
};

const PREVIEW_READINGS = 3;

function stageDotTone(stage: string): StatusDotTone {
  const tone = planStageTone(stage);
  if (tone === 'success') return 'success';
  if (tone === 'warning') return 'gold';
  return 'muted';
}

function formatShortDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  const dt = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' }).format(dt);
}

function recognitionLine(reading: Reading): string | null {
  if (reading.recognition === 'REPRESENTS') return reading.status === 'TO_CONFIRM' ? 'Dijiste que te pasa ahora.' : 'Dijiste que te representa.';
  if (reading.recognition === 'PARTIAL') return reading.status === 'TO_CONFIRM' ? 'Dijiste que te pasa a veces.' : 'Dijiste que te representa en parte.';
  return null;
}

function planHref(plan: TerritoryPlan, territory: string): string {
  if (plan.stage === 'PREPARING') return preparingPlanHref(plan.id, territory);
  return `/planes/${plan.id}`;
}

function planActionLabel(plan: TerritoryPlan): string {
  if (plan.stage === 'PREPARING') return 'Continuar diseño';
  if (plan.stage === 'ACTIVE' || plan.stage === 'MAINTENANCE') return 'Ir a mi semana';
  return 'Ver plan';
}

function planActionHref(plan: TerritoryPlan, territory: string): string {
  if (plan.stage === 'ACTIVE' || plan.stage === 'MAINTENANCE') return `/semana?planId=${encodeURIComponent(plan.id)}`;
  return planHref(plan, territory);
}

export function TerritoryScreen({ territory }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cuestionarioHint = searchParams.get('cuestionario');
  const showExceptions = searchParams.get('excepciones') === '1';
  const fase = searchParams.get('fase');
  const [payload, setPayload] = useState<TerritoryPayload | null>(null);
  const [payloadState, setPayloadState] = useState<LoadState>('loading');
  const [readings, setReadings] = useState<Reading[]>([]);
  const [readingsState, setReadingsState] = useState<LoadState>('loading');
  const [linkedActivities, setLinkedActivities] = useState<TemplateActivity[]>([]);
  const [activitiesState, setActivitiesState] = useState<LoadState>('loading');
  const [linkedReflections, setLinkedReflections] = useState<DailyReflectionDto[]>([]);
  const [reflectionsState, setReflectionsState] = useState<LoadState>('loading');
  const [declaredModules, setDeclaredModules] = useState<DeclaredResponseModule[]>([]);
  const [answersState, setAnswersState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questionnaireError, setQuestionnaireError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [showAllDiscoveries, setShowAllDiscoveries] = useState(false);
  const [showAllPending, setShowAllPending] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [updateExplorationOpen, setUpdateExplorationOpen] = useState(false);
  const left = useRef(false);
  const requestId = useRef(0);

  function openQuestionnaire() {
    const token = getAccessToken();
    if (!token) {
      window.location.href = '/login';
      return;
    }
    setStarting(true);
    setQuestionnaireError(null);
    void apiDiagnosticStartTerritory(token, territory)
      .then(async (next) => {
        if (next.nextStep.type === 'territory_complete' || next.nextStep.type === 'territory_pause') {
          const modules = declaredModules.length > 0
            ? declaredModules
            : (await apiDiagnosticDeclaredResponses(token, territory)).modules ?? [];
          const slug = modules[0]?.moduleSlug;
          if (!slug) throw new Error('missing-module');
          window.location.assign(`/diagnostico/modulo/${encodeURIComponent(slug)}/pregunta?revisar=1`);
          return;
        }
        routeDiagnosticFromState(next, { replace: (path) => { window.location.assign(path); } });
      })
      .catch(() => {
        left.current = false;
        setStarting(false);
        setQuestionnaireError('No pudimos abrir las preguntas de este ámbito. Inténtalo nuevamente.');
      });
  }

  useEffect(() => {
    left.current = false;
    setPayload(null);
    setPayloadState('loading');
    setReadings([]);
    setReadingsState('loading');
    setLinkedActivities([]);
    setActivitiesState('loading');
    setLinkedReflections([]);
    setReflectionsState('loading');
    setDeclaredModules([]);
    setAnswersState('loading');
    setLoadError(null);
    setQuestionnaireError(null);
    setStarting(false);
    setShowAllDiscoveries(false);
    setShowAllPending(false);

    const token = getAccessToken();
    if (!token) {
      setLoadError('Inicia sesión para ver este ámbito.');
      setPayloadState('error');
      return;
    }

    const id = ++requestId.current;
    const normalized = normalizeTerritory(territory);

    fetchTerritory(token, territory)
      .then((raw) => {
        if (requestId.current !== id) return;
        setPayload(raw as TerritoryPayload);
        setPayloadState('ready');
      })
      .catch(() => {
        if (requestId.current !== id) return;
        setPayloadState('error');
        setLoadError('No pudimos cargar este ámbito. Inténtalo nuevamente.');
      });

    fetchDesignContext(token, territory)
      .then((context) => {
        if (requestId.current !== id) return;
        setReadings(context.readings);
        setReadingsState('ready');
      })
      .catch(() => {
        if (requestId.current !== id) return;
        setReadingsState('error');
      });

    getLife(token, '/life/template')
      .then((res) => {
        if (requestId.current !== id) return;
        if (res.unknown || res.status >= 400 || !res.body) {
          setActivitiesState('error');
          return;
        }
        const tpl = res.body as unknown as TemplateResponse;
        setLinkedActivities(
          (tpl.activities ?? []).filter((act) => act.policy?.territory === normalized),
        );
        setActivitiesState('ready');
      })
      .catch(() => {
        if (requestId.current !== id) return;
        setActivitiesState('error');
      });

    fetchDailyReflections(token)
      .then((rows) => {
        if (requestId.current !== id) return;
        setLinkedReflections(
          rows
            .filter((row) => row.linkedTerritory === normalized && Boolean(row.note?.trim()))
            .sort((a, b) => `${b.day}${b.createdAt}`.localeCompare(`${a.day}${a.createdAt}`)),
        );
        setReflectionsState('ready');
      })
      .catch(() => {
        if (requestId.current !== id) return;
        setReflectionsState('error');
      });

    apiDiagnosticDeclaredResponses(token, normalized)
      .then((res) => {
        if (requestId.current !== id) return;
        setDeclaredModules(res.modules ?? []);
        setAnswersState('ready');
      })
      .catch(() => {
        if (requestId.current !== id) return;
        setAnswersState('error');
      });

    return () => {
      requestId.current += 1;
    };
  }, [territory, reloadKey]);

  const plans = payload?.plans ?? [];
  const explored = payload?.coverage?.state === 'EXPLORED';
  const inProgress = payload?.coverage?.state === 'PARTIAL';
  const secondaryReady =
    readingsState !== 'loading' &&
    activitiesState !== 'loading' &&
    reflectionsState !== 'loading' &&
    answersState !== 'loading';

  useEffect(() => {
    if (!payload || !secondaryReady) return;
    try {
      const raw = sessionStorage.getItem(`mk-ambito-scroll:${territory}`);
      if (!raw) return;
      sessionStorage.removeItem(`mk-ambito-scroll:${territory}`);
      const top = Number(raw);
      if (Number.isFinite(top)) writeTerritoryScroll(top);
    } catch {
      /* ignore private mode */
    }
  }, [payload, secondaryReady, territory]);

  const emptyDiscover = Boolean(payload) && fase === 'descubre' && !explored && !cuestionarioHint && !showExceptions;
  const emptyDesign = Boolean(payload) && fase === 'disena' && plans.length === 0;
  const followPlan = vigentePlan(plans);
  const openAct = Boolean(payload) && fase === 'actua' && !cuestionarioHint && Boolean(followPlan);

  useEffect(() => {
    if (!payload || left.current || cuestionarioHint) return;
    if (emptyDiscover) {
      left.current = true;
      openQuestionnaire();
      return;
    }
    if (emptyDesign) {
      left.current = true;
      router.replace(`/disenar?territorio=${encodeURIComponent(territory)}`);
      return;
    }
    if (!openAct || !followPlan) return;
    left.current = true;
    router.replace(`/semana?planId=${encodeURIComponent(followPlan.id)}`);
  }, [payload, emptyDiscover, emptyDesign, openAct, followPlan, cuestionarioHint, territory, router]);

  const declaredItems = useMemo(
    () => declaredModules.flatMap((module) => module.items).filter((item) => !item.skipped && !item.exceptionKind),
    [declaredModules],
  );
  const { discoveries, pending } = useMemo(() => splitReadings(readings), [readings]);
  const routineBuckets = useMemo(() => {
    const incorporated: TemplateActivity[] = [];
    const wishes: TemplateActivity[] = [];
    const archived: TemplateActivity[] = [];
    for (const act of linkedActivities) {
      if (act.archivedAt) archived.push(act);
      else if (act.policy?.incorporation === 'ASPIRATIONAL') wishes.push(act);
      else incorporated.push(act);
    }
    return { incorporated, wishes, archived };
  }, [linkedActivities]);
  const label = typeof payload?.label === 'string' ? payload.label : territory;
  const code: TerritoryCode = normalizeTerritory(territory);
  const identity = territoryIdentity(code);
  const exceptions = payload?.exceptions ?? [];
  const unavailable = exceptionCount(payload?.coverage, exceptions.length);
  const focus = protagonistPlan(plans);
  const livePlans = currentPlans(plans);
  const historyPlans = closedPlans(plans);
  const exceptionsHref = `/ambito/${encodeURIComponent(territory)}${showExceptions ? '' : '?excepciones=1'}`;
  const designHref = `/disenar?territorio=${encodeURIComponent(territory)}`;
  const back = (
    <ButtonLink variant="secondary" href="/explorar" className={styles.backBtn}>
      <ChevronLeft size={18} aria-hidden="true" />
      Mi vida
    </ButtonLink>
  );

  if (loadError) {
    return (
      <MemberPage back={back} title="Ámbito">
        <MemberError
          title="No pudimos cargar este ámbito"
          message={loadError}
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      </MemberPage>
    );
  }

  if (!payload || payloadState === 'loading' || !secondaryReady) {
    return <MemberLoading label="Cargando el ámbito" />;
  }

  if ((emptyDiscover && !questionnaireError) || emptyDesign || openAct || starting) {
    return (
      <MemberPage title={label} intro={emptyDiscover || starting ? 'Abriendo las preguntas…' : openAct ? 'Abriendo tu semana…' : 'Abriendo el diseño…'}>
        <div className="mk-m-skeleton mk-m-skeleton--tall" aria-busy="true" data-route-loading="1" />
      </MemberPage>
    );
  }

  const cuestionarioNotice =
    cuestionarioHint === 'completo'
      ? 'Exploración completada.'
      : cuestionarioHint === 'pausa'
        ? 'Por ahora no hay más preguntas de este ámbito en esta parte del cuestionario. Puedes seguir en otro momento.'
        : null;

  const visibleDiscoveries = showAllDiscoveries ? discoveries : discoveries.slice(0, PREVIEW_READINGS);
  const visiblePending = showAllPending ? pending : pending.slice(0, PREVIEW_READINGS);
  const explorationPrimary = !explored;
  const planPrimary = Boolean(vigentePlan(plans));

  function renderReading(reading: Reading) {
    const evidence = reading.declared.map((line) => enrichDeclaredEvidenceLine(line, declaredItems));
    return (
      <li key={reading.id}>
        <PersonalReadingWidget
          interpretation={reading.interpretation}
          evidence={evidence}
          recognition={recognitionLine(reading)}
          defaultOpen={false}
        />
      </li>
    );
  }

  const explorationBlock = (
    <section className={`${styles.section} ${explored ? styles.action : styles.span}`} aria-labelledby="mk-ambito-exploracion">
      <h2 id="mk-ambito-exploracion" className={styles.sectionHeading}>Tu exploración</h2>
      <p className={styles.sectionLead}>{explorationProgressCopy(payload.coverage, unavailable)}</p>
      {inProgress && (payload.coverage?.required ?? 0) > 0 ? (
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={payload.coverage?.required ?? 0}
          aria-valuenow={payload.coverage?.settled ?? 0}
          aria-label="Preguntas revisadas"
        >
          <span
            className={styles.progressFill}
            style={{
              width: `${Math.min(100, Math.round(((payload.coverage?.settled ?? 0) / (payload.coverage?.required ?? 1)) * 100))}%`,
            }}
          />
        </div>
      ) : null}
      {questionnaireError ? (
        <div className={styles.localError} role="alert">
          <p>{questionnaireError}</p>
          <Button type="button" variant="secondary" onClick={() => { left.current = true; openQuestionnaire(); }}>
            Reintentar
          </Button>
        </div>
      ) : null}
      {explorationPrimary ? (
        <Button
          variant="primary"
          size="lg"
          block
          disabled={starting}
          onClick={() => {
            left.current = true;
            openQuestionnaire();
          }}
        >
          {inProgress ? 'Continuar exploración' : 'Comenzar exploración'}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="lg"
          block
          disabled={starting}
          onClick={() => setUpdateExplorationOpen(true)}
        >
          Actualizar exploración
        </Button>
      )}
      {unavailable > 0 ? (
        <Link href={exceptionsHref} className={styles.goldLink}>
          {showExceptions
            ? 'Ocultar respuestas no disponibles'
            : unavailable === 1
              ? 'Ver 1 respuesta no disponible'
              : `Ver ${unavailable} respuestas no disponibles`}
        </Link>
      ) : null}
      {showExceptions ? (
        <div className={styles.unavailable} aria-labelledby="mk-ambito-unavailable">
          <h3 id="mk-ambito-unavailable" className={styles.subheading}>Respuestas no disponibles</h3>
          <p className={styles.sectionLead}>Estas respuestas no cuentan como un sí ni como un no.</p>
          {exceptions.length > 0 ? (
            <ul className={styles.plainList}>
              {exceptions.map((row) => (
                <li key={row.sourceRef} className={styles.plainRow}>
                  <p>{row.prompt}</p>
                  <span>{EXCEPTION_LABEL[row.kind]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.sectionLead}>No hay respuestas no disponibles en este ámbito.</p>
          )}
        </div>
      ) : null}
    </section>
  );

  const discoveriesBlock = discoveries.length > 0 ? (
    <section className={`${styles.section} ${styles.knowledge}`} aria-labelledby="mk-ambito-descubrimientos">
      <h2 id="mk-ambito-descubrimientos" className={styles.sectionHeading}>Tus descubrimientos</h2>
      <ul className={styles.readingList}>{visibleDiscoveries.map(renderReading)}</ul>
      {discoveries.length > PREVIEW_READINGS ? (
        <Button type="button" variant="ghost" onClick={() => setShowAllDiscoveries((value) => !value)}>
          {showAllDiscoveries ? 'Ver menos lecturas' : 'Ver todas las lecturas'}
        </Button>
      ) : null}
    </section>
  ) : readingsState === 'error' ? (
    <section className={`${styles.section} ${styles.knowledge}`}>
      <h2 className={styles.sectionHeading}>Tus descubrimientos</h2>
      <div className={styles.localError} role="alert">
        <p>No pudimos cargar las lecturas de este ámbito.</p>
        <Button type="button" variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>Reintentar</Button>
      </div>
    </section>
  ) : null;

  const pendingBlock = pending.length > 0 ? (
    <section className={`${styles.section} ${styles.knowledge}`} aria-labelledby="mk-ambito-lecturas">
      <h2 id="mk-ambito-lecturas" className={styles.sectionHeading}>Lecturas para considerar</h2>
      <ul className={styles.readingList}>{visiblePending.map(renderReading)}</ul>
      {pending.length > PREVIEW_READINGS ? (
        <Button type="button" variant="ghost" onClick={() => setShowAllPending((value) => !value)}>
          {showAllPending ? 'Ver menos lecturas' : 'Ver todas las lecturas'}
        </Button>
      ) : null}
    </section>
  ) : null;

  const plansBlock = (
    <section className={`${styles.section} ${styles.action}`} aria-labelledby="mk-ambito-planes">
      <h2 id="mk-ambito-planes" className={styles.sectionHeading}>Tus planes</h2>
      {focus ? (
        <div className={planPrimary ? styles.featurePlan : styles.planBlock}>
          <div className={styles.planHead}>
            <h3 className={styles.planTitle}>{focus.title}</h3>
            <span className={styles.stageBadge} data-tone={planStageTone(focus.stage)}>
              <StatusDot tone={stageDotTone(focus.stage)} />
              {planStageLabel(focus.stage)}
            </span>
          </div>
          <div className={styles.planActions}>
            <ButtonLink variant={planPrimary ? 'primary' : 'secondary'} href={planActionHref(focus, territory)}>
              {planActionLabel(focus)}
            </ButtonLink>
            {focus.stage === 'ACTIVE' || focus.stage === 'MAINTENANCE' ? (
              <Link href={`/planes/${focus.id}`} className={styles.goldLink}>Ver plan</Link>
            ) : null}
          </div>
        </div>
      ) : (
        <p className={styles.sectionLead}>Elige algo que quieras trabajar y crea un plan para llevarlo a la práctica.</p>
      )}
      {livePlans.filter((plan) => plan.id !== focus?.id).length > 0 ? (
        <ul className={styles.plainList}>
          {livePlans.filter((plan) => plan.id !== focus?.id).map((plan) => (
            <li key={plan.id}>
              <Link href={planHref(plan, territory)} className={styles.plainRow}>
                <span>{plan.title}</span>
                <span>{planStageLabel(plan.stage)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {historyPlans.length > 0 ? (
        <div className={styles.history}>
          <h3 className={styles.subheading}>Planes cerrados</h3>
          <ul className={styles.plainList}>
            {historyPlans.map((plan) => (
              <li key={plan.id}>
                <Link href={`/planes/${plan.id}`} className={styles.plainRow}>
                  <span>{plan.title}</span>
                  <span>{planStageLabel(plan.stage)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link href={designHref} className={styles.goldLink}>
        <MkIcon concept="tool.disenar" size={16} />
        Diseñar un cambio
      </Link>
    </section>
  );

  const routineBlock = activitiesState === 'error' ? (
    <section className={`${styles.section} ${styles.action}`}>
      <h2 className={styles.sectionHeading}>Tu rutina</h2>
      <div className={styles.localError} role="alert">
        <p>No pudimos cargar las actividades de este ámbito.</p>
        <Button type="button" variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>Reintentar</Button>
      </div>
    </section>
  ) : linkedActivities.length > 0 ? (
    <section className={`${styles.section} ${styles.action}`} aria-labelledby="mk-ambito-rutina">
      <h2 id="mk-ambito-rutina" className={styles.sectionHeading}>Tu rutina</h2>
      {routineBuckets.incorporated.length > 0 ? (
        <div className={styles.routineGroup}>
          <h3 className={styles.subheading}>Incorporadas</h3>
          <ul className={styles.plainList}>
            {routineBuckets.incorporated.map((act) => (
              <li key={act.id} className={styles.plainRow}>
                <span>
                  <strong>{act.policy?.title ?? 'Actividad'}</strong>
                  <small>{activityFrequency(act) ?? 'Sin horario indicado'}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {routineBuckets.wishes.length > 0 ? (
        <div className={styles.routineGroup}>
          <h3 className={styles.subheading}>Deseos</h3>
          <ul className={styles.plainList}>
            {routineBuckets.wishes.map((act) => (
              <li key={act.id} className={styles.plainRow}>
                <span>
                  <strong>{act.policy?.title ?? 'Actividad'}</strong>
                  <small>{activityKindLabel(act)}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {routineBuckets.archived.length > 0 ? (
        <div className={styles.routineGroup}>
          <h3 className={styles.subheading}>Archivadas</h3>
          <ul className={styles.plainList}>
            {routineBuckets.archived.map((act) => (
              <li key={act.id} className={styles.plainRow}>
                <span>
                  <strong>{act.policy?.title ?? 'Actividad'}</strong>
                  <small>{activityKindLabel(act)}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link href="/semana?vista=habitual" className={styles.goldLink}>Ver rutina</Link>
    </section>
  ) : null;

  const reflectionsBlock = reflectionsState === 'error' ? (
    <section className={`${styles.section} ${styles.action}`}>
      <h2 className={styles.sectionHeading}>Tus reflexiones</h2>
      <div className={styles.localError} role="alert">
        <p>No pudimos cargar tus reflexiones.</p>
        <Button type="button" variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>Reintentar</Button>
      </div>
    </section>
  ) : linkedReflections.length > 0 ? (
    <section className={`${styles.section} ${styles.action}`} aria-labelledby="mk-ambito-reflexiones">
      <h2 id="mk-ambito-reflexiones" className={styles.sectionHeading}>Tus reflexiones</h2>
      {linkedReflections.slice(0, 2).map((ref) => (
        <blockquote key={ref.id} className={styles.quote}>
          <p>{ref.note}</p>
          <footer>Escrito por ti, {formatShortDay(ref.day)}</footer>
        </blockquote>
      ))}
      <Link href="/memoria" className={styles.goldLink}>Ver Mi recorrido</Link>
    </section>
  ) : null;

  const answersBlock = answersState === 'error' ? (
    <section className={`${styles.section} ${styles.knowledge}`}>
      <h2 className={styles.sectionHeading}>Tus respuestas</h2>
      <div className={styles.localError} role="alert">
        <p>No pudimos cargar tus respuestas.</p>
        <Button type="button" variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>Reintentar</Button>
      </div>
    </section>
  ) : declaredItems.length > 0 ? (
    <section className={`${styles.section} ${styles.knowledge}`}>
      <TerritoryDeclaredModules modules={declaredModules} territory={territory} embedded />
    </section>
  ) : null;

  const splitColumns = Boolean(
    (discoveriesBlock || pendingBlock || answersBlock) &&
      (plansBlock || routineBlock || reflectionsBlock || (explored && explorationBlock)),
  );

  return (
    <MkMotionProvider>
      <div
        className={`mk-mx-wrap ${styles.territoryPage}`}
        style={{ '--accent': identity.color, '--accent-soft': identity.bg } as CSSProperties}
      >
        <div className={styles.backRow}>{back}</div>
        {cuestionarioNotice ? (
          <p className={styles.notice} role="status">{cuestionarioNotice}</p>
        ) : null}

        <header className={styles.hero}>
          <div className={styles.emblemWrap}>
            <MkIcon concept={identity.concept} size={34} />
          </div>
          <div className={styles.heroCopy}>
            <h1 className={styles.heroHeading}>{label}</h1>
            <p className={styles.heroTagline}>{TERRITORY_INVITATION[code]}</p>
            {explored ? (
              <p className={`${styles.heroState} ${styles.heroStateDone}`}>
                <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                Exploración completada
              </p>
            ) : null}
            {inProgress ? <p className={styles.heroState}>Exploración en curso</p> : null}
          </div>
        </header>

        <div className={styles.mobileStack} data-split={splitColumns ? '1' : '0'}>
          {planPrimary ? plansBlock : null}
          {explored ? discoveriesBlock : null}
          {!explored ? explorationBlock : null}
          {pendingBlock}
          {explored && !planPrimary ? plansBlock : null}
          {!explored ? plansBlock : null}
          {routineBlock}
          {explored ? reflectionsBlock : null}
          {answersBlock}
          {explored ? explorationBlock : null}
        </div>
      </div>

      <BottomSheet
        open={updateExplorationOpen}
        onOpenChange={setUpdateExplorationOpen}
        title="¿Actualizar exploración?"
        description="Puedes cambiar respuestas que ya guardaste en este ámbito."
        actions={
          <div className={styles.sheetActions}>
            <Button
              variant="primary"
              size="lg"
              block
              loading={starting}
              onClick={() => {
                setUpdateExplorationOpen(false);
                left.current = true;
                openQuestionnaire();
              }}
            >
              Sí, continuar
            </Button>
            <Button variant="ghost" block onClick={() => setUpdateExplorationOpen(false)}>
              Cancelar
            </Button>
          </div>
        }
      >
        <p className={styles.sheetBody}>
          Si modificas tus respuestas, lo guardado puede actualizarse. Las lecturas y descubrimientos de este ámbito pueden variar según lo que declares.
        </p>
      </BottomSheet>
    </MkMotionProvider>
  );
}
