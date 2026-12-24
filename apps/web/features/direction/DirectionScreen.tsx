'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  handoffFromExplorationDraft,
  readDirectionExploreHandoff,
  writeDirectionExploreHandoff,
  type DirectionExploreHandoff,
} from '@/lib/direction-explore-handoff';
import { IkigaiDirectionIncorporate } from './IkigaiDirectionIncorporate';
import {
  fetchDirection,
  fetchDirectionExploration,
  fetchDirectionOverview,
  saveDirection,
  type DirectionExplorationDraft,
  type DirectionMode,
  type DirectionOverview,
  type DirectionSourceId,
  type MemberDirection,
} from '@/lib/journey-api';
import { DIRECTION_STATUS, directionStatusLabel, savedDateLabel } from '@/lib/direction-ui';
import { territoryLabel } from '@/lib/design-flow';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { MemberError, MemberLoading, MemberNote } from '@/components/member/MemberState';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { TextAreaField } from '@/components/ui/Field';
import { MkIcon, type MkIconConcept } from '@/components/ui/MkIcon';
import { cn } from '@/lib/utils/cn';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { DirectionCompass } from '@/components/member/visuals/MasteryArt';
import { MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import styles from './Direction.module.css';
import { DirectionExplorationWizard } from './DirectionExplorationWizard';
import { DirectionSynthesisContext } from './DirectionSynthesisContext';
import { DirectionUnknownWelcome } from './DirectionUnknownWelcome';

const MODES: { id: DirectionMode; title: string; hint: string; icon: MkIconConcept }[] = [
  {
    id: 'CLEAR',
    title: 'Tengo clara mi dirección',
    hint: 'Quiero expresar hacia dónde quiero ir.',
    icon: 'tool.direccion',
  },
  {
    id: 'EXPLORE',
    title: 'Tengo una idea',
    hint: 'Sé lo que quiero, pero necesito darle forma.',
    icon: 'tool.idea',
  },
  {
    id: 'UNKNOWN',
    title: 'Todavía estoy explorando',
    hint: 'Quiero descubrir qué es importante para mí.',
    icon: 'tool.exploracion',
  },
];

type Snapshot = {
  mode: DirectionMode;
  statement: string;
  desiredChange: string;
};

type PagePhase = 'overview' | 'choose' | 'develop' | 'ikigai';

/** CLEAR y EXPLORE se persisten con `saveDirection` y el `mode` del contrato; el backend asigna el estado de dirección. La UI no convierte EXPLORE en propósito confirmado. */
const CLEAR_FIELD = {
  label: '¿Qué quieres construir, cuidar o aportar?',
  placeholder: 'Por ejemplo: compartir lo que sé para que otros sean más autónomos',
} as const;

const EXPLORE_FIELD = {
  label: '¿Qué dirección te gustaría explorar?',
  help: 'Puedes cambiar esta idea a medida que aprendas más sobre ti.',
  placeholder: 'Por ejemplo: explorar cómo enseñar sin quemarme',
} as const;

function DirectionChoice({
  title,
  hint,
  href,
  onClick,
}: {
  title: string;
  hint?: string;
  href?: string;
  onClick?: () => void;
}) {
  const className = cn(cardClassName({ interactive: true }), styles.option);
  const body = (
    <>
      <span className={styles.optionText}>
        <span className={styles.optionTitle}>{title}</span>
        {hint ? <span className={styles.optionHint}>{hint}</span> : null}
      </span>
      <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
    </>
  );
  if (href) return <Link href={href} className={className}>{body}</Link>;
  return (
    <button type="button" className={className} onClick={onClick}>
      {body}
    </button>
  );
}

function hasDirectionSources(sources: MemberDirection['sources']): boolean {
  return Boolean(sources.vision || sources.values.length > 0 || sources.ikigaiPurpose);
}

function shouldOpenDevelopView(m: DirectionMode, statement: string, desiredChange: string): boolean {
  if (statement.trim() || desiredChange.trim()) return true;
  if (m === 'CLEAR' || m === 'EXPLORE') return true;
  return false;
}

function explorationShowsOnOverview(draft: DirectionExplorationDraft | null): draft is DirectionExplorationDraft {
  if (!draft || draft.step === 'intro') return false;
  return true;
}

function explorationOverviewCopy(draft: DirectionExplorationDraft): { badge: string; help: string } {
  if (draft.step !== 'done') {
    return { badge: 'En curso', help: 'Tienes una exploración empezada. Puedes retomarla donde la dejaste.' };
  }
  if (!draft.directionPublished) {
    return { badge: 'Ficha guardada', help: 'Guardaste la exploración sin publicar una dirección nueva.' };
  }
  if (draft.trialChoice === 'accepted' && !draft.trialFollowup) {
    return {
      badge: 'Prueba pendiente',
      help: 'Aceptaste una prueba en la exploración. Puedes contar cómo fue o llevarla a Diseñar.',
    };
  }
  return { badge: 'Exploración hecha', help: 'Puedes revisar la exploración o usar la prueba para diseñar un cambio.' };
}

function DirectionSourcesBlock({
  sources,
  used,
  onUse,
}: {
  sources: MemberDirection['sources'];
  used: DirectionSourceId[];
  onUse: (text: string, id: DirectionSourceId) => void;
}) {
  const rows: { id: DirectionSourceId; label: string; text: string; seed: string }[] = [];
  if (sources.vision) rows.push({ id: 'vision', label: 'Tu visión', text: sources.vision, seed: sources.vision });
  if (sources.values.length) rows.push({ id: 'values', label: 'Valores que elegiste', text: sources.values.join(', '), seed: sources.values.join('. ') });
  if (sources.ikigaiPurpose) {
    rows.push({ id: 'ikigaiPurpose', label: 'Frase de tu cruce IKIGAI', text: sources.ikigaiPurpose, seed: sources.ikigaiPurpose });
  }
  return (
    <section className="mk-dir-mode__section" aria-labelledby="dir-sources-title">
      <h3 id="dir-sources-title" className="mk-dir-mode__section-title">Partir de lo que ya escribiste</h3>
      <p className="mk-m-field-help">
        Si alguna te resuena, úsala como base y ajústala abajo.
      </p>
      <ul className="mk-dir-mode__sources">
        {rows.map((row) => {
          const isUsed = used.includes(row.id);
          return (
            <li key={row.id} className="mk-dir-mode__source">
              <p className="mk-dir-mode__source-label">{row.label}</p>
              <p className="mk-plans-body">{row.text}</p>
              <Button block aria-pressed={isUsed} onClick={() => onUse(row.seed, row.id)}>
                {isUsed ? 'Usada como base' : 'Usar como base'}
              </Button>
            </li>
          );
        })}
      </ul>
      <ButtonLink variant="ghost" href="/proposito/respuestas">Ver todas tus respuestas</ButtonLink>
    </section>
  );
}

function DirectionSaved({
  data,
  overview,
  notice,
  overviewError,
  onRetryOverview,
  exploration,
  onResumeExploration,
  onDesignFromExploration,
  onChange,
}: {
  data: MemberDirection;
  overview: DirectionOverview | null;
  notice: string | null;
  overviewError: boolean;
  onRetryOverview: () => void;
  exploration: DirectionExplorationDraft | null;
  onResumeExploration: () => void;
  onDesignFromExploration: () => void;
  onChange: () => void;
}) {
  const router = useRouter();
  const mode = data.mode;
  const status = mode ? DIRECTION_STATUS[mode] : null;
  const savedAt = overview?.history.find((row) => row.current)?.savedAt ?? data.updatedAt;
  const older = (overview?.history ?? []).filter((row) => !row.current);
  const plans = overview?.linkedPlans ?? [];
  const answered = (overview?.evidence ?? []).filter((row) => row.answered > 0).map((row) => row.title);
  const statusEyebrow =
    mode === 'CLEAR'
      ? 'MI DIRECCIÓN CONFIRMADA'
      : mode === 'EXPLORE'
        ? 'MI DIRECCIÓN PROVISIONAL'
        : 'MI DIRECCIÓN EN EXPLORACIÓN';

  function handleDesignFromDirection() {
    if (data.statement?.trim()) {
      writeDirectionExploreHandoff({
        statement: data.statement.trim(),
        desiredChange: data.desiredChange ?? null,
      }, 'DESIGN');
    }
    router.push('/disenar');
  }

  return (
    <MkMotionProvider>
    <div className={cn(styles.page, styles.pageOverview)}>
      <header className="mk-dir-page__header">
        <p className={styles.eyebrow} style={{ color: 'var(--mk-gold, #ddb878)', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: 11, fontWeight: 700 }}>
          Mi dirección
        </p>
        <h1 className={styles.heroTitle} style={{ marginTop: 4 }}>Lo que quiero construir.</h1>
      </header>
      {notice ? <MemberNote tone="success">{notice}</MemberNote> : null}
      {overviewError ? (
        <MemberNote tone="warning" actions={(
          <Button onClick={onRetryOverview}>Reintentar resumen</Button>
        )}>
          No pudimos cargar el resumen de versiones y planes. Tu dirección sigue guardada.
        </MemberNote>
      ) : null}

      <div className={styles.overviewGrid}>
        <div className={styles.overviewMain}>
          <RevealBlock delay={0}>
          <section className={styles.statementPanel} aria-label="Tu dirección actual">
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
              <DirectionCompass angleDeg={mode === 'EXPLORE' ? 18 : 0} />
            </div>
            <div className={styles.statusRow} style={{ justifyContent: 'center' }}>
              <span className={styles.statusPill}>
                <MkIcon concept="pillar.espiritu" size={14} />
                {statusEyebrow}
              </span>
            </div>
            <p
              className={styles.statementText}
              style={{ fontFamily: 'var(--font-editorial)', textAlign: 'center', margin: '6px 0' }}
            >
              «{data.statement}»
            </p>
            <p className={styles.savedDate} style={{ textAlign: 'center', margin: 0 }}>
              {savedAt ? `Escrita por ti, ${savedDateLabel(savedAt)}` : 'Escrita por ti'}
            </p>
            {status ? <p className={styles.statusHelp} style={{ textAlign: 'center' }}>{status.help}</p> : null}
            <div className={styles.actionsRow} style={{ justifyContent: 'center' }}>
              <Button variant="primary" onClick={onChange}>Revisar mi dirección</Button>
              <ButtonLink
                variant="secondary"
                href="/disenar"
                onClick={() => {
                  if (data.statement?.trim()) {
                    writeDirectionExploreHandoff({
                      statement: data.statement.trim(),
                      desiredChange: data.desiredChange ?? null,
                      sourceKind: 'DIRECTION',
                      sourceLabel: 'Tu dirección personal',
                      sourceHref: '/proposito',
                      sourceExcerpt: data.statement.trim(),
                      origin: data.purposeRevisionId
                        ? { kind: 'DIRECTION', sourceId: data.purposeRevisionId, versionId: data.purposeRevisionId }
                        : null,
                    }, 'DESIGN');
                  }
                }}
              >
                Diseñar un cambio
              </ButtonLink>
            </div>
            <details className={styles.footnote}>
              <summary>Qué pasa si revisas tu dirección</summary>
              <p className="mk-m-muted mk-dir-page__footnote">
                Se guarda como versión nueva. Las anteriores y tus planes no se modifican automáticamente.
              </p>
            </details>
          </section>
          </RevealBlock>

          {explorationShowsOnOverview(exploration) ? (
            <section className={styles.panelSection} aria-labelledby="dir-exploration-resume">
              <h2 id="dir-exploration-resume" className={styles.sectionTitle}>Tu exploración</h2>
              {(() => {
                const copy = explorationOverviewCopy(exploration);
                return (
                  <>
                    <span className="mk-m-badge">{copy.badge}</span>
                    <p className="mk-m-field-help">{copy.help}</p>
                    <div className={styles.actionsRow}>
                      <Button variant="secondary" onClick={onResumeExploration}>
                        {exploration.step === 'done' ? 'Revisar exploración' : 'Retomar exploración'}
                      </Button>
                      {(exploration.trialChoice === 'accepted' || exploration.questionAccepted?.trim()) ? (
                        <Button variant="ghost" onClick={onDesignFromExploration}>Llevar a Diseñar</Button>
                      ) : null}
                    </div>
                  </>
                );
              })()}
            </section>
          ) : null}

          <section className={styles.panelSection} aria-labelledby="dir-saved-plans">
            <h2 id="dir-saved-plans" className={styles.sectionTitle}>De la dirección a la acción</h2>
            {plans.length ? (
              <ul className="mk-dir-saved__plans">
                {plans.map((plan) => (
                  <li key={plan.id}>
                    <DirectionChoice
                      href={`/planes/${plan.id}`}
                      title={plan.title}
                      hint={`${plan.territory ? `${territoryLabel(plan.territory)}. ` : ''}${plan.current ? 'Con esta dirección.' : `Con una dirección anterior${plan.directionStatement ? `: «${plan.directionStatement}»` : ''}.`}`}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mk-m-field-help">Todavía no hay planes vinculados a esta dirección. Cuando decidas actuar, puedes diseñar un cambio desde aquí.</p>
            )}
          </section>
        </div>

        <aside className={styles.overviewSide}>
          <section className={styles.panelSection} aria-label="Dale forma a lo que importa">
            <h2 className={styles.sectionTitle}>Dale forma a lo que importa</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              <Link href="/proposito/hoja" className={styles.toolRow}>
                <span className={styles.toolIcon}>
                  <MkIcon concept="tool.proposito" size={20} />
                </span>
                <span className={styles.modeText}>
                  <span className={styles.modeTitle}>Mi hoja de propósito</span>
                  <span className={styles.modeHint}>Nueve perspectivas para reconocer quién eres.</span>
                </span>
                <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
              </Link>
              <Link href="/ikigai/empezar" className={styles.toolRow}>
                <span className={styles.toolIcon}>
                  <MkIcon concept="tool.exploracion" size={20} />
                </span>
                <span className={styles.modeText}>
                  <span className={styles.modeTitle}>Mi IKIGAI</span>
                  <span className={styles.modeHint}>Explora conexiones entre lo que te importa.</span>
                </span>
                <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section className={styles.panelSection} aria-labelledby="dir-saved-from">
            <h2 id="dir-saved-from" className={styles.sectionTitle}>De dónde salió</h2>
            {data.sourcesUsed.length ? (
              <ul className="mk-dir-saved__list">
                {data.sourcesUsed.map((row) => (
                  <li key={row.id}>
                    <p className="mk-dir-mode__source-label">{row.label}</p>
                    <p className="mk-plans-body">{row.text}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mk-m-field-help">La escribiste con tus propias palabras.</p>
            )}
          </section>

          {older.length ? (
            <details className="mk-dir-ev">
              <summary className="mk-dir-ev__summary">
                <span className="mk-dir-ev__title">Versiones anteriores</span>
                <span className="mk-dir-ev__count">{older.length}</span>
              </summary>
              <ul className="mk-dir-ev__list">
                {older.map((row) => (
                  <li key={row.purposeRevisionId} className="mk-dir-ev__group">
                    <p className="mk-dir-ev__answer">{row.statement}</p>
                    <p className="mk-dir-ev__hint">
                      {directionStatusLabel(row.mode)}. Guardada el {savedDateLabel(row.savedAt)}.
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {answered.length ? (
            <section className={styles.panelSection} aria-labelledby="dir-saved-answers">
              <h2 id="dir-saved-answers" className={styles.sectionTitle}>Lo que ya respondiste</h2>
              <DirectionChoice
                href="/proposito/respuestas"
                title="Consultar mis respuestas"
                hint={`${answered.length > 1 ? `${answered.slice(0, -1).join(', ')} y ${answered[answered.length - 1]}` : answered[0]}, tal como las escribiste.`}
              />
            </section>
          ) : null}
        </aside>
      </div>
    </div>
    </MkMotionProvider>
  );
}

export function DirectionScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromIkigai = searchParams.get('desde') === 'ikigai';
  const [ikigaiHandoff, setIkigaiHandoff] = useState<DirectionExploreHandoff | null>(null);
  const blockWizardReopen = useRef(false);
  const [data, setData] = useState<MemberDirection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<DirectionMode>('UNKNOWN');
  const [statement, setStatement] = useState('');
  const [desiredChange, setDesiredChange] = useState('');
  const [savedSnap, setSavedSnap] = useState<Snapshot | null>(null);
  const [phase, setPhase] = useState<PagePhase>('choose');
  const [saving, setSaving] = useState(false);
  const [modeChangeOpen, setModeChangeOpen] = useState(false);
  const [pendingMode, setPendingMode] = useState<DirectionMode | null>(null);
  const [pickedMode, setPickedMode] = useState<DirectionMode | null>(null);
  const [backToChoosePending, setBackToChoosePending] = useState(false);
  const [unknownExploring, setUnknownExploring] = useState(false);
  const [skipWizardIntro, setSkipWizardIntro] = useState(false);
  const [overview, setOverview] = useState<DirectionOverview | null>(null);
  const [overviewError, setOverviewError] = useState(false);
  const [exploration, setExploration] = useState<DirectionExplorationDraft | null>(null);
  const [usedSources, setUsedSources] = useState<DirectionSourceId[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const chooseHeadingRef = useRef<HTMLHeadingElement>(null);
  const developRegionRef = useRef<HTMLDivElement>(null);

  const loadOverview = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    setOverviewError(false);
    fetchDirectionOverview(token)
      .then(setOverview)
      .catch(() => {
        setOverview(null);
        setOverviewError(true);
      });
  }, []);

  const load = useCallback((opts?: { allowWizardReopen?: boolean }) => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver tu dirección.');
      return;
    }
    loadOverview();
    const allowReopen = opts?.allowWizardReopen !== false && !blockWizardReopen.current;
    fetchDirection(token)
      .then((view) => {
        setData(view);
        const m = view.mode ?? 'UNKNOWN';
        const st = view.statement ?? '';
        const dc = view.desiredChange ?? '';
        setMode(m);
        setStatement(st);
        setDesiredChange(dc);
        setSavedSnap({ mode: m, statement: st, desiredChange: dc });
        setUsedSources([]);
        const incoming = readDirectionExploreHandoff('DIRECTION');
        if (incoming?.sourceKind === 'IKIGAI' && (incoming.sourceExcerpt?.trim() || incoming.statement.trim())) {
          setIkigaiHandoff(incoming);
          setPhase('ikigai');
          fetchDirectionExploration(token)
            .then((exp) => setExploration(exp.draft))
            .catch(() => setExploration(null));
          return;
        }
        if (fromIkigai) {
          setNotice('Abre el resultado de IKIGAI y elige una conclusión para incorporarla.');
        }
        if (st.trim()) {
          setPhase('overview');
          fetchDirectionExploration(token)
            .then((exp) => setExploration(exp.draft))
            .catch(() => setExploration(null));
          return;
        }
        setPhase(shouldOpenDevelopView(m, st, dc) ? 'develop' : 'choose');
        if (m === 'UNKNOWN') {
          fetchDirectionExploration(token)
            .then((exp) => {
              setExploration(exp.draft);
              if (allowReopen && exp.draft.step !== 'intro') {
                setUnknownExploring(true);
                setPhase('develop');
              }
            })
            .catch(() => setExploration(null));
        } else {
          setExploration(null);
        }
      })
      .catch(() => setError('No pudimos cargar tu dirección. Inténtalo nuevamente.'));
  }, [loadOverview]);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = useMemo(() => {
    if (!savedSnap) return false;
    return (
      mode !== savedSnap.mode
      || statement !== savedSnap.statement
      || desiredChange !== savedSnap.desiredChange
    );
  }, [mode, statement, desiredChange, savedSnap]);

  const textDirty = useMemo(() => {
    if (!savedSnap) return Boolean(statement.trim() || desiredChange.trim());
    return statement !== savedSnap.statement || desiredChange !== savedSnap.desiredChange;
  }, [statement, desiredChange, savedSnap]);

  const savedHasText = Boolean(savedSnap?.statement.trim() || savedSnap?.desiredChange.trim());
  const statementTrimmed = statement.trim();
  const canSave = statementTrimmed.length > 0;
  const unchanged = !dirty && savedHasText;
  const editorLeaveDirty = (mode === 'CLEAR' || mode === 'EXPLORE') && phase === 'develop' && textDirty;
  useLeaveGuard(editorLeaveDirty && !saving);

  function resumeExploration() {
    blockWizardReopen.current = false;
    setSkipWizardIntro(true);
    setUnknownExploring(true);
    setNotice(null);
  }

  function goToDesignFromExploration() {
    const payload = exploration ? handoffFromExplorationDraft(exploration) : null;
    if (payload) writeDirectionExploreHandoff(payload, 'DESIGN');
    router.push('/disenar');
  }

  async function onSave(): Promise<void> {
    const token = getAccessToken();
    if (!token || saving) return;
    if (!statementTrimmed) {
      setError(
        mode === 'CLEAR'
          ? 'Escribe tu propósito antes de guardar.'
          : 'Escribe la idea que quieres explorar antes de guardar.',
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveDirection(token, {
        mode,
        statement: statementTrimmed,
        desiredChange: desiredChange.trim() || null,
        commandKey: crypto.randomUUID(),
        ...(mode === 'EXPLORE' && usedSources.length ? { sourceIds: usedSources } : {}),
      });
      setSavedSnap({
        mode,
        statement: statementTrimmed,
        desiredChange: desiredChange.trim(),
      });
      setNotice(mode === 'CLEAR'
        ? 'Guardamos tu propósito. Lo tendrás a mano al diseñar un cambio.'
        : 'Guardamos tu idea como dirección provisional. Puedes ajustarla cuando quieras.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar tu dirección. Inténtalo nuevamente.');
    } finally {
      setSaving(false);
    }
  }

  function useSource(text: string, id: DirectionSourceId) {
    setStatement(text);
    setUsedSources((current) => (current.includes(id) ? current : [...current, id]));
  }

  function startChange() {
    setNotice(null);
    setPhase('choose');
    requestAnimationFrame(() => {
      chooseHeadingRef.current?.focus({ preventScroll: true });
    });
  }

  function focusDevelopRegion() {
    requestAnimationFrame(() => {
      developRegionRef.current?.focus({ preventScroll: true });
    });
  }

  function goToChooseView() {
    setPhase('choose');
    setBackToChoosePending(false);
    setPendingMode(null);
    setModeChangeOpen(false);
    requestAnimationFrame(() => {
      chooseHeadingRef.current?.focus({ preventScroll: true });
    });
  }

  function applyModeChange(next: DirectionMode) {
    setMode(next);
    setUnknownExploring(false);
    setSkipWizardIntro(false);
    setPendingMode(null);
    setModeChangeOpen(false);
    setBackToChoosePending(false);
    setPhase('develop');
    focusDevelopRegion();
  }

  function openDevelopWithMode(next: DirectionMode) {
    if (next === mode) {
      setPhase('develop');
      focusDevelopRegion();
      return;
    }
    const losingText =
      (mode === 'CLEAR' || mode === 'EXPLORE')
      && textDirty;
    if (losingText) {
      setPendingMode(next);
      setBackToChoosePending(false);
      setModeChangeOpen(true);
      return;
    }
    setMode(next);
    setPhase('develop');
    focusDevelopRegion();
  }

  function requestBackToChoose() {
    const losingText = (mode === 'CLEAR' || mode === 'EXPLORE') && textDirty;
    if (losingText) {
      setBackToChoosePending(true);
      setPendingMode(null);
      setModeChangeOpen(true);
      return;
    }
    goToChooseView();
  }

  function beginUnknownExploration() {
    setSkipWizardIntro(true);
    setUnknownExploring(true);
  }

  if (error && !data) {
    return <MemberError title="Tu dirección" message={error} onRetry={() => load()} />;
  }

  if (!data) {
    return <MemberLoading label="Cargando tu dirección…" lines={2} />;
  }

  if (mode === 'UNKNOWN' && unknownExploring) {
    return (
      <DirectionExplorationWizard
        skipIntro={skipWizardIntro}
        onExit={() => {
          blockWizardReopen.current = true;
          setUnknownExploring(false);
          setSkipWizardIntro(false);
          setPhase(data?.statement ? 'overview' : 'choose');
          load({ allowWizardReopen: false });
        }}
        onSavedDirection={(kind) => {
          if (kind === 'published') {
            blockWizardReopen.current = true;
            setUnknownExploring(false);
            setSkipWizardIntro(false);
            setNotice('Publicamos tu dirección a partir de la exploración. No activa ningún plan.');
            setPhase('overview');
            load({ allowWizardReopen: false });
            return;
          }
          const token = getAccessToken();
          if (token) {
            void fetchDirectionExploration(token)
              .then((exp) => setExploration(exp.draft))
              .catch(() => undefined);
          }
        }}
      />
    );
  }

  const sources = data.sources;

  if (phase === 'ikigai' && ikigaiHandoff) {
    return (
      <div className="mk-m-page mk-dir-page">
        <IkigaiDirectionIncorporate
          handoff={ikigaiHandoff}
          direction={data}
          exploration={exploration}
          onCancel={() => {
            setIkigaiHandoff(null);
            setPhase(data.statement ? 'overview' : 'choose');
          }}
          onSaved={(savedNotice) => {
            setIkigaiHandoff(null);
            setNotice(savedNotice);
            setPhase('overview');
            load({ allowWizardReopen: false });
          }}
        />
      </div>
    );
  }

  if (phase === 'overview' && data.statement) {
    return (
      <div className="mk-m-page mk-dir-page">
        <DirectionSaved
          data={data}
          overview={overview}
          notice={notice}
          overviewError={overviewError}
          onRetryOverview={loadOverview}
          exploration={exploration}
          onResumeExploration={resumeExploration}
          onDesignFromExploration={goToDesignFromExploration}
          onChange={startChange}
        />
      </div>
    );
  }

  return (
    <div className={cn('mk-m-page mk-dir-page', styles.page, phase === 'choose' ? 'mk-dir-page--choose' : 'mk-dir-page--develop')}>
      {phase === 'choose' ? (
        <>
          {data.statement ? (
            <Button variant="ghost" className={styles.back} onClick={() => setPhase('overview')}>
              <ChevronLeft size={18} aria-hidden="true" />
              Volver a tu dirección
            </Button>
          ) : null}
          {notice ? <MemberNote tone="info">{notice}</MemberNote> : null}
          <header className={styles.hero} style={{ alignItems: 'flex-start', textAlign: 'left' }}>
            <p className={styles.eyebrow} style={{ color: 'var(--mk-gold, #ddb878)', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: '11px', fontWeight: 700 }}>
              Mi dirección
            </p>
            <h1 ref={chooseHeadingRef} className={styles.heroTitle} tabIndex={-1}>
              ¿Hacia dónde quieres construir tu vida?
            </h1>
            <p className={styles.heroSubtitle}>
              No necesitas tener todas las respuestas. Empieza desde donde estás hoy.
            </p>
          </header>

          <section className={styles.v5CompassCard} aria-label="Construye desde lo que importa">
            <DirectionCompass angleDeg={pickedMode === 'EXPLORE' ? 28 : pickedMode === 'UNKNOWN' ? -32 : 0} />
            <h2 className={styles.v5CompassTitle}>Construye desde lo que importa.</h2>
          </section>

          <section aria-label="Puntos de partida" className={styles.v5ModesSection}>
            <h2 className={styles.v4ToolsTitle}>¿Desde dónde quieres empezar?</h2>
            <ul className={styles.v5ModeList}>
              {MODES.map((row) => {
                const selected = pickedMode === row.id;
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      className={selected ? styles.v5ModeBtnOn : styles.v5ModeBtn}
                      aria-pressed={selected}
                      onClick={() => setPickedMode(row.id)}
                    >
                      <span className={styles.iconBadge}>
                        <MkIcon concept={row.icon} size={20} />
                      </span>
                      <span className={styles.modeText}>
                        <span className={styles.modeTitle}>{row.title}</span>
                        <span className={styles.modeHint}>{row.hint}</span>
                      </span>
                      <span className={selected ? styles.v5CheckOn : styles.v5CheckOff} aria-hidden="true">
                        {selected ? <Check size={14} strokeWidth={2.5} /> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {pickedMode ? (
              <div className={styles.v5ContinueWrap}>
                <Button
                  variant="primary"
                  size="lg"
                  block
                  onClick={() => openDevelopWithMode(pickedMode)}
                >
                  {pickedMode === 'CLEAR'
                    ? 'Expresar mi dirección →'
                    : pickedMode === 'EXPLORE'
                      ? 'Continuar reflexión →'
                      : 'Comenzar exploración →'}
                </Button>
              </div>
            ) : null}
          </section>

          <nav className={styles.secondarySection} aria-label="Herramientas para conocerte">
            <h2 className={styles.v4ToolsTitle}>Herramientas para conocerte</h2>
            <Link href="/ikigai" className={styles.toolRow}>
              <span className={styles.toolIcon}>
                <MkIcon concept="tool.proposito" size={20} />
              </span>
              <span className={styles.modeText}>
                <span className={styles.modeTitle}>Explorar mi IKIGAI</span>
                <span className={styles.modeHint}>Encuentra conexiones entre lo que te importa.</span>
              </span>
              <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
            </Link>
            <Link href="/perfil" className={styles.toolRow}>
              <span className={styles.toolIcon}>
                <MkIcon concept="tool.recorrido" size={20} />
              </span>
              <span className={styles.modeText}>
                <span className={styles.modeTitle}>Consultar Perfil Maestro</span>
                <span className={styles.modeHint}>Vuelve a lo que has descubierto sobre ti.</span>
              </span>
              <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
            </Link>
            <Link href="/disenar" className={styles.toolRow}>
              <span className={styles.toolIcon}>
                <MkIcon concept="tool.idea" size={20} />
              </span>
              <span className={styles.modeText}>
                <span className={styles.modeTitle}>Diseñar un cambio</span>
                <span className={styles.modeHint}>Lleva una decisión a un plan concreto.</span>
              </span>
              <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
            </Link>
            <Link href="/proposito/hoja" className={styles.toolRow}>
              <span className={styles.toolIcon}>
                <MkIcon concept="tool.proposito" size={20} />
              </span>
              <span className={styles.modeText}>
                <span className={styles.modeTitle}>Mi hoja de propósito</span>
                <span className={styles.modeHint}>Profundiza en los nueve componentes.</span>
              </span>
              <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
            </Link>
            {hasDirectionSources(data.sources) || overview?.evidence.some((row) => row.answered > 0) ? (
              <Link href="/proposito/respuestas" className={styles.toolRow}>
                <span className={styles.toolIcon}>
                  <MkIcon concept="tool.recorrido" size={20} />
                </span>
                <span className={styles.modeText}>
                  <span className={styles.modeTitle}>Consultar mis respuestas</span>
                  <span className={styles.modeHint}>Visión, valores e IKIGAI que ya guardaste.</span>
                </span>
                <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
              </Link>
            ) : null}
          </nav>
        </>
      ) : (
        <div
          ref={developRegionRef}
          tabIndex={-1}
          className={cn('mk-dir-page__develop', styles.developWrap)}
          aria-label="Desarrollar tu dirección"
        >
          <Button variant="ghost" className={styles.back} onClick={requestBackToChoose}>
            <ChevronLeft size={18} aria-hidden="true" />
            Cambiar forma de empezar
          </Button>

          {mode === 'UNKNOWN' ? (
            <DirectionUnknownWelcome variant="compact" onPrimary={beginUnknownExploration} />
          ) : null}

          {mode === 'CLEAR' ? (
            <section className={styles.developHeader} aria-labelledby="dir-clear-title">
              <h2 id="dir-clear-title" className={styles.developTitle}>
                Pon en palabras tu dirección
              </h2>
              <p className={styles.developLead}>
                Una o dos frases bastan. Podrás revisarla cuando quieras.
              </p>
              <TextAreaField
                id="direction-statement"
                label={CLEAR_FIELD.label}
                rows={5}
                value={statement}
                onChange={(e) => {
                  setStatement(e.target.value);
                }}
                placeholder={CLEAR_FIELD.placeholder}
                aria-describedby={error ? 'direction-save-error' : undefined}
              />
              <div className={styles.charMetaRow}>
                <span>Tu versión anterior se conserva en el historial al guardar.</span>
                <span className={styles.charPill}>{statement.trim().length} caracteres</span>
              </div>
              <DirectionSynthesisContext
                onInsertReference={(text) => {
                  setStatement((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
                }}
              />
            </section>
          ) : null}

          {mode === 'EXPLORE' ? (
            <section className={styles.developHeader} aria-labelledby="dir-explore-title">
              <h2 id="dir-explore-title" className={styles.developTitle}>
                Dale forma a tu dirección
              </h2>
              <p className={styles.developLead}>
                No hace falta tenerlo claro. Escribe la idea que te interesa y se guarda como provisional.
              </p>
              <TextAreaField
                id="direction-statement"
                label={EXPLORE_FIELD.label}
                hint={EXPLORE_FIELD.help}
                rows={5}
                value={statement}
                onChange={(e) => {
                  setStatement(e.target.value);
                }}
                placeholder={EXPLORE_FIELD.placeholder}
                aria-describedby={error ? 'direction-save-error' : undefined}
              />
              {hasDirectionSources(sources) ? (
                <DirectionSourcesBlock sources={sources} used={usedSources} onUse={useSource} />
              ) : null}
              <DirectionSynthesisContext
                onInsertReference={(text) => {
                  setStatement((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
                }}
              />
              <div className={styles.charMetaRow}>
                <span>Puedes revisar o editar tu respuesta más adelante.</span>
                <span className={styles.charPill}>{statement.trim().length} caracteres</span>
              </div>
            </section>
          ) : null}

          {error ? (
            <p id="direction-save-error" className="mk-m-error" role="alert">
              {error}
            </p>
          ) : null}

          {mode === 'CLEAR' || mode === 'EXPLORE' ? (
            <div className="mk-dir-page__save-row">
              <Button
                variant="primary"
                size="lg"
                className={styles.cta}
                loading={saving}
                loadingLabel="Guardando…"
                disabled={!canSave || unchanged}
                onClick={() => void onSave()}
              >
                {mode === 'CLEAR' ? 'Guardar mi propósito' : 'Guardar esta idea'}
              </Button>
              {unchanged ? <p className="mk-m-field-help">Ya está guardada así. Edita el texto para crear una versión nueva.</p> : null}
              {!statementTrimmed ? (
                <p className="mk-m-field-help">
                  {mode === 'CLEAR' ? 'Escribe tu propósito para poder guardarlo.' : 'Escribe tu idea para poder guardarla.'}
                </p>
              ) : null}
              {!savedHasText && !statementTrimmed ? (
                <DirectionChoice href="/disenar" title="Ir a Diseñar sin definir mi propósito" />
              ) : null}
            </div>
          ) : null}

          {data.revision != null && data.statement ? (
            <p className="mk-m-muted mk-dir-page__footnote">
              Al guardar se crea una versión nueva. Tus planes conservan la dirección con la que empezaron.
            </p>
          ) : null}
        </div>
      )}

      <BottomSheet
        open={modeChangeOpen}
        onOpenChange={(next) => {
          if (next) return;
          setModeChangeOpen(false);
          setPendingMode(null);
          setBackToChoosePending(false);
        }}
        title="Tienes texto sin guardar"
        description="Si sigues sin guardarlo, se pierde."
        actions={(
          <>
            <Button
              variant="primary"
              block
              loading={saving}
              loadingLabel="Guardando…"
              onClick={() => {
                void onSave().then(() => {
                  if (backToChoosePending) {
                    goToChooseView();
                  } else if (pendingMode) {
                    applyModeChange(pendingMode);
                  }
                });
              }}
            >
              Guardar y continuar
            </Button>
            <Button
              block
              onClick={() => {
                setStatement(savedSnap?.statement ?? '');
                setDesiredChange(savedSnap?.desiredChange ?? '');
                if (backToChoosePending) {
                  goToChooseView();
                } else if (pendingMode) {
                  applyModeChange(pendingMode);
                }
              }}
            >
              Descartar
            </Button>
            <Button
              variant="ghost"
              block
              onClick={() => {
                setModeChangeOpen(false);
                setPendingMode(null);
                setBackToChoosePending(false);
              }}
            >
              Seguir editando
            </Button>
          </>
        )}
      />
    </div>
  );
}
