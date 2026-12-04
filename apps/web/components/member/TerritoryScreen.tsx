'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth-storage';
import { fetchTerritory } from '@/lib/journey-api';
import { fetchDesignContext, type Reading } from '@/lib/intervention-api';
import { apiDiagnosticStartTerritory } from '@/lib/api';
import { routeDiagnosticFromState } from '@/lib/diagnostic-continue';
import { preparingPlanHref } from '@/lib/design-resume';
import { planStageLabel, territoryCoverageLabel, territoryCoveragePercent } from '@/lib/territory-ui-copy';
import { planStageTone } from '@/components/member/plan-stage-tone';
import { MemberLoading } from '@/components/member/MemberState';
import { ButtonLink } from '@/components/ui/Button';
import { StatusDot, type StatusDotTone } from '@/components/ui/StatusDot';
import { DiagnosticCoverageWidget, PersonalReadingWidget } from '@/components/widgets';
import { MemberPage } from './MemberPage';
import styles from './TerritoryScreen.module.css';

type Props = { territory: string };

type TerritoryException = {
  sourceRef: string;
  prompt: string;
  kind: 'UNKNOWN' | 'NOT_APPLICABLE' | 'DECLINED';
};

type TerritoryPlan = { id: string; title: string; stage: string; isFocus: boolean };

type TerritoryPayload = {
  label?: string;
  coverage?: { settled?: number; required?: number; state?: string };
  exceptions?: TerritoryException[];
  plans?: TerritoryPlan[];
};

const EXCEPTION_LABEL: Record<TerritoryException['kind'], string> = {
  UNKNOWN: 'No sé',
  NOT_APPLICABLE: 'No aplica',
  DECLINED: 'No quiero responder',
};

const STAGE_ORDER: Record<string, number> = { ACTIVE: 0, MAINTENANCE: 1, PREPARING: 2, PAUSED: 3, CLOSED: 4 };

const MAX_READINGS = 6;

function stageDotTone(stage: string): StatusDotTone {
  const tone = planStageTone(stage);
  if (tone === 'success') return 'success';
  if (tone === 'warning') return 'gold';
  return 'muted';
}

function declaredParts(declared: string): { question: string | null; answer: string } {
  const scale = declared.match(/^En «(.+)» marcaste (\d) de 5\.?$/);
  if (scale) return { question: scale[1], answer: `Marcaste ${scale[2]} de 5.` };
  const choice = declared.match(/^A «(.+)» respondiste «([^»]+)»\.?$/);
  if (choice) return { question: choice[1], answer: `Respondiste «${choice[2]}».` };
  return { question: null, answer: declared };
}

function recognitionLine(reading: Reading): string | null {
  if (reading.recognition === 'REPRESENTS') return reading.status === 'TO_CONFIRM' ? 'Dijiste que te pasa ahora.' : 'Dijiste que te representa.';
  if (reading.recognition === 'PARTIAL') return reading.status === 'TO_CONFIRM' ? 'Dijiste que te pasa a veces.' : 'Dijiste que te representa en parte.';
  return null;
}

type NextStep = { title: string; body: string; href: string; cta: string; secondary?: { href: string; label: string } };

function nextStepFor(territory: string, label: string, explored: boolean, plan: TerritoryPlan | null): NextStep {
  const designHref = `/disenar?territorio=${encodeURIComponent(territory)}`;
  if (!plan) {
    return {
      title: `Diseña un plan en ${label}`,
      body: explored
        ? 'Ya respondiste este ámbito. Elige un cambio concreto y lo convertimos en una acción para tu semana.'
        : 'No hace falta terminar las preguntas para diseñar. Puedes empezar un plan cuando quieras.',
      href: designHref,
      cta: 'Diseñar un plan',
    };
  }
  if (plan.stage === 'PREPARING') {
    return {
      title: plan.title,
      body: 'Este plan está en preparación. Retómalo donde lo dejaste.',
      href: preparingPlanHref(plan.id, territory),
      cta: 'Continuar diseño',
    };
  }
  if (plan.stage === 'ACTIVE' || plan.stage === 'MAINTENANCE') {
    return {
      title: plan.title,
      body: plan.stage === 'ACTIVE' ? 'Este plan está activo. Registra en tu semana cómo te va.' : 'Este plan está en mantenimiento. Sigue lo mínimo desde tu semana.',
      href: `/semana?planId=${encodeURIComponent(plan.id)}`,
      cta: 'Ir a mi semana',
      secondary: { href: `/planes/${plan.id}`, label: 'Ver el plan' },
    };
  }
  return {
    title: plan.title,
    body: plan.stage === 'PAUSED' ? 'Este plan está en pausa. Puedes retomarlo desde su ficha.' : 'Este plan está cerrado. Puedes elegir el siguiente cambio en este ámbito.',
    href: plan.stage === 'PAUSED' ? `/planes/${plan.id}` : designHref,
    cta: plan.stage === 'PAUSED' ? 'Ver el plan' : 'Diseñar otro plan',
    secondary: plan.stage === 'PAUSED' ? { href: designHref, label: 'Diseñar otro plan' } : { href: `/planes/${plan.id}`, label: 'Ver el plan cerrado' },
  };
}

export function TerritoryScreen({ territory }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cuestionarioHint = searchParams.get('cuestionario');
  const showExceptions = searchParams.get('excepciones') === '1';
  const fase = searchParams.get('fase');
  const [payload, setPayload] = useState<TerritoryPayload | null>(null);
  const [readings, setReadings] = useState<Reading[] | null>(null);
  const [hasAnswers, setHasAnswers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const left = useRef(false);

  function openQuestionnaire() {
    const token = getAccessToken();
    if (!token) {
      window.location.href = '/login';
      return;
    }
    setStarting(true);
    void apiDiagnosticStartTerritory(token, territory)
      .then((next) => routeDiagnosticFromState(next, { replace: (path) => { window.location.assign(path); } }))
      .catch(() => {
        left.current = false;
        setStarting(false);
        setError('No pudimos abrir las preguntas de este ámbito. Inténtalo nuevamente.');
      });
  }

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver este ámbito.');
      return;
    }
    fetchTerritory(token, territory)
      .then((raw) => setPayload(raw as TerritoryPayload))
      .catch(() => setError('No pudimos cargar este ámbito. Inténtalo nuevamente.'));
    fetchDesignContext(token, territory)
      .then((context) => {
        setReadings(context.readings);
        setHasAnswers(context.hasAnswers);
      })
      .catch(() => setReadings([]));
  }, [territory]);

  const plans = useMemo(
    () => [...(payload?.plans ?? [])].sort((a, b) => Number(b.isFocus) - Number(a.isFocus) || (STAGE_ORDER[a.stage] ?? 9) - (STAGE_ORDER[b.stage] ?? 9)),
    [payload],
  );
  const explored = payload?.coverage?.state === 'EXPLORED';
  const emptyDiscover = Boolean(payload) && (fase === null || fase === 'descubre') && !explored && !cuestionarioHint && !showExceptions;
  const emptyDesign = Boolean(payload) && fase === 'disena' && plans.length === 0;
  const openAct = Boolean(payload) && fase === 'actua' && !cuestionarioHint && plans.some((plan) => plan.stage !== 'PREPARING');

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
    if (!openAct) return;
    const follow = plans.find((plan) => plan.stage !== 'PREPARING' && plan.isFocus) ?? plans.find((plan) => plan.stage !== 'PREPARING') ?? null;
    if (!follow) return;
    left.current = true;
    if (follow.stage === 'CLOSED' || follow.stage === 'PAUSED') {
      router.replace(`/planes/${follow.id}`);
      return;
    }
    router.replace(`/semana?planId=${encodeURIComponent(follow.id)}`);
  }, [payload, emptyDiscover, emptyDesign, openAct, cuestionarioHint, territory, router]);

  const label = typeof payload?.label === 'string' ? payload.label : territory;
  const coverage = payload?.coverage;
  const settled = coverage?.settled ?? 0;
  const required = coverage?.required ?? 0;
  const percent = useMemo(() => territoryCoveragePercent(settled, required), [settled, required]);
  const stateLabel = territoryCoverageLabel(coverage?.state);
  const back = <Link href="/panel" className="mk-mx__textlink mk-plans-back">← Inicio</Link>;

  if (error) {
    return (
      <MemberPage back={back} title="Ámbito" intro={error}>
        <ButtonLink href="/panel" block>
          Volver al inicio
        </ButtonLink>
      </MemberPage>
    );
  }

  if (!payload) {
    return <MemberLoading label="Cargando el ámbito" />;
  }

  if (emptyDiscover || emptyDesign || openAct || starting) {
    return (
      <MemberPage title={label} intro={emptyDiscover || starting ? 'Abriendo las preguntas…' : openAct ? 'Abriendo tu semana…' : 'Abriendo el diseño…'}>
        <div className="mk-m-skeleton mk-m-skeleton--tall" aria-busy="true" />
      </MemberPage>
    );
  }

  const cuestionarioNotice =
    cuestionarioHint === 'completo'
      ? 'Completaste las preguntas de este ámbito.'
      : cuestionarioHint === 'pausa'
        ? 'Por ahora no hay más preguntas de este ámbito en esta parte del cuestionario. Puedes seguir en otro momento.'
        : null;

  const exceptions = payload.exceptions ?? [];
  const focus = plans[0] ?? null;
  const next = nextStepFor(territory, label, explored, focus);
  const otherPlans = plans.slice(1);
  const shownReadings = (readings ?? []).slice(0, MAX_READINGS);
  const exceptionsHref = `/ambito/${encodeURIComponent(territory)}${showExceptions ? '' : '?excepciones=1'}`;

  return (
    <MemberPage back={back} eyebrow="MK · ÁMBITO" title={label}>
      {cuestionarioNotice ? (
        <p className={styles.notice} role="status">
          {cuestionarioNotice}
        </p>
      ) : null}

      <div className={styles.heroGrid}>
        <DiagnosticCoverageWidget
          settled={settled}
          required={required}
          percent={percent}
          state={coverage?.state}
          stateLabel={stateLabel}
          onContinue={!explored ? () => { left.current = true; openQuestionnaire(); } : undefined}
          continueDisabled={starting}
          exceptionsCount={exceptions.length}
          showExceptions={showExceptions}
          exceptionsHref={exceptionsHref}
        />

        <section className={styles.nextCard} aria-labelledby="mk-ambito-next">
          <div className={styles.nextHeader}>
            <p className={styles.nextEyebrow}>Tu siguiente paso</p>
            {focus ? (
              <span className={styles.stageBadge} data-tone={planStageTone(focus.stage)}>
                <StatusDot tone={stageDotTone(focus.stage)} />
                {planStageLabel(focus.stage)}
              </span>
            ) : null}
          </div>
          <h2 id="mk-ambito-next" className={styles.nextTitle}>{next.title}</h2>
          <p className={styles.nextBody}>{next.body}</p>
          <div className={styles.nextActions}>
            <ButtonLink variant="primary" href={next.href}>
              {next.cta}
            </ButtonLink>
            {next.secondary ? (
              <Link href={next.secondary.href} className={styles.secondaryLink}>{next.secondary.label}</Link>
            ) : null}
          </div>
        </section>
      </div>

      {showExceptions ? (
        <section className="mk-m-section" aria-labelledby="mk-ambito-exceptions">
          <h2 id="mk-ambito-exceptions" className="mk-m-section-title">Excepciones guardadas</h2>
          <p className="mk-m-field-help">Una excepción no cuenta como un sí ni como un no.</p>
          {exceptions.length > 0 ? (
            <ul className={styles.exceptionsList}>
              {exceptions.map((row) => (
                <li key={row.sourceRef} className={styles.exceptionItem}>
                  <p className={styles.exceptionPrompt}>{row.prompt}</p>
                  <span className={styles.exceptionChip}>{EXCEPTION_LABEL[row.kind]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mk-m-empty">No hay excepciones guardadas en este ámbito.</p>
          )}
        </section>
      ) : null}

      {readings === null || !explored ? null : (
        <section className="mk-m-section" aria-labelledby="mk-ambito-readings">
          <h2 id="mk-ambito-readings" className="mk-m-section-title">Lo que vimos en tus respuestas</h2>
          {shownReadings.length ? (
            <>
              <p className={styles.readingsLead}>
                Lecturas posibles basadas en tus respuestas, no conclusiones definitivas. Al diseñar un plan puedes decir o cambiar si te representan, y solo entra al plan lo que eliges.
              </p>
              <ul className={styles.readingsGrid}>
                {shownReadings.map((reading) => {
                  const known = recognitionLine(reading);
                  const evidence = reading.declared.map((line) => ({
                    raw: line,
                    ...declaredParts(line),
                  }));
                  return (
                    <li key={reading.id}>
                      <PersonalReadingWidget
                        interpretation={reading.interpretation}
                        evidence={evidence}
                        recognition={known}
                        defaultOpen={false}
                      />
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="mk-m-empty">
              {hasAnswers || settled > 0
                ? 'Por ahora tus respuestas de este ámbito no abren lecturas para un plan. Puedes diseñar uno igual.'
                : 'Todavía no hay respuestas en este ámbito.'}
            </p>
          )}
        </section>
      )}

      {otherPlans.length ? (
        <section className="mk-m-section" aria-labelledby="mk-ambito-plans">
          <h2 id="mk-ambito-plans" className="mk-m-section-title">Otros planes en {label}</h2>
          <ul className={styles.planList}>
            {otherPlans.map((plan) => (
              <li key={plan.id}>
                <Link href={`/planes/${plan.id}`} className={styles.planCard}>
                  <span className={styles.planTitle}>{plan.title}</span>
                  <span className={styles.planMeta}>{planStageLabel(plan.stage)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </MemberPage>
  );
}
