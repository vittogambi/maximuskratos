'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  clearDirectionExploreHandoff,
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
import { DIRECTION_STATUS, savedDateShortLabel } from '@/lib/direction-ui';
import { territoryLabel } from '@/lib/design-flow';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Field';
import { MkIcon, type MkIconConcept } from '@/components/ui/MkIcon';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DirectionCompass } from '@/components/member/visuals/MasteryArt';
import { MkMotionProvider } from '@/components/motion/MkMotion';
import styles from './Direction.module.css';
import { DirectionExplorationWizard } from './DirectionExplorationWizard';
import { DirectionSynthesisContext } from './DirectionSynthesisContext';

const MODES: { id: DirectionMode; title: string; hint: string; icon: MkIconConcept }[] = [
  {
    id: 'CLEAR',
    title: 'Tengo clara mi dirección',
    hint: 'Quiero poner en palabras hacia dónde quiero ir.',
    icon: 'tool.direccion',
  },
  {
    id: 'EXPLORE',
    title: 'Tengo una idea',
    hint: 'Quiero darle forma a algo que me importa.',
    icon: 'tool.idea',
  },
  {
    id: 'UNKNOWN',
    title: 'Todavía no lo sé',
    hint: 'Quiero descubrir qué es importante para mí.',
    icon: 'tool.exploracion',
  },
];

type Snapshot = {
  mode: DirectionMode;
  statement: string;
  desiredChange: string;
  sources: DirectionSourceId[];
};

type PagePhase = 'overview' | 'choose' | 'develop' | 'explore' | 'ikigai';

const CLEAR_FIELD = {
  label: '¿Qué quieres construir, cuidar o aportar?',
  placeholder: 'Por ejemplo: compartir lo que sé para que otros sean más autónomos',
} as const;

const EXPLORE_FIELD = {
  label: '¿Qué dirección te gustaría explorar?',
  placeholder: 'Por ejemplo: explorar cómo enseñar sin quemarme',
} as const;

const STAGE_LABEL: Record<string, string> = {
  PREPARING: 'En diseño',
  ACTIVE: 'En curso',
  MAINTENANCE: 'En mantenimiento',
  PAUSED: 'En pausa',
  CLOSED: 'Cerrado',
};

function normalizeText(value: string): string {
  return value.trim();
}

function explorationPending(draft: DirectionExplorationDraft | null): draft is DirectionExplorationDraft {
  return Boolean(draft && draft.step !== 'intro');
}

function planStageLabel(stage: string | null): string | null {
  if (!stage) return null;
  return STAGE_LABEL[stage] ?? null;
}

function planHref(plan: DirectionOverview['linkedPlans'][number]): string {
  return plan.stage === 'PREPARING' ? `/disenar/${plan.id}` : `/planes/${plan.id}`;
}

function handoffFromSavedDirection(data: MemberDirection): DirectionExploreHandoff | null {
  const statement = data.statement?.trim();
  if (!statement) return null;
  return {
    statement,
    desiredChange: data.desiredChange ?? null,
    sourceKind: 'DIRECTION',
    sourceLabel: 'Tu dirección personal',
    sourceHref: '/proposito',
    sourceExcerpt: statement,
    origin: data.purposeRevisionId
      ? { kind: 'DIRECTION', sourceId: data.purposeRevisionId, versionId: data.purposeRevisionId }
      : null,
  };
}

function combineDraft(current: string, addition: string): string {
  const left = current.trim();
  const right = addition.trim();
  if (!left) return right;
  if (!right) return left;
  if (left.includes(right)) return left;
  return `${left}\n\n${right}`;
}

export function DirectionScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromIkigai = searchParams.get('desde') === 'ikigai';
  const loadGen = useRef(0);
  const overviewGen = useRef(0);
  const blockWizardReopen = useRef(false);
  const commandKeyRef = useRef<string | null>(null);
  const commandPayloadRef = useRef<string>('');

  const [data, setData] = useState<MemberDirection | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<DirectionMode>('UNKNOWN');
  const [statement, setStatement] = useState('');
  const [desiredChange, setDesiredChange] = useState('');
  const [usedSources, setUsedSources] = useState<DirectionSourceId[]>([]);
  const [savedSnap, setSavedSnap] = useState<Snapshot | null>(null);
  const [phase, setPhase] = useState<PagePhase>('choose');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [overview, setOverview] = useState<DirectionOverview | null>(null);
  const [overviewReady, setOverviewReady] = useState(false);
  const [overviewError, setOverviewError] = useState(false);
  const [exploration, setExploration] = useState<DirectionExplorationDraft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [handoffError, setHandoffError] = useState<string | null>(null);
  const [ikigaiHandoff, setIkigaiHandoff] = useState<DirectionExploreHandoff | null>(null);
  const [skipWizardIntro, setSkipWizardIntro] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<null | (() => void)>(null);
  const [sourceDecision, setSourceDecision] = useState<null | { text: string; id?: DirectionSourceId }>(null);
  const [chooseFromEditor, setChooseFromEditor] = useState(false);

  const persistedStatement = data?.statement?.trim() ?? '';
  const hasSavedDirection = Boolean(persistedStatement);

  const loadOverview = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    const gen = ++overviewGen.current;
    setOverviewError(false);
    fetchDirectionOverview(token)
      .then((view) => {
        if (gen !== overviewGen.current) return;
        setOverview(view);
        setOverviewReady(true);
      })
      .catch(() => {
        if (gen !== overviewGen.current) return;
        setOverviewError(true);
        setOverviewReady(true);
      });
  }, []);

  const load = useCallback(
    (opts?: { allowWizardReopen?: boolean; keepDraft?: boolean; preservePhase?: boolean }) => {
      const token = getAccessToken();
      if (!token) {
        setLoadError('Inicia sesión para ver tu dirección.');
        return;
      }
      const gen = ++loadGen.current;
      loadOverview();
      const allowReopen = opts?.allowWizardReopen !== false && !blockWizardReopen.current;
      fetchDirection(token)
        .then((view) => {
          if (gen !== loadGen.current) return;
          setData(view);
          setLoadError(null);
          const m = view.mode ?? 'UNKNOWN';
          const st = view.statement ?? '';
          const dc = view.desiredChange ?? '';
          if (!opts?.keepDraft) {
            setMode(m);
            setStatement(st);
            setDesiredChange(dc);
            setUsedSources([]);
            setSavedSnap({ mode: m, statement: st, desiredChange: dc, sources: [] });
          }
          const incoming = readDirectionExploreHandoff('DIRECTION');
          if (incoming?.sourceKind === 'IKIGAI' && (incoming.sourceExcerpt?.trim() || incoming.statement.trim())) {
            setIkigaiHandoff(incoming);
            setPhase('ikigai');
          } else if (fromIkigai) {
            setNotice('Abre el resultado de IKIGAI y elige una conclusión para incorporarla.');
            router.replace('/proposito', { scroll: false });
            setPhase(st.trim() ? 'overview' : 'choose');
          } else if (!opts?.keepDraft && !opts?.preservePhase) {
            setPhase(st.trim() ? 'overview' : 'choose');
          }
          fetchDirectionExploration(token)
            .then((exp) => {
              if (gen !== loadGen.current) return;
              setExploration(exp.draft);
              if (allowReopen && !st.trim() && m === 'UNKNOWN' && exp.draft.step !== 'intro') {
                setSkipWizardIntro(true);
                setPhase('explore');
              }
            })
            .catch(() => {
              if (gen !== loadGen.current) return;
              setExploration(null);
            });
        })
        .catch(() => {
          if (gen !== loadGen.current) return;
          setLoadError('No pudimos cargar tu dirección. Inténtalo nuevamente.');
        });
    },
    [fromIkigai, loadOverview, router],
  );

  useEffect(() => {
    load();
  }, [load]);

  const dirty = useMemo(() => {
    if (!savedSnap) return Boolean(statement.trim() || desiredChange.trim() || usedSources.length);
    return (
      mode !== savedSnap.mode
      || statement !== savedSnap.statement
      || desiredChange !== savedSnap.desiredChange
      || usedSources.join() !== savedSnap.sources.join()
    );
  }, [mode, statement, desiredChange, usedSources, savedSnap]);

  const editorOpen = phase === 'develop';
  useLeaveGuard(editorOpen && dirty && !saving);

  useEffect(() => {
    const payload = `${mode}|${normalizeText(statement)}|${normalizeText(desiredChange)}|${usedSources.join()}`;
    if (commandPayloadRef.current && commandPayloadRef.current !== payload) {
      commandKeyRef.current = null;
    }
    commandPayloadRef.current = payload;
  }, [statement, desiredChange, mode, usedSources]);

  const statementTrimmed = statement.trim();
  const canSave = statementTrimmed.length > 0;
  const unchanged =
    Boolean(savedSnap)
    && mode === savedSnap?.mode
    && statementTrimmed === normalizeText(savedSnap?.statement ?? '')
    && normalizeText(desiredChange) === normalizeText(savedSnap?.desiredChange ?? '')
    && usedSources.join() === (savedSnap?.sources.join() ?? '');

  function requestLeave(proceed: () => void) {
    if (!dirty || !editorOpen) {
      proceed();
      return;
    }
    setPendingLeave(() => proceed);
    setLeaveOpen(true);
  }

  function restoreDraft() {
    setMode(savedSnap?.mode ?? data?.mode ?? 'UNKNOWN');
    setStatement(savedSnap?.statement ?? data?.statement ?? '');
    setDesiredChange(savedSnap?.desiredChange ?? data?.desiredChange ?? '');
    setUsedSources(savedSnap?.sources ?? []);
    setSaveError(null);
  }

  async function onSave(): Promise<boolean> {
    const token = getAccessToken();
    if (!token || saving) return false;
    if (!statementTrimmed) {
      setSaveError(mode === 'CLEAR' ? 'Escribe tu dirección antes de guardar.' : 'Escribe la idea que quieres explorar antes de guardar.');
      return false;
    }
    if (unchanged && hasSavedDirection) return true;
    setSaving(true);
    setSaveError(null);
    try {
      commandKeyRef.current = commandKeyRef.current ?? crypto.randomUUID();
      await saveDirection(token, {
        mode,
        statement: statementTrimmed,
        desiredChange: desiredChange.trim() || null,
        commandKey: commandKeyRef.current,
        ...(mode === 'EXPLORE' && usedSources.length ? { sourceIds: usedSources } : {}),
      });
      commandKeyRef.current = null;
      setSavedSnap({
        mode,
        statement: statementTrimmed,
        desiredChange: desiredChange.trim(),
        sources: usedSources,
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              mode,
              statement: statementTrimmed,
              desiredChange: desiredChange.trim() || null,
            }
          : prev,
      );
      setNotice(mode === 'CLEAR' ? 'Guardamos tu dirección.' : 'Guardamos esta idea.');
      blockWizardReopen.current = true;
      load({ allowWizardReopen: false, preservePhase: true });
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'No pudimos guardar tu dirección. Inténtalo nuevamente.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  function openEditor(nextMode?: DirectionMode) {
    setNotice(null);
    setSaveError(null);
    setHandoffError(null);
    if (nextMode) setMode(nextMode);
    setPhase('develop');
    setChooseFromEditor(false);
  }

  function startReview() {
    restoreDraft();
    setMode(data?.mode ?? 'CLEAR');
    setStatement(data?.statement ?? '');
    setDesiredChange(data?.desiredChange ?? '');
    openEditor(data?.mode === 'EXPLORE' || data?.mode === 'UNKNOWN' ? data.mode : 'CLEAR');
  }

  function goDesignFromDirection() {
    if (!data) return;
    const payload = handoffFromSavedDirection(data);
    if (!payload) {
      setHandoffError('No pudimos preparar el diseño desde tu dirección. Inténtalo nuevamente.');
      return;
    }
    const written = writeDirectionExploreHandoff(payload, 'DESIGN');
    if (!written) {
      setHandoffError('No pudimos preparar el diseño desde tu dirección. Inténtalo nuevamente.');
      return;
    }
    setHandoffError(null);
    router.push('/disenar');
  }

  function goDesignWithoutDirection() {
    clearDirectionExploreHandoff();
    router.push('/disenar');
  }

  function goDesignFromExploration() {
    const payload = exploration ? handoffFromExplorationDraft(exploration) : null;
    if (!payload) {
      setHandoffError('No pudimos preparar el diseño desde esta exploración. Inténtalo nuevamente.');
      return;
    }
    const written = writeDirectionExploreHandoff(payload, 'DESIGN');
    if (!written) {
      setHandoffError('No pudimos preparar el diseño desde esta exploración. Inténtalo nuevamente.');
      return;
    }
    router.push('/disenar');
  }

  function applySource(text: string, id?: DirectionSourceId, how: 'add' | 'replace' = 'replace') {
    setStatement((prev) => (how === 'add' ? combineDraft(prev, text) : text));
    if (id) {
      setUsedSources((current) => (how === 'replace' ? [id] : current.includes(id) ? current : [...current, id]));
    } else if (how === 'replace') {
      setUsedSources([]);
    }
    setSourceDecision(null);
  }

  function requestSource(text: string, id?: DirectionSourceId) {
    if (statement.trim()) {
      setSourceDecision({ text, id });
      return;
    }
    applySource(text, id, 'replace');
  }

  function chooseMode(next: DirectionMode) {
    const apply = () => {
      setChooseFromEditor(false);
      if (next === 'UNKNOWN') {
        setMode('UNKNOWN');
        setSkipWizardIntro(true);
        setPhase('explore');
        return;
      }
      setMode(next);
      setPhase('develop');
    };
    if (phase === 'develop' && dirty) {
      setPendingLeave(() => apply);
      setLeaveOpen(true);
      return;
    }
    apply();
  }

  if (loadError && !data) {
    return <MemberError title="Tu dirección" message={loadError} onRetry={() => load()} />;
  }

  if (!data) {
    return <MemberLoading label="Cargando tu dirección…" lines={2} />;
  }

  if (phase === 'explore') {
    return (
      <DirectionExplorationWizard
        skipIntro={skipWizardIntro}
        onExit={() => {
          blockWizardReopen.current = true;
          setSkipWizardIntro(false);
          setPhase(data.statement ? 'overview' : 'choose');
          load({ allowWizardReopen: false, keepDraft: true });
        }}
        onSavedDirection={(kind) => {
          if (kind === 'published') {
            blockWizardReopen.current = true;
            setSkipWizardIntro(false);
            setNotice('Guardamos tu dirección a partir de la exploración.');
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

  const currentHistory = overview?.history.find((row) => row.current) ?? null;
  const older = (overview?.history ?? []).filter((row) => !row.current);
  const plans = overviewReady && !overviewError ? (overview?.linkedPlans ?? []) : [];
  const savedAt = currentHistory?.savedAt ?? data.updatedAt;
  const modeStatus = data.mode ? DIRECTION_STATUS[data.mode] : null;
  const sources = data.sources;

  const exploreTools = (
    <section className={styles.v3Section} aria-labelledby="dir-explore-tools">
      <h2 id="dir-explore-tools" className={styles.v3SectionTitle}>
        Seguir explorando
      </h2>
      <ul className={styles.v3List}>
        <li>
          <Link href="/ikigai/empezar" className={styles.v3Row}>
            <span className={styles.v3RowIcon} aria-hidden="true">
              <MkIcon concept="tool.ikigai" size={20} />
            </span>
            <span className={styles.v3RowCopy}>
              <span className={styles.v3RowTitle}>Mi IKIGAI</span>
              <span className={styles.v3RowHint}>Explora conexiones entre lo que te importa.</span>
            </span>
            <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
          </Link>
        </li>
        <li>
          <Link href="/explorar/profundizar" className={styles.v3Row}>
            <span className={styles.v3RowIcon} aria-hidden="true">
              <MkIcon concept="tool.exploracion" size={20} />
            </span>
            <span className={styles.v3RowCopy}>
              <span className={styles.v3RowTitle}>Exploración personal</span>
              <span className={styles.v3RowHint}>Origen, identidad, valores y visión.</span>
            </span>
            <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
          </Link>
        </li>
      </ul>
      {explorationPending(exploration) ? (
        <button
          type="button"
          className={styles.v3Skip}
          onClick={() => {
            setSkipWizardIntro(true);
            setPhase('explore');
          }}
        >
          Retomar mi exploración
        </button>
      ) : null}
    </section>
  );

  const historyBlock = (
    <section className={styles.v3Section} aria-labelledby="dir-archive">
      <h2 id="dir-archive" className={styles.v3SectionTitle}>
        Tu archivo
      </h2>
      {overviewError ? (
        <div className={styles.v3Section}>
          <p className={styles.v3Help}>No pudimos cargar planes e historial. Tu dirección sigue guardada.</p>
          <Button variant="secondary" onClick={loadOverview}>
            Reintentar
          </Button>
        </div>
      ) : null}
      <ul className={styles.v3List}>
        {overviewReady && older.length > 0 ? (
          <li>
            <button
              type="button"
              className={styles.v3Row}
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((open) => !open)}
            >
              <span className={styles.v3RowIcon} aria-hidden="true">
                <MkIcon concept="tool.revision" size={20} />
              </span>
              <span className={styles.v3RowCopy}>
                <span className={styles.v3RowTitle}>Versiones anteriores</span>
                <span className={styles.v3RowHint}>
                  {older.length === 1 ? '1 versión guardada' : `${older.length} versiones guardadas`}
                </span>
              </span>
              <ChevronRight size={18} className={styles.v3HistoryChevron} aria-hidden="true" />
            </button>
            {historyOpen ? (
              <div className={styles.v3HistoryPanel}>
                {older.map((row) => (
                  <article key={row.purposeRevisionId} className={styles.v3HistoryItem}>
                    <p className={styles.v3HistoryQuote}>{row.statement}</p>
                    <p className={styles.v3Date}>
                      {savedDateShortLabel(row.savedAt)}
                      {row.mode ? ` · ${DIRECTION_STATUS[row.mode].label}` : ''}
                    </p>
                  </article>
                ))}
              </div>
            ) : null}
          </li>
        ) : null}
        <li>
          <Link href="/memoria" className={styles.v3Row}>
            <span className={styles.v3RowIcon} aria-hidden="true">
              <MkIcon concept="tool.recorrido" size={20} />
            </span>
            <span className={styles.v3RowCopy}>
              <span className={styles.v3RowTitle}>Mi recorrido</span>
              <span className={styles.v3RowHint}>Historia y evolución de tu ciclo.</span>
            </span>
            <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
          </Link>
        </li>
        <li>
          <Link href="/proposito/respuestas" className={styles.v3Row}>
            <span className={styles.v3RowIcon} aria-hidden="true">
              <MkIcon concept="tool.proposito" size={20} />
            </span>
            <span className={styles.v3RowCopy}>
              <span className={styles.v3RowTitle}>Respuestas de dirección</span>
              <span className={styles.v3RowHint}>
                {data.sourcesUsed.length
                  ? 'Lo que usaste para escribir esta dirección.'
                  : 'Visión, valores e IKIGAI que ya declaraste.'}
              </span>
            </span>
            <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
          </Link>
        </li>
      </ul>
    </section>
  );

  return (
    <MkMotionProvider>
      <div className={`mk-m-page mk-dir-page ${styles.v3Page}`}>
        {phase === 'overview' && hasSavedDirection ? (
          <div className={styles.v3Overview}>
            <div className={styles.v3Main}>
              <article className={styles.v3Hero}>
                <p className={styles.v3Kicker}>Mi dirección</p>
                <div className={styles.v3Compass}>
                  <DirectionCompass size={96} />
                </div>
                {modeStatus ? <p className={styles.v3Status}>{modeStatus.label}</p> : null}
                <h1 className={styles.v3Statement}>{data.statement}</h1>
                {savedAt && savedDateShortLabel(savedAt) ? (
                  <p className={styles.v3Date}>{`Guardada el ${savedDateShortLabel(savedAt)}`}</p>
                ) : null}
                {notice ? (
                  <p className={styles.v3Notice} role="status">
                    {notice}
                  </p>
                ) : null}
                {handoffError ? (
                  <p className={styles.v3Help} role="alert">
                    {handoffError}
                  </p>
                ) : null}
                <div className={styles.v3Actions}>
                  {data.mode === 'EXPLORE' || data.mode === 'UNKNOWN' ? (
                    <>
                      <Button variant="primary" size="lg" block onClick={startReview}>
                        {data.mode === 'UNKNOWN' ? 'Revisar mi dirección' : 'Seguir dando forma a mi idea'}
                      </Button>
                      <Button variant="secondary" size="lg" block onClick={goDesignFromDirection}>
                        Diseñar un cambio
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="primary" size="lg" block onClick={goDesignFromDirection}>
                        Diseñar un cambio
                      </Button>
                      <Button variant="secondary" size="lg" block onClick={startReview}>
                        Revisar mi dirección
                      </Button>
                    </>
                  )}
                </div>
              </article>
              {plans.length ? (
                <section className={styles.v3Section} aria-labelledby="dir-linked-plans">
                  <h2 id="dir-linked-plans" className={styles.v3SectionTitle}>
                    Planes vinculados
                  </h2>
                  <ul className={styles.v3List}>
                    {plans.map((plan) => {
                      const stage = planStageLabel(plan.stage);
                      const link = plan.current ? 'Vinculado a tu dirección actual' : 'Vinculado a una dirección anterior';
                      const hint = [plan.territory ? territoryLabel(plan.territory) : null, link, stage]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <li key={plan.id}>
                          <Link href={planHref(plan)} className={styles.v3Row}>
                            <span className={styles.v3RowIcon} aria-hidden="true">
                              <MkIcon concept="tool.planes" size={20} />
                            </span>
                            <span className={styles.v3RowCopy}>
                              <span className={styles.v3RowTitle}>{plan.title}</span>
                              <span className={styles.v3RowHint}>{hint}</span>
                            </span>
                            <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}
            </div>
            <aside className={styles.v3Side}>
              {exploreTools}
              {historyBlock}
            </aside>
          </div>
        ) : null}

        {phase === 'choose' ? (
          <div className={styles.v3Choose}>
            {hasSavedDirection || chooseFromEditor ? (
              <Button
                variant="ghost"
                className={styles.back}
                onClick={() => {
                  if (chooseFromEditor) {
                    setChooseFromEditor(false);
                    setPhase('develop');
                    return;
                  }
                  setPhase('overview');
                }}
              >
                <ChevronLeft size={18} aria-hidden="true" />
                {chooseFromEditor ? 'Volver al editor' : 'Volver a tu dirección'}
              </Button>
            ) : null}
            <header className={styles.v3Hero}>
              <p className={styles.v3Kicker}>Mi dirección</p>
              <div className={styles.v3Compass}>
                <DirectionCompass size={96} />
              </div>
              <h1 className={styles.v3ChooseTitle}>¿Dónde estás hoy?</h1>
              <p className={styles.v3Lead}>No necesitas tener todas las respuestas.</p>
            </header>
            {notice ? (
              <p className={styles.v3Notice} role="status">
                {notice}
              </p>
            ) : null}
            <ul className={styles.v3List}>
              {MODES.map((row) => (
                <li key={row.id}>
                  <button type="button" className={styles.v3Row} onClick={() => chooseMode(row.id)}>
                    <span className={styles.v3RowIcon} aria-hidden="true">
                      <MkIcon concept={row.icon} size={20} />
                    </span>
                    <span className={styles.v3RowCopy}>
                      <span className={styles.v3RowTitle}>{row.title}</span>
                      <span className={styles.v3RowHint}>{row.hint}</span>
                    </span>
                    <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {exploreTools}
            <button type="button" className={styles.v3Skip} onClick={goDesignWithoutDirection}>
              Diseñar un cambio sin definir mi dirección
            </button>
          </div>
        ) : null}

        {phase === 'develop' ? (
          <div className={styles.v3Editor}>
            <Button
              variant="ghost"
              className={styles.back}
              onClick={() =>
                requestLeave(() => {
                  restoreDraft();
                  setPhase(hasSavedDirection ? 'overview' : 'choose');
                })
              }
            >
              <ChevronLeft size={18} aria-hidden="true" />
              Mi dirección
            </Button>
            <h1 className={styles.v3Title}>{hasSavedDirection ? 'Revisa tu dirección' : 'Escribe tu dirección'}</h1>
            <div className={styles.v3EditorTop}>
              <p className={styles.v3Status}>
                {hasSavedDirection && data.mode === mode
                  ? DIRECTION_STATUS[mode].label
                  : MODES.find((row) => row.id === mode)?.title}
              </p>
              <button
                type="button"
                className={styles.v3Review}
                onClick={() =>
                  requestLeave(() => {
                    setChooseFromEditor(true);
                    setPhase('choose');
                  })
                }
              >
                Cambiar enfoque
              </button>
            </div>
            {mode === 'UNKNOWN' ? (
              <div className={styles.v3Section}>
                <p className={styles.v3Lead}>Puedes explorar lo que te importa y volver a escribir cuando quieras.</p>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    setSkipWizardIntro(true);
                    setPhase('explore');
                  }}
                >
                  Empezar a explorar
                </Button>
              </div>
            ) : (
              <>
                <p className={styles.v3Prompt}>{mode === 'CLEAR' ? CLEAR_FIELD.label : EXPLORE_FIELD.label}</p>
                <TextAreaField
                  id="direction-statement"
                  hideLabel
                  label={mode === 'CLEAR' ? CLEAR_FIELD.label : EXPLORE_FIELD.label}
                  className={styles.v3Field}
                  rows={6}
                  grow
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                  placeholder={mode === 'CLEAR' ? CLEAR_FIELD.placeholder : EXPLORE_FIELD.placeholder}
                />
                <p className={styles.v3Help}>Una o dos frases bastan.</p>
                {mode === 'EXPLORE' && (sources.vision || sources.values.length || sources.ikigaiPurpose) ? (
                  <section className={styles.v3Section} aria-labelledby="dir-sources-title">
                    <h2 id="dir-sources-title" className={styles.v3SectionTitle}>
                      Partir de lo que ya escribiste
                    </h2>
                    {sources.vision ? (
                      <button type="button" className={`${styles.v3Row} ${styles.v3SourceRow}`} onClick={() => requestSource(sources.vision!, 'vision')}>
                        <span className={styles.v3RowCopy}>
                          <span className={styles.v3RowTitle}>Tu visión</span>
                          <span className={styles.v3RowHint}>{sources.vision}</span>
                        </span>
                        <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
                      </button>
                    ) : null}
                    {sources.values.length ? (
                      <button
                        type="button"
                        className={`${styles.v3Row} ${styles.v3SourceRow}`}
                        onClick={() => requestSource(sources.values.join('. '), 'values')}
                      >
                        <span className={styles.v3RowCopy}>
                          <span className={styles.v3RowTitle}>Valores que elegiste</span>
                          <span className={styles.v3RowHint}>{sources.values.join(', ')}</span>
                        </span>
                        <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
                      </button>
                    ) : null}
                    {sources.ikigaiPurpose ? (
                      <button
                        type="button"
                        className={`${styles.v3Row} ${styles.v3SourceRow}`}
                        onClick={() => requestSource(sources.ikigaiPurpose!, 'ikigaiPurpose')}
                      >
                        <span className={styles.v3RowCopy}>
                          <span className={styles.v3RowTitle}>Frase de tu cruce IKIGAI</span>
                          <span className={styles.v3RowHint}>{sources.ikigaiPurpose}</span>
                        </span>
                        <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
                      </button>
                    ) : null}
                    <Link href="/proposito/respuestas" className={styles.v3TextLink}>
                      Ver todas tus respuestas
                    </Link>
                  </section>
                ) : null}
                <DirectionSynthesisContext onInsertReference={(text) => requestSource(text)} />
                {hasSavedDirection ? (
                  <p className={styles.v3Help}>
                    Al guardar, se conserva la versión anterior y tus planes no cambian automáticamente.
                  </p>
                ) : null}
                {saveError ? (
                  <p className="mk-m-error" role="alert">
                    {saveError}
                  </p>
                ) : null}
                <Button
                  variant="primary"
                  size="lg"
                  block
                  loading={saving}
                  loadingLabel="Guardando…"
                  disabled={!canSave || (unchanged && hasSavedDirection)}
                  onClick={() => {
                    void onSave().then((ok) => {
                      if (ok) setPhase('overview');
                    });
                  }}
                >
                  {mode === 'CLEAR' ? 'Guardar mi dirección' : 'Guardar esta idea'}
                </Button>
                <Button
                  variant="ghost"
                  block
                  onClick={() =>
                    requestLeave(() => {
                      restoreDraft();
                      setPhase(hasSavedDirection ? 'overview' : 'choose');
                    })
                  }
                >
                  Cancelar
                </Button>
              </>
            )}
          </div>
        ) : null}
      </div>

      <BottomSheet
        open={leaveOpen}
        onOpenChange={(open) => {
          if (open) return;
          setLeaveOpen(false);
          setPendingLeave(null);
        }}
        layout="confirm"
        title="Tienes cambios sin guardar"
        description="Si sigues sin guardarlos, se pierden."
        actions={
          <>
            <Button
              variant="primary"
              block
              loading={saving}
              loadingLabel="Guardando…"
              disabled={!canSave}
              onClick={() => {
                void onSave().then((ok) => {
                  if (!ok) return;
                  const next = pendingLeave;
                  setLeaveOpen(false);
                  setPendingLeave(null);
                  next?.();
                });
              }}
            >
              Guardar y continuar
            </Button>
            <Button
              block
              onClick={() => {
                restoreDraft();
                const next = pendingLeave;
                setLeaveOpen(false);
                setPendingLeave(null);
                next?.();
              }}
            >
              Descartar
            </Button>
            <Button
              variant="ghost"
              block
              onClick={() => {
                setLeaveOpen(false);
                setPendingLeave(null);
              }}
            >
              Seguir editando
            </Button>
          </>
        }
      />

      <BottomSheet
        open={Boolean(sourceDecision)}
        onOpenChange={(open) => {
          if (!open) setSourceDecision(null);
        }}
        title="Ya hay un texto en el borrador"
        description="Elige si esta fuente se añade a lo que escribiste o lo reemplaza."
        actions={
          <>
            {sourceDecision ? <p className={styles.v3HistoryQuote}>{sourceDecision.text}</p> : null}
            <Button
              variant="primary"
              block
              onClick={() => sourceDecision && applySource(sourceDecision.text, sourceDecision.id, 'add')}
            >
              Añadir al borrador
            </Button>
            <Button
              block
              onClick={() => sourceDecision && applySource(sourceDecision.text, sourceDecision.id, 'replace')}
            >
              Reemplazar borrador
            </Button>
            <Button variant="ghost" block onClick={() => setSourceDecision(null)}>
              Cancelar
            </Button>
          </>
        }
      />
    </MkMotionProvider>
  );
}
