'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Logo } from '@/components/logo';
import { isDraftPayload, payloadToState, stateToPayload } from './draft-map';
import {
  foundationFetch,
  foundationUserMessage,
  saveStatusLabel,
  type FoundationSaveKind,
} from './life-foundation-client';
import { ActivitySheet } from './v4/ActivitySheet';
import { ConflictSheet } from './v4/ConflictSheet';
import { dockAction, progressIndex, progressLabel, stepWorkDone } from './v4/flow';
import styles from './v4/Fundacion.module.css';
import { InsightScreen } from './v4/InsightScreen';
import { InventoryScreen } from './v4/InventoryScreen';
import { emptyState, type PrototypeState, type WeekView } from './v4/model';
import { prototypeReducer } from './v4/reducer';
import { DoneScreen, ReviewScreen } from './v4/ReviewScreen';
import { SetupScreen } from './v4/SetupScreen';
import { confirmationBlockers, groupStatuses } from './v4/sufficiency';
import { isPendingConfig, nextPendingActivity } from './v4/copy';
import { analyzeWeek, overloadWarning, type ConflictPair } from './v4/time';
import { WeekBoard } from './v4/WeekBoard';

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
  const [conflict, setConflict] = useState<ConflictPair | null>(null);
  const [revision, setRevision] = useState(0);
  const [planningHash, setPlanningHash] = useState<string | null>(null);
  const [saveKind, setSaveKind] = useState<FoundationSaveKind>('loading');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const queue = useRef(Promise.resolve());
  const pending = useRef<PrototypeState | null>(null);
  const stateRef = useRef(state);
  const revisionRef = useRef(0);
  const hashRef = useRef<string | null>(null);
  const skipSave = useRef(true);
  const sessionLocked = useRef(false);
  const restPrompted = useRef(false);
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;

  const report = useMemo(() => analyzeWeek(state.activities), [state.activities]);
  const blockers = confirmationBlockers(state.activities, report);
  const groups = groupStatuses(state);
  const editing = state.activities.find((activity) => activity.id === editingId) ?? null;
  const selectedCount = state.activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric',
  ).length;
  const nextPending = nextPendingActivity(state.activities);
  const hasUnsaved = pending.current !== null;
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
  });
  const headerSave = saveStatusLabel(saveKind, hasUnsaved && saveKind === 'saved');

  stateRef.current = state;

  const persist = useCallback((next: PrototypeState) => {
    if (sessionLocked.current) {
      setSaveKind('session');
      setError('Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.');
      return Promise.resolve();
    }
    pending.current = next;
    setSaveKind('pending');
    queue.current = queue.current.then(async () => {
      while (pending.current) {
        if (sessionLocked.current) {
          setSaveKind('session');
          return;
        }
        const snapshot = pending.current;
        pending.current = null;
        setSaveKind('saving');
        const payload = stateToPayload(snapshot, hashRef.current);
        const result = await foundationFetch('/life/foundation/draft', {
          method: 'PUT',
          body: JSON.stringify({ expectedRevision: revisionRef.current, payload }),
        });
        if (result.status === 409) {
          const latest = await foundationFetch('/life/foundation', { method: 'GET' });
          revisionRef.current = Number(latest.body.revision ?? revisionRef.current);
          setRevision(revisionRef.current);
          hashRef.current = (latest.body.planningHash as string | null) ?? hashRef.current;
          setPlanningHash(hashRef.current);
          pending.current = null;
          if (isDraftPayload(latest.body.payload)) {
            skipSave.current = true;
            dispatch({ type: 'load', state: payloadToState(latest.body.payload) });
          }
          const message = foundationUserMessage(409);
          setSaveKind(message.kind);
          setError(message.text);
          return;
        }
        if (result.status === 401) {
          sessionLocked.current = true;
          pending.current = snapshot;
          const message = foundationUserMessage(401, String(result.body.message ?? ''));
          setSaveKind(message.kind);
          setError(message.text);
          return;
        }
        if (result.status >= 400 || result.status === 0) {
          pending.current = snapshot;
          const message = foundationUserMessage(result.status, String(result.body.message ?? ''));
          setSaveKind(message.kind);
          setError(message.text);
          return;
        }
        revisionRef.current = Number(result.body.revision ?? revisionRef.current);
        setRevision(revisionRef.current);
        hashRef.current = (result.body.planningHash as string | null) ?? null;
        setPlanningHash(hashRef.current);
        setError(null);
        setSaveKind(pending.current ? 'pending' : 'saved');
      }
    });
    return queue.current;
  }, []);

  useEffect(() => {
    void foundationFetch('/life/foundation', { method: 'GET' }).then((result) => {
      if (result.status === 401) {
        sessionLocked.current = true;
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
      if (isDraftPayload(result.body.payload)) dispatch({ type: 'load', state: payloadToState(result.body.payload) });
      revisionRef.current = Number(result.body.revision ?? 0);
      setRevision(revisionRef.current);
      hashRef.current = (result.body.planningHash as string | null) ?? null;
      setPlanningHash(hashRef.current);
      setReady(true);
      setSaveKind('saved');
    });
  }, []);

  useEffect(() => {
    if (!ready || done) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    void persist(state);
  }, [state, ready, persist, done]);

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [state.step, done]);

  useEffect(() => {
    if (state.step !== 2 || restPrompted.current || editingId) return;
    const rest = state.activities.find(
      (activity) => activity.role === 'rest' && activity.incorporation === 'INCORPORATED',
    );
    if (rest && isPendingConfig(rest)) {
      restPrompted.current = true;
      setContinueQueue(false);
      setEditingId(rest.id);
    }
  }, [state.step, state.activities, editingId]);

  async function go(step: number) {
    const next = { ...stateRef.current, step };
    skipSave.current = true;
    dispatch({ type: 'step', step });
    await persist(next);
  }

  async function runDock() {
    if (sessionLocked.current && cta.kind === 'confirm') return;
    if (cta.kind === 'configure' && cta.editId) {
      setContinueQueue(true);
      setEditingId(cta.editId);
      return;
    }
    if (cta.kind === 'confirm') {
      if (sessionLocked.current) {
        setSaveKind('session');
        setError('Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.');
        return;
      }
      await persist(state);
      if (sessionLocked.current) return;
      if (pending.current) await persist(stateRef.current);
      if (sessionLocked.current) return;
      setSaveKind('saving');
      const result = await foundationFetch('/life/foundation/confirm', {
        method: 'POST',
        body: JSON.stringify({ commandKey: `confirm-${revisionRef.current}`, expectedRevision: revisionRef.current }),
      });
      if (result.status === 401) {
        sessionLocked.current = true;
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
    >
      <header className={styles.top}>
        <div className={styles.brand}>
          <Logo size="sm" markOnly hideTagline />
        </div>
        <div className={styles.progressBlock}>
          <p className={styles.progressLabel}>{progressLabel(step)}</p>
          <div className={styles.progress} aria-hidden="true">
            {[1, 2, 3, 4, 5].map((index) => {
              const current = index === currentIndex;
              const doneStep =
                index < currentIndex &&
                stepWorkDone(
                  index,
                  state.activities,
                  blockers,
                  report.conflicts.length,
                  overloadWarning(report) && !state.overloadAccepted,
                );
              const tone = `${styles.dot} ${current ? styles.dotCurrent : doneStep ? styles.dotOn : ''}`;
              return <span key={index} className={tone} data-step={index} data-tone={current ? 'current' : doneStep ? 'done' : 'todo'} />;
            })}
          </div>
        </div>
        <p className={styles.saveStatus} data-save={saveKind} aria-live="polite">
          {headerSave}
        </p>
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
                    ? 'Conflicto de edición'
                    : 'No se pudo guardar'}
            </strong>
            <p>{error}</p>
            {saveKind === 'session' ? (
              <ButtonLink variant="secondary" href={`/login?next=${encodeURIComponent('/fundacion')}`}>
                Iniciar sesión
              </ButtonLink>
            ) : null}
          </div>
        </div>
      ) : null}
      <main className={styles.main} data-screen={step === 6 ? 'done' : String(step)}>
        {step === 0 ? <Intro recovered={revision > 0 || state.activities.length > 0} /> : null}
        {step === 1 ? (
          <InventoryScreen
            activities={state.activities}
            onIntent={(key, incorporation) => dispatch({ type: 'intent', key, incorporation })}
            onCustom={(name, activityType, incorporation) => dispatch({ type: 'custom', name, activityType, incorporation })}
            onEdit={setEditingId}
            onRemove={(id) => dispatch({ type: 'remove', id })}
          />
        ) : null}
        {step === 2 ? (
          <SetupScreen
            activities={state.activities}
            onEdit={(id) => {
              setContinueQueue(false);
              setEditingId(id);
            }}
            onIncorporate={(id) => dispatch({ type: 'patch', id, patch: { incorporation: 'INCORPORATED' } })}
            onAddRest={() => go(1)}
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
            onSchedule={(id, schedule) => dispatch({ type: 'schedule', id, schedule })}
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
          />
        ) : null}
        {step === 5 ? (
          <ReviewScreen
            activities={state.activities}
            report={report}
            groups={groups}
            blockers={blockers}
            overloadAccepted={state.overloadAccepted}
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
        <div className={styles.dock}>
          {state.step > 0 ? (
            <Button variant="ghost" onClick={() => void go(state.step - 1)}>
              Atrás
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="lg"
            className={cta.kind === 'confirm' && sessionLocked.current ? undefined : styles.cta}
            data-cta={cta.kind}
            disabled={cta.kind === 'confirm' && sessionLocked.current}
            onClick={() => void runDock()}
          >
            {cta.label}
          </Button>
        </div>
      ) : (
        <div className={styles.dock}>
          <Button variant="secondary" className={styles.cta} onClick={onConfirmed}>
            Ver mi semana
          </Button>
          {onContinue ? (
            <Button variant="ghost" onClick={onContinue}>
              Continuar
            </Button>
          ) : null}
        </div>
      )}
      <ActivitySheet
        activity={editing}
        continueTo={continueQueue ? nextPendingActivity(state.activities, editingId)?.id ?? null : null}
        onClose={() => {
          setEditingId(null);
          setContinueQueue(false);
        }}
        onPatch={(patch) => editing && dispatch({ type: 'patch', id: editing.id, patch })}
        onSchedule={(schedule) => editing && dispatch({ type: 'schedule', id: editing.id, schedule })}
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
      <p className={styles.kicker}>Maximus Kratos</p>
      <MiniWeek />
      <p className={styles.caption}>Ejemplo de una semana organizada. No es tu semana todavía.</p>
      <h1 className={styles.title}>Todo cambio necesita un lugar en tu vida.</h1>
      <p className={styles.leadTight}>
        Antes de comenzar tu proceso en Maximus Kratos, vamos a organizar cómo es una semana habitual para ti.
      </p>
      <ul className={styles.notes}>
        <li>Identificar las actividades que ya forman parte de tu vida.</li>
        <li>Definir cuándo y cuánto tiempo les dedicas.</li>
        <li>Comprender cómo se distribuye tu semana.</li>
      </ul>
      <p className={styles.okLine}>
        Este paso es necesario para comenzar. No tienes que tener una rutina perfecta ni planificar cada hora. Podrás
        modificarla después.
      </p>
      {recovered ? <p className={styles.progressNote}>Recuperamos tu organización anterior. Puedes continuar donde la dejaste.</p> : null}
    </section>
  );
}

function MiniWeek() {
  return (
    <div className={styles.miniWeek} aria-hidden="true">
      <div className={styles.miniHead}>
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className={styles.miniGrid}>
        {['sleep', 'sleep', 'sleep', 'sleep', 'sleep', 'sleep', 'sleep'].map((type, index) => (
          <i key={`a${index}`} data-type={type} className={styles.miniTall} />
        ))}
        {['work', 'work', 'work', 'work', 'work', 'empty', 'empty'].map((type, index) => (
          <i key={`b${index}`} data-type={type} className={type === 'empty' ? styles.miniGap : styles.miniMid} />
        ))}
        {['sport', 'empty', 'sport', 'empty', 'sport', 'empty', 'sport'].map((type, index) => (
          <i key={`c${index}`} data-type={type} className={type === 'empty' ? styles.miniGap : styles.miniLow} />
        ))}
      </div>
    </div>
  );
}
