'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/logo';
import { payloadToState, stateToPayload } from './draft-map';
import { ActivitySheet } from './v4/ActivitySheet';
import { ConflictSheet } from './v4/ConflictSheet';
import { dockAction, progressIndex, progressLabel } from './v4/flow';
import styles from './v4/Fundacion.module.css';
import { InsightScreen } from './v4/InsightScreen';
import { InventoryScreen } from './v4/InventoryScreen';
import { emptyState, type PrototypeState, type WeekView } from './v4/model';
import { prototypeReducer } from './v4/reducer';
import { DoneScreen, ReviewScreen } from './v4/ReviewScreen';
import { SetupScreen } from './v4/SetupScreen';
import { confirmationBlockers, groupStatuses } from './v4/sufficiency';
import { analyzeWeek, overloadWarning, type ConflictPair } from './v4/time';
import { WeekBoard } from './v4/WeekBoard';

async function api(path: string, token: string, init?: RequestInit) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const response = await fetch(`/api/v1${path}`, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

export function FoundationApp({
  token,
  onConfirmed,
  onContinue,
}: {
  token: string;
  onConfirmed: () => void;
  onContinue?: () => void;
}) {
  const [state, dispatch] = useReducer(prototypeReducer, emptyState());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConflictPair | null>(null);
  const [revision, setRevision] = useState(0);
  const [planningHash, setPlanningHash] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'loading' | 'saving' | 'saved' | 'error'>('loading');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const queue = useRef(Promise.resolve());
  const pending = useRef<PrototypeState | null>(null);
  const stateRef = useRef(state);
  const revisionRef = useRef(0);
  const hashRef = useRef<string | null>(null);
  const skipSave = useRef(true);
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;

  const report = useMemo(() => analyzeWeek(state.activities), [state.activities]);
  const blockers = confirmationBlockers(state.activities, report);
  const groups = groupStatuses(state);
  const editing = state.activities.find((activity) => activity.id === editingId) ?? null;
  const selectedCount = state.activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric',
  ).length;
  const cta = dockAction({
    step: done ? 6 : state.step,
    confirmed: done,
    blockers,
    conflictCount: report.conflicts.length,
    overloadNeedsAck: overloadWarning(report) && !state.overloadAccepted,
    selectedCount,
  });

  stateRef.current = state;

  const persist = useCallback(
    (next: PrototypeState) => {
      pending.current = next;
      queue.current = queue.current.then(async () => {
        let conflicts = 0;
        while (pending.current) {
          const snapshot = pending.current;
          pending.current = null;
          setSaveState('saving');
          const payload = stateToPayload(snapshot, hashRef.current);
          const result = await api('/life/foundation/draft', token, {
            method: 'PUT',
            body: JSON.stringify({ expectedRevision: revisionRef.current, payload }),
          });
          if (result.status === 409) {
            conflicts += 1;
            const latest = await api('/life/foundation', token, { method: 'GET' });
            revisionRef.current = Number(latest.body?.revision ?? revisionRef.current);
            if (conflicts > 5) {
              if (latest.body?.payload) {
                skipSave.current = true;
                dispatch({ type: 'load', state: payloadToState(latest.body.payload) });
              }
              setSaveState('error');
              setError('El borrador cambió en otra sesión. Recargamos la versión guardada.');
              return;
            }
            pending.current = pending.current ?? stateRef.current;
            continue;
          }
          if (result.status >= 400) {
            pending.current = null;
            setSaveState('error');
            setError(result.body.message ?? 'No se pudo guardar el borrador.');
            return;
          }
          revisionRef.current = result.body.revision;
          setRevision(result.body.revision);
          hashRef.current = result.body.planningHash ?? null;
          setPlanningHash(result.body.planningHash ?? null);
          setError(null);
          setSaveState('saved');
        }
      });
      return queue.current;
    },
    [token],
  );

  useEffect(() => {
    void api('/life/foundation', token, { method: 'GET' }).then((result) => {
      if (result.status >= 400) {
        setError(result.body.message ?? 'No se pudo leer el borrador.');
        setSaveState('error');
        return;
      }
      if (result.body.confirmed) {
        onConfirmedRef.current();
        return;
      }
      skipSave.current = true;
      if (result.body.payload) dispatch({ type: 'load', state: payloadToState(result.body.payload) });
      revisionRef.current = result.body.revision ?? 0;
      setRevision(result.body.revision ?? 0);
      hashRef.current = result.body.planningHash ?? null;
      setPlanningHash(result.body.planningHash ?? null);
      setReady(true);
      setSaveState('saved');
    });
  }, [token]);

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

  async function go(step: number) {
    const next = { ...stateRef.current, step };
    skipSave.current = true;
    dispatch({ type: 'step', step });
    await persist(next);
  }

  async function runDock() {
    if (cta.kind === 'confirm') {
      await persist(state);
      setSaveState('saving');
      const result = await api('/life/foundation/confirm', token, {
        method: 'POST',
        body: JSON.stringify({ commandKey: `confirm-${revisionRef.current}`, expectedRevision: revisionRef.current }),
      });
      if (result.status >= 400) {
        setSaveState('error');
        setError(result.body.message ?? 'No se pudo confirmar.');
        return;
      }
      setDone(true);
      setSaveState('saved');
      return;
    }
    if (cta.kind === 'resolve') {
      await go(3);
      setConflict(report.conflicts[0] ?? null);
      return;
    }
    if (cta.nextStep != null) await go(cta.nextStep);
  }

  const step = done ? 6 : state.step;

  return (
    <div
      className={styles.shell}
      data-mk-surface="member"
      data-mk-hm="true"
      data-ready={ready ? '1' : '0'}
      data-busy={saveState === 'saving' || saveState === 'loading' ? '1' : '0'}
      data-saved={saveState === 'saved' ? '1' : '0'}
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
            {[1, 2, 3, 4, 5].map((index) => (
              <span key={index} className={index <= progressIndex(step) ? `${styles.dot} ${styles.dotOn}` : styles.dot} />
            ))}
          </div>
        </div>
        <p className={styles.lab} data-save={saveState} aria-live="polite">
          {saveState === 'saving' || saveState === 'loading' ? 'Guardando' : saveState === 'saved' ? 'Guardado' : 'Sin guardar'}
        </p>
      </header>
      <main className={styles.main} data-screen={step === 6 ? 'done' : String(step)}>
        {step === 0 ? <Intro /> : null}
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
            onEdit={setEditingId}
            onIncorporate={(id) => dispatch({ type: 'patch', id, patch: { incorporation: 'INCORPORATED' } })}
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
        {error ? (
          <p className={styles.muted} role="alert">
            {error}
          </p>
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
            className={cta.kind === 'blocked' ? undefined : styles.cta}
            data-cta={cta.kind}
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
              Ir a Inicio
            </Button>
          ) : null}
        </div>
      )}
      <ActivitySheet
        activity={editing}
        onClose={() => setEditingId(null)}
        onPatch={(patch) => editing && dispatch({ type: 'patch', id: editing.id, patch })}
        onSchedule={(schedule) => editing && dispatch({ type: 'schedule', id: editing.id, schedule })}
        onRemove={() => {
          if (!editing) return;
          dispatch({ type: 'remove', id: editing.id });
          setEditingId(null);
        }}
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

function Intro() {
  return (
    <section>
      <p className={styles.kicker}>Maximus Kratos</p>
      <MiniWeek />
      <h1 className={styles.title}>Todo cambio necesita un lugar en tu vida.</h1>
      <p className={styles.leadTight}>Organiza tus actividades habituales y descubre cómo distribuyes tu tiempo.</p>
      <p className={styles.okLine}>Podrás ajustar tu semana cuando tu vida cambie.</p>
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
