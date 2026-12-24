'use client';

import Link from 'next/link';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { useLeaveConfirm } from '@/components/app-shell/LeaveGuard';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError } from '@/lib/journey-api';
import { readDesignResume } from '@/lib/design-resume';
import { fetchDesign, fetchDesignContext, type DesignContext, type DesignView } from '@/lib/intervention-api';
import { territoryLabel } from '@/lib/design-flow';
import { DESIGN_STEPS, loadLine, substantiveActionCount, weeksLabel } from '@/lib/plan-design';
import { StepActions } from './StepActions';
import { StepChange } from './StepChange';
import { StepResult } from './StepResult';
import { StepReview } from './StepReview';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { DirectionalStage, MkMotionProvider } from '@/components/motion/MkMotion';
import { StepStrategy } from './StepStrategy';
import styles from './PlanDesignFlow.module.css';

function FlowBar({
  step,
  onGo,
  onClose,
  onBackToPicker,
}: {
  step: number;
  onGo: (n: number) => void;
  onClose: () => void;
  onBackToPicker: () => void;
}) {
  const total = DESIGN_STEPS.length;
  return (
    <header className={`mk-dn-bar ${styles.bar}`}>
      <div className={`mk-dn-bar__top ${styles.topRow}`}>
        {step > 1 ? (
          <Button variant="ghost" className={styles.backBtn} aria-label="Volver" onClick={() => onGo(step - 1)}>
            <ArrowLeft size={18} aria-hidden="true" />
            <span>{`Paso ${step} de ${total} · ${DESIGN_STEPS[step - 1]}`}</span>
          </Button>
        ) : (
          <Button variant="icon" aria-label="Volver a elegir ámbito" onClick={onBackToPicker}>
            <ArrowLeft size={20} aria-hidden="true" />
          </Button>
        )}
        {step === 1 ? <p className={styles.flowTitle}>Diseñar mi plan</p> : null}
        <Button variant="ghost" className={styles.exitBtn} onClick={onClose}>
          Guardar y salir
        </Button>
      </div>
      {step === 1 ? (
        <p className={`mk-ds-progress__now ${styles.stepLabel}`}>{`Paso ${step} de ${total} · ${DESIGN_STEPS[step - 1]}`}</p>
      ) : null}
      <nav className="mk-dn-track" aria-hidden="true">
        <ol className={`mk-ds-progress__bars ${styles.trackBars}`}>
          {DESIGN_STEPS.map((name, index) => {
            const number = index + 1;
            const state = number < step ? 'reached' : number === step ? 'current' : 'ahead';
            return (
              <li key={name}>
                <span className={`mk-dn-track__seg ${styles.trackSeg}`} data-state={state} />
              </li>
            );
          })}
        </ol>
      </nav>
    </header>
  );
}

function DesktopPlanSummary({ design }: { design: DesignView }) {
  const hasChange = Boolean(design.change.text?.trim());
  const hasResult = Boolean(design.result.saved && design.result.soughtOutcome?.trim());
  const strategyLabel =
    design.strategy?.kind === 'CATALOG'
      ? design.template?.title
      : design.strategy?.kind === 'OWN'
        ? design.strategy.approach?.trim() || 'Estrategia propia'
        : null;
  const hasActions = design.actions.length > 0;
  if (!hasChange && !hasResult && !strategyLabel && !hasActions) return null;

  return (
    <aside className={styles.summaryAside} aria-label="Resumen de tu plan">
      <p className={styles.summaryEyebrow}>Tu plan</p>
      {hasChange ? (
        <div className={styles.summaryBlock}>
          <p className={styles.summaryLabel}>Cambio elegido</p>
          <p className={styles.summaryValue}>{design.change.text}</p>
        </div>
      ) : null}
      {hasResult ? (
        <div className={styles.summaryBlock}>
          <p className={styles.summaryLabel}>
            {design.result.mode === 'EXPLORATION' ? 'Aprendizaje' : 'Objetivo'}
          </p>
          <p className={styles.summaryValue}>{design.result.soughtOutcome}</p>
          <p className={styles.summaryMeta}>Revisión en {weeksLabel(design.result.horizonWeeks)}</p>
        </div>
      ) : null}
      {strategyLabel ? (
        <div className={styles.summaryBlock}>
          <p className={styles.summaryLabel}>Estrategia</p>
          <p className={styles.summaryValue}>{strategyLabel}</p>
        </div>
      ) : null}
      {hasActions ? (
        <div className={styles.summaryBlock}>
          <p className={styles.summaryLabel}>Acciones ({design.actions.length})</p>
          {design.actions.map((act) => (
            <p key={act.key} className={styles.summaryValue}>{act.title || 'Acción en borrador'}</p>
          ))}
          <p className={styles.summaryMeta}>
            {loadLine(design.load.byWeek, { substantiveActionCount: substantiveActionCount(design.actions) })}
          </p>
        </div>
      ) : null}
    </aside>
  );
}

export function PlanDesignFlow({ territory, planId }: { territory: string; planId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestLeave = useLeaveConfirm();
  const { user } = useAuthSession();
  const [context, setContext] = useState<DesignContext | null>(null);
  const [design, setDesign] = useState<DesignView | null>(null);
  const [returnToReview, setReturnToReview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const paso = Number(searchParams.get('paso') || 0);
  const pasoAtOpen = useRef(paso);
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);
  pathnameRef.current = pathname;
  routerRef.current = router;

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setNotFound(false);
    try {
      if (planId) {
        const view = await fetchDesign(token, territory, planId);
        setDesign(view);
        setContext(view.context);
        if (!(pasoAtOpen.current >= 1 && pasoAtOpen.current <= 5)) {
          const resume = readDesignResume();
          const paso = resume?.planId === view.planId ? resume.paso : view.resumeStep;
          routerRef.current.replace(`${pathnameRef.current}?paso=${paso}&territorio=${view.territory}`, { scroll: false });
        }
      } else {
        setContext(await fetchDesignContext(token, territory));
      }
    } catch (err) {
      if (err instanceof JourneyApiError && err.status === 404) {
        setNotFound(true);
        return;
      }
      setError(err instanceof Error ? err.message : 'No pudimos cargar tu plan. Inténtalo nuevamente.');
    }
  }, [planId, territory]);

  useEffect(() => { void load(); }, [load]);

  const reachable = design ? (design.resumeStep >= 4 ? 5 : design.resumeStep) : 1;
  const rawStep = planId ? (paso >= 1 && paso <= 5 ? paso : design?.resumeStep ?? 1) : 1;
  const step = planId && design ? Math.min(rawStep, reachable) : rawStep;
  const prevStepRef = useRef(step);
  const direction: 1 | -1 = step < prevStepRef.current ? -1 : 1;
  useEffect(() => {
    prevStepRef.current = step;
  }, [step]);

  function go(next: number, view?: DesignView) {
    const target = view ?? design;
    if (!target) return;
    router.replace(`/disenar/${target.planId}?paso=${next}&territorio=${target.territory}`, { scroll: false });
  }

  function navigate(next: number, opts?: { fromReview?: boolean }) {
    requestLeave(() => {
      setReturnToReview(Boolean(opts?.fromReview));
      go(next);
    });
  }

  function saved(view: DesignView, next?: number) {
    setDesign(view);
    setContext(view.context);
    if (next) {
      if (returnToReview && view.resumeStep >= 4) {
        setReturnToReview(false);
        go(5, view);
      } else {
        go(next, view);
      }
    }
  }

  if (notFound) {
    return (
      <section className="mk-ds-card" role="alert">
        <p>No encontramos ese borrador en esta cuenta.</p>
        <ButtonLink href="/disenar">Diseñar otro plan</ButtonLink>
      </section>
    );
  }

  if (error) {
    return (
      <MemberError title="No pudimos cargar tu plan" message={error} onRetry={() => void load()} />
    );
  }
  if (!context || (planId && !design)) {
    return <MemberLoading label="Cargando tu plan" lines={2} />;
  }

  if (design && design.stage !== 'PREPARING') {
    return (
      <section className="mk-ds-card">
        <h2 className="mk-ds-question">Este plan ya está en marcha</h2>
        <p>Las acciones se ajustan en la revisión de la semana. El resultado, desde la ficha. Lo ya registrado no se reescribe.</p>
        <div className="mk-ds-actions">
          <ButtonLink variant="primary" href={`/semana/revision?planId=${design.planId}`}>Ir a la revisión</ButtonLink>
          <ButtonLink href={`/planes/${design.planId}`}>Ver la ficha</ButtonLink>
        </div>
      </section>
    );
  }

  const territoryName = territoryLabel(territory);
  const showDesktopSummary = Boolean(design && step >= 2 && step <= 4 && design.change.text?.trim());

  return (
    <MkMotionProvider>
      <div className={`mk-ds-card mk-dp mk-dn-flow ${styles.flowRoot}`}>
        <FlowBar
          step={step}
          onGo={(n) => navigate(n)}
          onClose={() => requestLeave(() => router.push('/planes'))}
          onBackToPicker={() => requestLeave(() => router.push('/disenar?elegir=1'))}
        />
        <div className={`${styles.bodyGrid} ${showDesktopSummary ? styles.bodyGridWithAside : ''}`}>
          <div className={styles.mainCol}>
            {step !== 1 ? (
              <div className={styles.metaRow}>
                <Link
                  href="/disenar?elegir=1"
                  className={styles.territoryBtn}
                  aria-label={`Cambiar ámbito, actualmente ${territoryName}`}
                >
                  <span className={styles.territoryIcon} style={{ color: territoryIdentity(territory).color }}>
                    <MkIcon concept={territoryIdentity(territory).concept} size={16} />
                  </span>
                  <span>{territoryName}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
                {user ? (
                  <ButtonLink href="/planes" variant="ghost">
                    Mis planes
                  </ButtonLink>
                ) : null}
              </div>
            ) : null}
            <DirectionalStage
              stageKey={`design-step-${step}`}
              direction={direction}
              onSceneEnter={() => {
                window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
                document.documentElement.scrollTop = 0;
              }}
            >
              <div className={`mk-dn-step${step === 1 ? ' mk-dn-step--change' : ''}${step === 2 ? ' mk-dn-step--result' : ''}`}>
                {step === 1 ? (
                  <StepChange
                    territory={territory}
                    context={context}
                    design={design}
                    onSaved={(view, meta) => {
                      if (meta?.advance === false) {
                        setDesign(view);
                        setContext(view.context);
                        if (!planId) {
                          router.replace(`/disenar/${view.planId}?paso=1&territorio=${view.territory}`, { scroll: false });
                        }
                        if (meta.leaveTo) router.push(meta.leaveTo);
                        return;
                      }
                      if (!planId) {
                        setDesign(view);
                        setContext(view.context);
                        router.replace(`/disenar/${view.planId}?paso=2&territorio=${view.territory}`, { scroll: false });
                        return;
                      }
                      saved(view, 2);
                    }}
                  />
                ) : null}
                {design && step === 2 ? <StepResult design={design} onSaved={(view) => saved(view, 3)} /> : null}
                {design && step === 3 ? <StepStrategy design={design} onSaved={(view) => saved(view, 4)} /> : null}
                {design && step === 4 ? <StepActions design={design} onSaved={(view, next) => saved(view, next)} /> : null}
                {design && step === 5 ? (
                  <StepReview
                    design={design}
                    onGo={(targetStep) => navigate(targetStep, { fromReview: true })}
                    onReload={() => void load()}
                  />
                ) : null}
              </div>
            </DirectionalStage>
          </div>
          {showDesktopSummary && design ? <DesktopPlanSummary design={design} /> : null}
        </div>
      </div>
    </MkMotionProvider>
  );
}
