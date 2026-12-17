'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Logo } from '@/components/logo';
import { isDraftPayload, payloadToState, stateToPayload } from '@/lib/life/draft-map';
import { FoundationDraftSaver, type FlushResult } from '@/features/foundation/foundation-draft-saver';
import {
  foundationFetch,
  foundationUserMessage,
  saveStatusLabel,
  type FoundationSaveKind,
} from '@/features/foundation/foundation-client';
import { countRangeCopy } from '@/lib/life/schedule-contract';
import { incorporatedSides, versionContrast } from '@/lib/life/draft-versions';
import { ActivitySheet } from '@/features/foundation/legacy/ActivitySheet';
import { ConflictSheet } from '@/features/week/editor/ConflictSheet';
import { dockAction, progressIndex, progressLabel } from '@/lib/life/flow';
import { clampStep, firstIncompleteStep, recoveryCopy, stepTone } from '@/lib/life/progression';
import styles from '@/components/time/Fundacion.module.css';
import { InsightScreen } from '@/features/week/InsightScreen';
import { InventoryScreen } from '@/features/foundation/legacy/InventoryScreen';
import { emptyState, type PrototypeState, type WeekView } from '@/lib/life/model';
import { prototypeReducer } from '@/lib/life/reducer';
import { DoneScreen, ReviewScreen } from '@/features/foundation/legacy/ReviewScreen';
import { SetupScreen } from '@/features/foundation/legacy/SetupScreen';
import { confirmationBlockers, groupStatuses } from '@/lib/life/sufficiency';
import { nextPendingActivity } from '@/lib/life/copy';
import { analyzeWeek, overloadWarning, type ConflictPair } from '@/lib/life/time';
import { firstBusyDay } from '@/lib/life/blocks';
import { WeekBoard } from '@/features/foundation/legacy/WeekBoard';

export function FoundationApp({
  token: _token,
  onConfirmed,
  onContinue,
}: {
  token: string;
  onConfirmed: () => void;
  onContinue?: () => void;
}) {
  const [state, dispatch] = useReducer(prototypeReducer, emptyState());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [continueQueue, setContinueQueue] = useState(false);
  const [setupExpandedId, setSetupExpandedId] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; schedule: PrototypeState['activities'][number]['schedule'] } | null>(null);
  const [conflict, setConflict] = useState<ConflictPair | null>(null);
  const [revision, setRevision] = useState(0);
  const [planningHash, setPlanningHash] = useState<string | null>(null);
  const [saveKind, setSaveKind] = useState<FoundationSaveKind>('loading');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorActivityId, setErrorActivityId] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [conflictChoice, setConflictChoice] = useState<{
    remoteRevision: number;
    remote: PrototypeState | null;
  } | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [replaceAsk, setReplaceAsk] = useState(false);
  const stateRef = useRef(state);
  const skipSave = useRef(true);
  const confirming = useRef(false);
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;
  const saverRef = useRef(
    new FoundationDraftSaver(
      async ({ expectedRevision, payload }) =>
        foundationFetch('/life/foundation/draft', {
          method: 'PUT',
          body: JSON.stringify({ expectedRevision, payload }),
        }),
      stateToPayload,
    ),
  );

  useEffect(() => {
    if (!conflictChoice) {
      setConflictOpen(false);
      setReplaceAsk(false);
      return;
    }
    setConflictOpen(true);
  }, [conflictChoice]);

  const report = useMemo(() => analyzeWeek(state.activities), [state.activities]);
  const blockers = confirmationBlockers(state.activities, report);
  const groups = groupStatuses(state);
  const editing = state.activities.find((activity) => activity.id === editingId) ?? null;
  const selectedCount = state.activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric',
  ).length;
  const nextPending = nextPendingActivity(state.activities);
  const saver = saverRef.current;
  const hasUnsaved = saver.hasUnsaved;
  const sessionLocked = saver.sessionLocked;
  const cta = dockAction({
    step: done ? 6 : state.step,
    confirmed: done,
    blockers,
    conflictCount: report.conflicts.length,
    overloadNeedsAck: overloadWarning(report) && !state.overloadAccepted,
    selectedCount,
    nextPendingId: nextPending?.id,
    nextPendingName: nextPending?.name,
    hasDraft: revision > 0 || state.activities.length > 0,
    activities: state.activities,
    report,
  });
  const headerSave = saveStatusLabel(saveKind, hasUnsaved && saveKind === 'saved');

  stateRef.current = state;

  const applyFlush = useCallback(
    async (result: FlushResult, local: PrototypeState) => {
      setRevision(saver.revision);
      setPlanningHash(saver.planningHash);
      if (result.ok) {
        setError(null);
        setErrorActivityId(null);
        setErrorField(null);
        setSaveKind(saver.hasUnsaved ? 'pending' : 'saved');
        return result;
      }
      setSaveKind(result.kind);
      if (result.kind === 'conflict') {
        const latest = await foundationFetch('/life/foundation', { method: 'GET' });
        const remote = isDraftPayload(latest.body.payload) ? payloadToState(latest.body.payload) : null;
        const remoteRevision = Number(latest.body.revision ?? result.remoteRevision ?? saver.revision);
        setConflictChoice({ remoteRevision, remote });
        setError(result.message);
        return result;
      }
      const named =
        result.details?.field === 'times' && result.details.activityId
          ? countRangeCopy(
              local.activities.find((row) => row.id === result.details?.activityId)?.name ?? 'Esta actividad',
              String(result.details.value ?? ''),
            )
          : result.message;
      setError(named);
      setErrorActivityId(result.details?.activityId ?? null);
      setErrorField(result.details?.field ?? null);
      return result;
    },
    [saver],
  );

  const persist = useCallback(
    async (next: PrototypeState) => {
      if (saver.sessionLocked) {
        setSaveKind('session');
        setError('Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.');
        return {
          ok: false as const,
          kind: 'session' as const,
          status: 401,
          message: 'Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.',
          details: null,
          seq: saver.seq,
        };
      }
      setSaveKind('saving');
      const result = await saver.enqueueAndFlush(next);
      return applyFlush(result, next);
    },
    [applyFlush, saver],
  );

  useEffect(() => {
    void foundationFetch('/life/foundation', { method: 'GET' }).then((result) => {
      if (result.status === 401) {
        saver.sessionLocked = true;
        const message = foundationUserMessage(401, String(result.body.message ?? ''));
        setSaveKind(message.kind);
        setError(message.text);
        return;
      }
      if (result.status >= 400 || result.status === 0) {
        const message = foundationUserMessage(result.status, String(result.body.message ?? ''));
        setSaveKind(message.kind);
        setError(message.text);
        return;
      }
      if (result.body.confirmed) {
        onConfirmedRef.current();
        return;
      }
      skipSave.current = true;
      let loaded = emptyState();
      if (isDraftPayload(result.body.payload)) {
        loaded = payloadToState(result.body.payload);
        const loadedReport = analyzeWeek(loaded.activities);
        const target =
          loaded.activities.length === 0
            ? 1
            : firstIncompleteStep(loaded.activities, loadedReport, loaded.overloadAccepted);
        setRecovery(recoveryCopy(loaded.step, target));
        dispatch({ type: 'load', state: { ...loaded, step: target } });
      } else {
        dispatch({ type: 'step', step: 1 });
      }
      saver.hydrate(Number(result.body.revision ?? 0), (result.body.planningHash as string | null) ?? null, loaded);
      setRevision(saver.revision);
      setPlanningHash(saver.planningHash);
      setReady(true);
      setSaveKind('saved');
    });
  }, [saver]);

  useEffect(() => {
    if (!ready || done || editingId) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (saver.error?.kind === 'conflict') return;
    if (saver.matchesSaved(state) && !saver.hasUnsaved) return;
    void persist(state);
  }, [state, ready, persist, done, editingId, saver]);

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const main = document.querySelector('main[data-screen]');
    if (main instanceof HTMLElement) main.scrollTop = 0;
  }, [state.step, done]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!saver.hasUnsaved && saveKind !== 'error' && saveKind !== 'offline') return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveKind, saver]);

  async function go(step: number) {
    const current = stateRef.current;
    if (step > current.step) {
      const flushed = await persist(current);
      if (!flushed.ok) return;
    }
    const requested =
      step < current.step ? Math.max(0, step) : clampStep(step, current.activities, analyzeWeek(current.activities));
    let next = { ...current, step: requested };
    skipSave.current = true;
    dispatch({ type: 'step', step: requested });
    if (requested === 2) {
      setSetupExpandedId(nextPendingActivity(next.activities)?.id ?? null);
    }
    if (requested === 3) {
      const busy = firstBusyDay(next.activities, next.focusDay);
      next = { ...next, view: 'day', focusDay: busy };
      dispatch({ type: 'view', view: 'day', day: busy });
    }
    await persist(next);
  }

  async function runDock() {
    if (saver.sessionLocked && cta.kind === 'confirm') return;
    if (cta.kind === 'configure' && cta.editId) {
      if (stateRef.current.step === 2) {
        setSetupExpandedId(cta.editId);
        setContinueQueue(false);
        return;
      }
      setContinueQueue(false);
      setEditingId(cta.editId);
      return;
    }
    if (cta.kind === 'confirm') {
      if (confirming.current) return;
      if (saver.sessionLocked) {
        setSaveKind('session');
        setError('Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.');
        return;
      }
      if (editingId) {
        setError('Cierra el editor antes de confirmar.');
        return;
      }
      const flushed = await persist(stateRef.current);
      if (!flushed.ok || saver.sessionLocked || !saver.canConfirm(stateRef.current)) {
        if (flushed.ok && !saver.canConfirm(stateRef.current)) {
          setSaveKind('error');
          setError('Hay cambios sin guardar. No se confirma una versión anterior.');
        }
        return;
      }
      confirming.current = true;
      setSaveKind('saving');
      const shownRevision = saver.revision;
      const result = await foundationFetch('/life/foundation/confirm', {
        method: 'POST',
        body: JSON.stringify({ commandKey: `confirm-${shownRevision}`, expectedRevision: shownRevision }),
      });
      confirming.current = false;
      if (result.status === 409) {
        setSaveKind('conflict');
        setError('El borrador cambió en otra sesión. La confirmación se canceló.');
        return;
      }
      if (result.status === 401) {
        saver.sessionLocked = true;
        const message = foundationUserMessage(401, String(result.body.message ?? ''));
        setSaveKind(message.kind);
        setError(message.text);
        return;
      }
      if (result.status >= 400 || result.status === 0) {
        const message = foundationUserMessage(result.status, String(result.body.message ?? ''));
        setSaveKind(message.kind);
        setError(message.text);
        return;
      }
      setDone(true);
      setSaveKind('saved');
      return;
    }
    if (cta.kind === 'resolve') {
      await go(3);
      setConflict(report.conflicts[0] ?? null);
      return;
    }
    if (cta.kind === 'blocked' && cta.editId) {
      setEditingId(cta.editId);
      if (cta.nextStep != null && state.step !== cta.nextStep) await go(cta.nextStep);
      return;
    }
    if (cta.nextStep != null) await go(cta.nextStep);
  }

  function loadSavedVersion() {
    if (!conflictChoice?.remote) return;
    saver.adoptRevision(conflictChoice.remoteRevision);
    skipSave.current = true;
    dispatch({ type: 'load', state: conflictChoice.remote });
    saver.hydrate(conflictChoice.remoteRevision, saver.planningHash, conflictChoice.remote);
    setConflictChoice(null);
    setError(null);
    setSaveKind('saved');
  }

  function replaceWithMine() {
    if (!conflictChoice) return;
    saver.adoptRevision(conflictChoice.remoteRevision);
    setConflictChoice(null);
    setReplaceAsk(false);
    setError(null);
    void persist(stateRef.current);
  }

  const versionNames = conflictChoice?.remote
    ? versionContrast(incorporatedSides(state.activities), incorporatedSides(conflictChoice.remote.activities))
    : null;
  const step = done ? 6 : state.step;
  const currentIndex = progressIndex(step);

  function openNextAfter(id: string) {
    if (!continueQueue) {
      setEditingId(null);
      return;
    }
    const updated = stateRef.current.activities.map((activity) =>
      activity.id === id ? { ...activity, configured: true } : activity,
    );
    const upcoming = nextPendingActivity(updated, id);
    setEditingId(upcoming?.id ?? null);
    if (!upcoming) setContinueQueue(false);
  }

  return (
    <div
      className={styles.shell}
      data-mk-surface="member"
      data-mk-hm="true"
      data-ready={ready ? '1' : '0'}
      data-busy={saveKind === 'saving' || saveKind === 'loading' ? '1' : '0'}
      data-saved={saveKind === 'saved' && !hasUnsaved ? '1' : '0'}
      data-save={saveKind}
      data-revision={String(revision)}
      data-planning-hash={planningHash ?? ''}
      data-access="blocked"
      data-flow-step={String(step)}
      data-gate={cta.kind}
      data-sheet={editingId || conflict ? '1' : '0'}
      data-confirm-blocked={cta.kind === 'confirm' && (saveKind === 'error' || saveKind === 'conflict' || hasUnsaved || sessionLocked) ? '1' : '0'}
    >
      <header className={styles.top}>
        <div className={styles.brand}>
          <Logo size="sm" markOnly hideTagline />
        </div>
        {step === 0 && revision === 0 && state.activities.length === 0 ? (
          <div className={styles.progressBlock}>
            <p className={styles.progressLabel}>Tu semana</p>
          </div>
        ) : (
          <div className={styles.progressBlock}>
            <p className={styles.progressLabel}>{progressLabel(step)}</p>
            <div className={styles.progress} aria-hidden="true">
              {[1, 2, 3, 4, 5].map((index) => {
                const tone = stepTone(
                  index,
                  currentIndex,
                  state.activities,
                  report,
                  state.overloadAccepted,
                );
                const className = `${styles.dot} ${tone === 'current' ? styles.dotCurrent : tone === 'complete' ? styles.dotOn : tone === 'needs_review' ? styles.dotReview : ''}`;
                return <span key={index} className={className} data-step={index} data-tone={tone} />;
              })}
            </div>
          </div>
        )}
        {step === 0 && revision === 0 && state.activities.length === 0 ? (
          <span className={styles.saveStatus} />
        ) : (
          <p className={styles.saveStatus} data-save={saveKind} aria-live="polite">
            {error &&
            (saveKind === 'error' || saveKind === 'offline' || saveKind === 'session' || saveKind === 'conflict')
              ? ''
              : headerSave}
          </p>
        )}
      </header>
      {error ? (
        <div className={styles.alertBar}>
          <div className={saveKind === 'session' ? styles.banner : styles.warnCard} role="alert">
            <strong>
              {saveKind === 'session'
                ? 'Sesión expirada'
                : saveKind === 'offline'
                  ? 'Sin conexión'
                  : saveKind === 'conflict'
                    ? 'Tu rutina cambió en otra sesión'
                    : 'No se pudo guardar'}
            </strong>
            <p>
              {saveKind === 'conflict'
                ? 'Elige qué versión conservar. Los cambios no se combinan.'
                : error}
            </p>
            {saveKind === 'session' ? (
              <ButtonLink variant="secondary" href={`/login?next=${encodeURIComponent('/fundacion')}`}>
                Iniciar sesión
              </ButtonLink>
            ) : null}
            {saveKind === 'offline' || (saveKind === 'error' && !errorActivityId) ? (
              <Button variant="secondary" onClick={() => void persist(stateRef.current)}>
                Reintentar
              </Button>
            ) : null}
            {errorActivityId ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setEditingId(errorActivityId);
                  setContinueQueue(false);
                }}
              >
                {errorField === 'times' ? 'Corregir sesiones' : 'Corregir'}
              </Button>
            ) : null}
            {saveKind === 'conflict' && conflictChoice && !conflictOpen ? (
              <Button variant="secondary" onClick={() => setConflictOpen(true)}>
                Revisar el cambio
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      <BottomSheet
        open={Boolean(conflictChoice && conflictOpen)}
        onOpenChange={(open) => {
          if (open) {
            setConflictOpen(true);
            return;
          }
          if (replaceAsk) {
            setReplaceAsk(false);
            return;
          }
          setConflictOpen(false);
        }}
        title="Tu rutina cambió en otra sesión"
        description={
          replaceAsk
            ? 'Reemplazar la versión guardada descarta lo que agregó la otra sesión.'
            : 'Elige qué versión conservar. Los cambios no se combinan.'
        }
      >
        {replaceAsk ? (
          <div className={styles.conflictChoices}>
            <p>
              {versionNames?.remoteOnly.length
                ? `Se perderá ${versionNames.remoteOnly.join(', ')}.`
                : 'Se sustituirá el borrador completo, sin una lista parcial.'}
              {versionNames?.localOnly.length ? ` Quedará ${versionNames.localOnly.join(', ')}.` : ''}
            </p>
            <Button variant="danger" block onClick={replaceWithMine}>
              Reemplazar la versión guardada
            </Button>
            <Button variant="ghost" block onClick={() => setReplaceAsk(false)}>
              Volver a mi borrador
            </Button>
          </div>
        ) : (
          <div className={styles.conflictChoices}>
            <p>
              {versionNames?.remoteOnly.length
                ? `Versión guardada. Incluye ${versionNames.remoteOnly.join(', ')}.`
                : 'Versión guardada. No se puede enumerar una diferencia parcial.'}
            </p>
            <Button variant="secondary" block onClick={loadSavedVersion}>
              Cargar la versión guardada
            </Button>
            <p>
              {versionNames?.localOnly.length
                ? `Esta pestaña. Incluye ${versionNames.localOnly.join(', ')}.`
                : 'Esta pestaña. Reemplazar sustituye el borrador completo.'}
            </p>
            <Button variant="ghost" block onClick={() => setReplaceAsk(true)}>
              Reemplazar con mi versión
            </Button>
          </div>
        )}
      </BottomSheet>
      <main className={styles.main} data-screen={step === 6 ? 'done' : String(step)}>
        {recovery && step > 0 ? (
          <div className={styles.recovery} role="status">
            <p>{recovery}</p>
          </div>
        ) : null}
        {step === 0 ? <Intro recovered={revision > 0 || state.activities.length > 0} /> : null}
        {step === 1 ? (
          <InventoryScreen
            activities={state.activities}
            onIntent={(key, incorporation) => dispatch({ type: 'intent', key, incorporation })}
            onCustom={(name, activityType, incorporation) => dispatch({ type: 'custom', name, activityType, incorporation })}
            onEdit={setEditingId}
            onRemove={(id) => dispatch({ type: 'remove', id })}
            onSleepMode={(mode) => {
              skipSave.current = true;
              dispatch({ type: 'sleepMode', mode });
            }}
            onSleepSchedule={(id, schedule, configured) => {
              const next = prototypeReducer(stateRef.current, { type: 'patch', id, patch: { schedule, configured } });
              skipSave.current = true;
              dispatch({ type: 'patch', id, patch: { schedule, configured } });
              void persist(next);
            }}
          />
        ) : null}
        {step === 2 ? (
          <SetupScreen
            activities={state.activities}
            expandedId={setupExpandedId}
            onExpand={setSetupExpandedId}
            onEdit={(id) => {
              setContinueQueue(false);
              setEditingId(id);
            }}
            onIncorporate={(id) => dispatch({ type: 'patch', id, patch: { incorporation: 'INCORPORATED' } })}
            onWish={(id) =>
              dispatch({
                type: 'patch',
                id,
                patch: { incorporation: 'ASPIRATIONAL', schedule: { kind: 'unset' }, configured: false },
              })
            }
            onRemove={(id) => dispatch({ type: 'remove', id })}
            onAddRest={() => go(1)}
            onAcceptProposal={(id, schedule) => {
              const next = prototypeReducer(stateRef.current, { type: 'patch', id, patch: { schedule, configured: true } });
              skipSave.current = true;
              dispatch({ type: 'patch', id, patch: { schedule, configured: true } });
              void persist(next);
              setSetupExpandedId(nextPendingActivity(next.activities, id)?.id ?? null);
            }}
            onSchedule={(id, schedule, configured) => {
              const next = prototypeReducer(stateRef.current, { type: 'patch', id, patch: { schedule, configured } });
              skipSave.current = true;
              dispatch({ type: 'patch', id, patch: { schedule, configured } });
              void persist(next);
              if (configured) setSetupExpandedId(nextPendingActivity(next.activities, id)?.id ?? null);
            }}
          />
        ) : null}
        {step === 3 ? (
          <WeekBoard
            view={state.view}
            focusDay={state.focusDay}
            activities={state.activities}
            report={report}
            onView={(view: WeekView, day?: number) => dispatch({ type: 'view', view, day })}
            onEdit={setEditingId}
            onOpenConflict={setConflict}
            onAdd={() => go(1)}
            onSchedule={(id, schedule) => {
              const current = stateRef.current.activities.find((activity) => activity.id === id);
              if (current) setUndo({ id, schedule: current.schedule });
              const next = prototypeReducer(stateRef.current, { type: 'schedule', id, schedule });
              skipSave.current = true;
              dispatch({ type: 'schedule', id, schedule });
              void persist(next);
            }}
            onUndo={
              undo
                ? () => {
                    const next = prototypeReducer(stateRef.current, { type: 'schedule', id: undo.id, schedule: undo.schedule });
                    skipSave.current = true;
                    dispatch({ type: 'schedule', id: undo.id, schedule: undo.schedule });
                    setUndo(null);
                    void persist(next);
                  }
                : undefined
            }
          />
        ) : null}
        {step === 4 ? (
          <InsightScreen
            activities={state.activities}
            report={report}
            focusDay={state.focusDay}
            overloadAccepted={state.overloadAccepted}
            onAcceptOverload={(accepted) => dispatch({ type: 'overload', accepted })}
            onEdit={setEditingId}
            onOrganize={() => {
              dispatch({ type: 'view', view: 'day', day: state.focusDay });
              void go(3);
            }}
            onFocusDay={(day) => dispatch({ type: 'view', view: state.view, day })}
          />
        ) : null}
        {step === 5 ? (
          <ReviewScreen
            activities={state.activities}
            report={report}
            groups={groups}
            blockers={blockers}
            overloadAccepted={state.overloadAccepted}
            persistBlocked={saveKind === 'error' || saveKind === 'conflict' || saveKind === 'session'}
            onSkip={(group) => dispatch({ type: 'skipGroup', group })}
            onAcceptOverload={(accepted) => dispatch({ type: 'overload', accepted })}
            onBackToInventory={() => go(1)}
            onBackToCalendar={() => go(3)}
            onEdit={(id) => {
              setEditingId(id);
            }}
            onConfigureStep={(target) => go(target)}
          />
        ) : null}
        {step === 6 ? (
          <DoneScreen
            activities={state.activities}
            report={report}
            onSeeWeek={onConfirmed}
            onContinue={onContinue}
          />
        ) : null}
      </main>
      {step !== 6 ? (
        <div className={styles.dock} data-dock="1">
          {cta.hint ? (
            <p className={styles.gateHint} id="foundation-gate">
              {cta.hint}
            </p>
          ) : null}
          <div className={styles.dockActions}>
            {state.step > 1 ? (
              <Button variant="ghost" onClick={() => void go(state.step - 1)}>
                Atrás
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="lg"
              className={cta.kind === 'confirm' && sessionLocked ? undefined : styles.cta}
              data-cta={cta.kind}
              aria-describedby={cta.hint ? 'foundation-gate' : undefined}
              disabled={
                (cta.kind === 'blocked' && !cta.editId && cta.nextStep == null) ||
                (cta.kind === 'confirm' &&
                  (sessionLocked || saveKind === 'error' || saveKind === 'conflict' || saveKind === 'saving' || hasUnsaved))
              }
              onClick={() => void runDock()}
            >
              {cta.label}
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.dock}>
          <Button variant="secondary" className={styles.cta} onClick={onConfirmed}>
            Ver mi semana
          </Button>
          {onContinue ? (
            <Button variant="ghost" onClick={onContinue}>
              Ir a Inicio
            </Button>
          ) : null}
        </div>
      )}
      <ActivitySheet
        activity={editing}
        continueTo={continueQueue ? nextPendingActivity(state.activities, editingId)?.id ?? null : null}
        persistError={editing && errorActivityId === editing.id ? error : null}
        onClose={() => {
          setEditingId(null);
          setContinueQueue(false);
        }}
        onCommit={async (activity) => {
          const next = prototypeReducer(stateRef.current, { type: 'patch', id: activity.id, patch: activity });
          skipSave.current = true;
          dispatch({ type: 'patch', id: activity.id, patch: activity });
          const result = await persist(next);
          return result.ok;
        }}
        onRemove={() => {
          if (!editing) return;
          dispatch({ type: 'remove', id: editing.id });
          setEditingId(null);
        }}
        onSaved={(id) => openNextAfter(id)}
      />
      <ConflictSheet
        pair={conflict}
        activities={state.activities}
        onClose={() => setConflict(null)}
        onMove={(id, schedule) => dispatch({ type: 'schedule', id, schedule })}
        onEdit={(id) => {
          setConflict(null);
          setEditingId(id);
        }}
        onCompatible={(a, b) => dispatch({ type: 'compatible', a, b })}
      />
    </div>
  );
}

function Intro({ recovered }: { recovered: boolean }) {
  return (
    <section>
      <h1 className={styles.title}>Tu semana habitual</h1>
      <p className={styles.leadTight}>
        Empieza por tu sueño y elige al menos dos actividades. Después podrás ajustar los horarios.
      </p>
      {recovered ? (
        <p className={styles.progressNote}>Recuperamos tu organización anterior. Puedes continuar donde la dejaste.</p>
      ) : null}
    </section>
  );
}
