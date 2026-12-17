'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchTerritory } from '@/lib/journey-api';
import { fetchDesignContext, type Reading } from '@/lib/intervention-api';
import { apiDiagnosticDeclaredResponses, apiDiagnosticStartTerritory, type DeclaredResponseModule } from '@/lib/api';
import { getLife } from '@/lib/life/life-client';
import { fetchDailyReflections, type DailyReflectionDto } from '@/lib/life/life-records-api';
import type { TemplateActivity, TemplateResponse } from '@/lib/life/life-types';
import { routeDiagnosticFromState } from '@/lib/diagnostic-continue';
import { preparingPlanHref } from '@/lib/design-resume';
import { ArrowRight, Brain, ChevronRight, HeartPulse, Target, Users, Wallet } from 'lucide-react';
import { planStageLabel, territoryCoverageLabel, territoryCoveragePercent } from '@/lib/territory-ui-copy';
import { planStageTone } from '@/components/member/plan-stage-tone';
import { MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { StatusDot, type StatusDotTone } from '@/components/ui/StatusDot';
import { PersonalReadingWidget } from '@/components/widgets';
import { MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import {
  normalizeTerritory,
  TERRITORY_META,
  TerritoryEmblem,
  type TerritoryCode,
} from '@/components/member/visuals/MasteryArt';
import { MemberPage } from '@/components/member/MemberPage';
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
  const [linkedActivities, setLinkedActivities] = useState<TemplateActivity[]>([]);
  const [linkedReflections, setLinkedReflections] = useState<DailyReflectionDto[]>([]);
  const [declaredModules, setDeclaredModules] = useState<DeclaredResponseModule[]>([]);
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
    const normalized = normalizeTerritory(territory);
    fetchTerritory(token, territory)
      .then((raw) => setPayload(raw as TerritoryPayload))
      .catch(() => setError('No pudimos cargar este ámbito. Inténtalo nuevamente.'));
    fetchDesignContext(token, territory)
      .then((context) => {
        setReadings(context.readings);
        setHasAnswers(context.hasAnswers);
      })
      .catch(() => setReadings([]));
    getLife(token, '/life/template')
      .then((res) => {
        if (res.unknown || res.status >= 400 || !res.body) return;
        const tpl = res.body as unknown as TemplateResponse;
        // Strict canonical/explicit territory association only (never infer by activity name)
        const matching = (tpl.activities ?? []).filter(
          (act) => act.archivedAt == null && act.policy?.territory === normalized,
        );
        setLinkedActivities(matching);
      })
      .catch(() => setLinkedActivities([]));
    fetchDailyReflections(token)
      .then((rows) => {
        setLinkedReflections(rows.filter((r) => r.linkedTerritory === normalized && Boolean(r.note?.trim())));
      })
      .catch(() => setLinkedReflections([]));
    apiDiagnosticDeclaredResponses(token, normalized)
      .then((res) => setDeclaredModules(res.modules ?? []))
      .catch(() => setDeclaredModules([]));
  }, [territory]);

  const plans = useMemo(
    () => [...(payload?.plans ?? [])].sort((a, b) => Number(b.isFocus) - Number(a.isFocus) || (STAGE_ORDER[a.stage] ?? 9) - (STAGE_ORDER[b.stage] ?? 9)),
    [payload],
  );
  const explored = payload?.coverage?.state === 'EXPLORED';
  const emptyDiscover = Boolean(payload) && fase === 'descubre' && !explored && !cuestionarioHint && !showExceptions;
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
  const code: TerritoryCode = normalizeTerritory(territory);
  const meta = TERRITORY_META[code];
  const TerritoryIcon =
    code === 'MENTALIDAD' ? Brain : code === 'RELACIONES' ? Users : code === 'FINANZAS' ? Wallet : HeartPulse;
  const coverage = payload?.coverage;
  const settled = coverage?.settled ?? 0;
  const required = coverage?.required ?? 0;
  const percent = useMemo(() => territoryCoveragePercent(settled, required), [settled, required]);
  const stateLabel = territoryCoverageLabel(coverage?.state);
  const back = <Link href="/explorar" className="mk-mx__textlink mk-plans-back">← Mi vida</Link>;

  if (error) {
    return (
      <MemberPage back={back} title="Ámbito" intro={error}>
        <ButtonLink href="/explorar" block>
          Volver a Mi vida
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
    <MkMotionProvider>
      <div className={`mk-mx-wrap ${styles.territoryPage}`}>
        <div className={styles.backRow}>{back}</div>

        {cuestionarioNotice ? (
          <p className={styles.notice} role="status">
            {cuestionarioNotice}
          </p>
        ) : null}

        {/* 1. Differentiated Territory Hero Banner with unique geometric SVG */}
        <RevealBlock delay={0}>
          <header
            className={styles.territoryHero}
            style={{
              background: `radial-gradient(120% 95% at 50% 0%, ${meta.bgGlow} 0%, #14161a 72%)`,
              borderColor: meta.borderTint,
            }}
          >
            <div className={styles.emblemWrap}>
              <TerritoryEmblem territory={code} />
            </div>
            <p className={styles.heroEyebrow} style={{ color: meta.accent }}>
              {`Mi vida / ${meta.short}`}
            </p>
            <h1 className={styles.heroHeading}>{`${label}.`}</h1>
            <p className={styles.heroTagline}>{meta.tagline}</p>
          </header>
        </RevealBlock>

        <div className={styles.contentColumns}>
          {/* 2. Left Column: Lo que forma parte de tu vida + Compréndete mejor */}
          <div className={styles.rightStack}>
            {linkedActivities.length > 0 ? (
              <RevealBlock delay={0.04} className={styles.sectionBlock}>
                <h2 className={styles.sectionHeading}>Lo que forma parte de tu vida</h2>
                <ul className={styles.planList}>
                  {linkedActivities.map((act) => (
                    <li key={act.id}>
                      <Link href="/semana?vista=habitual" className={styles.planCard}>
                        <div>
                          <span className={styles.planTitle} style={{ display: 'block' }}>{act.policy?.title ?? 'Actividad habitual'}</span>
                          <span className={styles.planMeta}>Actividad habitual relacionada</span>
                        </div>
                        <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </RevealBlock>
            ) : null}

            <RevealBlock delay={0.06} className={styles.sectionBlock}>
              <h2 className={styles.sectionHeading}>Compréndete mejor</h2>
              <div className={styles.actionCard}>
                <div className={styles.actionCardTop}>
                  <span className={styles.iconPill} style={{ background: meta.bgGlow, color: meta.accent }}>
                    <TerritoryIcon size={18} aria-hidden="true" />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <h3 className={styles.cardHeading}>Explora tu {label.toLowerCase()}</h3>
                    <p className={styles.cardSub}>
                      {required > 0 && settled > 0
                        ? `${stateLabel}: ${settled} de ${required} respuestas registradas (${percent}%).`
                        : 'Preguntas para reconocer aspectos de este ámbito, a tu ritmo.'}
                    </p>
                  </div>
                </div>

                {required > 0 && settled > 0 ? (
                  <div className={styles.coverageTrack} aria-hidden="true">
                    <i className={styles.coverageFill} style={{ width: `${percent}%`, background: meta.accent }} />
                  </div>
                ) : null}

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
                  <span>{explored ? 'Revisar o actualizar exploración' : settled > 0 ? 'Continuar exploración' : 'Comenzar exploración'}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>

                {declaredModules.length > 0 ? (
                  <Link href="/diagnostico/resultado" className={styles.goldInlineLink}>
                    Consultar tus respuestas declaradas →
                  </Link>
                ) : null}

                {exceptions.length > 0 ? (
                  <Link href={exceptionsHref} className={styles.goldInlineLink}>
                    {showExceptions ? 'Ocultar excepciones guardadas' : `Ver ${exceptions.length} ${exceptions.length === 1 ? 'excepción guardada' : 'excepciones guardadas'}`}
                  </Link>
                ) : null}
              </div>

              {showExceptions ? (
                <div className={styles.exceptionsBox} aria-labelledby="mk-ambito-exceptions">
                  <h3 id="mk-ambito-exceptions" className={styles.cardHeading}>Excepciones guardadas</h3>
                  <p className={styles.cardSub}>Una excepción no cuenta como un sí ni como un no.</p>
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
                    <p className={styles.cardSub}>No hay excepciones guardadas en este ámbito.</p>
                  )}
                </div>
              ) : null}
            </RevealBlock>
          </div>

          {/* 3. Right Column: Lo que estás construyendo + Lo que has compartido */}
          <div className={styles.rightStack}>
            <RevealBlock delay={0.1} className={styles.sectionBlock}>
              <h2 className={styles.sectionHeading}>Lo que estás construyendo</h2>
              {focus ? (
                <div className={styles.nextCard}>
                  <div className={styles.nextHeader}>
                    <p className={styles.nextEyebrow}>Plan en este ámbito</p>
                    <span className={styles.stageBadge} data-tone={planStageTone(focus.stage)}>
                      <StatusDot tone={stageDotTone(focus.stage)} />
                      {planStageLabel(focus.stage)}
                    </span>
                  </div>
                  <h3 className={styles.nextTitle}>{next.title}</h3>
                  <p className={styles.nextBody}>{next.body}</p>
                  <div className={styles.nextActions}>
                    <ButtonLink variant="secondary" href={next.href}>
                      {next.cta}
                    </ButtonLink>
                    {next.secondary ? (
                      <Link href={next.secondary.href} className={styles.secondaryLink}>{next.secondary.label}</Link>
                    ) : null}
                  </div>
                </div>
              ) : (
                <Link href={`/disenar?territorio=${encodeURIComponent(territory)}`} className={styles.transformLink}>
                  <span className={styles.iconPill} style={{ background: 'rgba(221, 184, 120, 0.14)', color: '#ddb878' }}>
                    <Target size={18} aria-hidden="true" />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <strong className={styles.cardHeading}>Diseñar un cambio</strong>
                    <span className={styles.cardSub} style={{ display: 'block' }}>
                      Convierte una decisión de {label.toLowerCase()} en un plan concreto.
                    </span>
                  </span>
                  <ChevronRight size={18} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
                </Link>
              )}

              {otherPlans.length > 0 ? (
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
              ) : null}
            </RevealBlock>

            <RevealBlock delay={0.14} className={styles.sectionBlock}>
              <h2 className={styles.sectionHeading}>Lo que has compartido</h2>
              <div className={styles.discoveryCard}>
                {linkedReflections.length > 0 ? (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {linkedReflections.slice(0, 2).map((ref) => (
                      <blockquote
                        key={ref.id}
                        style={{
                          margin: 0,
                          padding: '12px 14px',
                          borderRadius: 12,
                          border: '1px solid rgba(221, 184, 120, 0.24)',
                          background: 'rgba(221, 184, 120, 0.04)',
                        }}
                      >
                        <p
                          style={{
                            margin: '0 0 6px',
                            fontFamily: 'var(--font-editorial)',
                            fontSize: 16,
                            lineHeight: 1.5,
                            color: '#f3f1ed',
                          }}
                        >
                          «{ref.note}»
                        </p>
                        <footer className={styles.cardSub}>
                          Escrito por ti, {formatShortDay(ref.day)}
                        </footer>
                      </blockquote>
                    ))}
                  </div>
                ) : null}

                {shownReadings.length > 0 ? (
                  <>
                    <h3 className={styles.cardHeading}>Observaciones sobre tus respuestas</h3>
                    <p className={styles.cardSub}>
                      Al diseñar un cambio tú decides si te representan.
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
                ) : linkedReflections.length === 0 ? (
                  <>
                    <h3 className={styles.cardHeading}>Respuestas y notas</h3>
                    <p className={styles.cardSub}>
                      {hasAnswers || settled > 0
                        ? `Tienes ${settled} ${settled === 1 ? 'respuesta registrada' : 'respuestas registradas'} en este ámbito.`
                        : 'Aquí aparecerán tus respuestas y reflexiones vinculadas a este ámbito.'}
                    </p>
                  </>
                ) : null}

                <Link href={declaredModules.length > 0 ? '/diagnostico/resultado' : '/perfil'} className={styles.goldInlineLink}>
                  {declaredModules.length > 0 ? 'Ver todas tus respuestas →' : 'Consultar Perfil Maestro →'}
                </Link>
              </div>
            </RevealBlock>
          </div>
        </div>
      </div>
    </MkMotionProvider>
  );
}
