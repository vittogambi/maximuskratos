'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Clock3, Contrast, Minus, Plus, Search, Target } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { DateField } from '@/components/time/DateField';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError, saveRecord } from '@/lib/journey-api';
import { fetchLifeActivityLogs, saveLifeActivityLog, type LifeActivityLogDto } from '@/lib/life/life-records-api';
import { addIsoDays, longCivilDay } from '@/lib/life/life-week';
import type { ActivityType } from '@/lib/life/model';
import { creationOccurrenceKey, expectedRevisionOf, occurrenceKeyOf } from '@/features/week/records/record-identity';
import type { ActionRecordStatus } from '@/features/week/records/ActionRecordSheet';
import {
  buildRecentHints,
  CAPTURE_LIST_LIMITS,
  matchesQuery,
  normalizeQuery,
  resolveRecentSelection,
  type CaptureSelection,
  type RecentCaptureHint,
} from '@/features/week/records/quick-capture-suggestions';
import styles from './QuickCaptureSheet.module.css';

export type QuickActivityOption = {
  id: string;
  name: string;
  type?: ActivityType;
};

export type QuickPlanOption = {
  id: string;
  title: string;
};

export type QuickPlanOccurrence = {
  occurrenceKey: string;
  label: string;
  currentStatus?: ActionRecordStatus;
  currentRevision?: number | null;
  currentNote?: string | null;
};

export type QuickPlanActionOption = {
  actionId: string;
  planId: string;
  title: string;
  planTitle: string;
  doneWhen?: string | null;
  flexible?: boolean;
};

export type QuickPlanActionSaved = {
  actionId: string;
  title: string;
  day: string;
  occurrenceKey: string;
  status: 'DONE' | 'PARTIAL' | 'SKIPPED';
  previousStatus: ActionRecordStatus;
  note: string | null;
  actualMinutes: number | null;
  revision: number | null;
};

type Props = {
  open: boolean;
  initialActivity?: QuickActivityOption | null;
  initialPlanActionId?: string | null;
  todayIso: string;
  selectedDate?: string;
  activities?: QuickActivityOption[];
  planActions?: QuickPlanActionOption[];
  resolvePlanActionOccurrences?: (actionId: string, day: string) => QuickPlanOccurrence[];
  plans?: QuickPlanOption[];
  onClose: () => void;
  onLogged: (log: LifeActivityLogDto) => void;
  onPlanActionSaved?: (saved: QuickPlanActionSaved) => void;
  onConflict?: () => void;
};

function recordErrorCopy(code: string | null, status: number): string {
  if (code === 'STALE_RECORD') return 'Este registro cambió en otra pestaña o dispositivo. Actualizamos tu jornada.';
  if (code === 'ACTION_NOT_STARTED') return 'Esa acción todavía no empieza en esa fecha.';
  if (code === 'ACTION_ENDED') return 'Esa acción ya no está vigente para ese día.';
  if (code === 'NOT_AN_OCCASION') return 'Esta acción no estaba programada para ese día.';
  if (code === 'FLEX_WEEK_CAP') return 'Ya completaste los registros programados para esta semana.';
  if (code === 'FUTURE_EXECUTION_DATE') return 'Podrás registrar lo ocurrido cuando llegue este día.';
  if (status === 403) return 'Esta semana ya está cerrada. Puedes consultar sus registros.';
  return 'No pudimos guardar el registro. Inténtalo de nuevo.';
}

function statusShortLabel(status?: ActionRecordStatus): string {
  if (status === 'DONE') return 'Realizada';
  if (status === 'PARTIAL') return 'Parcial';
  if (status === 'SKIPPED') return 'No realizada';
  if (status === 'NOT_APPLICABLE') return 'No correspondía';
  return 'Sin registro';
}

function selectionLabel(selection: CaptureSelection): string {
  if (selection.kind === 'routine') return selection.activity.name;
  if (selection.kind === 'plan') return selection.action.title;
  return selection.title;
}

function selectionOrigin(selection: CaptureSelection): string {
  if (selection.kind === 'routine') return 'Tu rutina';
  if (selection.kind === 'plan') return `De tu plan · ${selection.action.planTitle}`;
  return 'Actividad espontánea';
}

function selectionToInitial(selection: CaptureSelection): {
  selectedActivityId: string | null;
  selectedPlanActionId: string | null;
  title: string;
} {
  if (selection.kind === 'routine') {
    return {
      selectedActivityId: selection.activity.id,
      selectedPlanActionId: null,
      title: selection.activity.name,
    };
  }
  if (selection.kind === 'plan') {
    return {
      selectedActivityId: null,
      selectedPlanActionId: selection.action.actionId,
      title: selection.action.title,
    };
  }
  return { selectedActivityId: null, selectedPlanActionId: null, title: selection.title };
}

export function QuickCaptureSheet({
  open,
  initialActivity = null,
  initialPlanActionId = null,
  todayIso,
  selectedDate,
  activities = [],
  planActions = [],
  resolvePlanActionOccurrences,
  plans = [],
  onClose,
  onLogged,
  onPlanActionSaved,
  onConflict,
}: Props) {
  const effectiveDefaultDay = selectedDate && selectedDate <= todayIso ? selectedDate : todayIso;
  const searchRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<'selection' | 'confirmation'>('selection');
  const [selection, setSelection] = useState<CaptureSelection | null>(null);
  const [query, setQuery] = useState('');
  const [recentHints, setRecentHints] = useState<RecentCaptureHint[]>([]);

  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [selectedPlanActionId, setSelectedPlanActionId] = useState<string | null>(null);
  const [selectedOccurrenceKey, setSelectedOccurrenceKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(effectiveDefaultDay);
  const [status, setStatus] = useState<'DONE' | 'PARTIAL' | 'SKIPPED'>('DONE');
  const [minutesText, setMinutesText] = useState('');
  const [linkedPlanId, setLinkedPlanId] = useState('');
  const [note, setNote] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const activePlanAction = useMemo(
    () => (selectedPlanActionId ? planActions.find((a) => a.actionId === selectedPlanActionId) ?? null : null),
    [selectedPlanActionId, planActions],
  );

  const isPlanCapture = Boolean(activePlanAction);

  const resolvedOccurrences = useMemo<QuickPlanOccurrence[]>(() => {
    if (!activePlanAction) return [];
    if (resolvePlanActionOccurrences) {
      return resolvePlanActionOccurrences(activePlanAction.actionId, day);
    }
    return [{ occurrenceKey: 'default', label: 'Sesión del día', currentRevision: null }];
  }, [activePlanAction, day, resolvePlanActionOccurrences]);

  const needsExplicitOccurrenceChoice = Boolean(activePlanAction && resolvedOccurrences.length > 1);

  const chosenOccurrence = useMemo<QuickPlanOccurrence | null>(() => {
    if (!activePlanAction) return null;
    if (resolvedOccurrences.length === 1) return resolvedOccurrences[0] ?? null;
    if (resolvedOccurrences.length > 1) {
      return resolvedOccurrences.find((occ) => occ.occurrenceKey === selectedOccurrenceKey) ?? null;
    }
    return {
      occurrenceKey: creationOccurrenceKey(day, []),
      label: 'Sesión del día',
      currentRevision: null,
    };
  }, [activePlanAction, resolvedOccurrences, selectedOccurrenceKey, day]);

  const normalizedQuery = normalizeQuery(query);

  const filteredRoutine = useMemo(
    () => activities.filter((row) => matchesQuery(row.name, normalizedQuery)),
    [activities, normalizedQuery],
  );
  const filteredPlan = useMemo(
    () => planActions.filter((row) => matchesQuery(row.title, normalizedQuery) || matchesQuery(row.planTitle, normalizedQuery)),
    [planActions, normalizedQuery],
  );
  const filteredRecent = useMemo(() => {
    const routineIds = new Set(activities.map((row) => row.id));
    const planIds = new Set(planActions.map((row) => row.actionId));
    return recentHints.filter((hint) => {
      if (!matchesQuery(hint.title, normalizedQuery)) return false;
      if (hint.routineId && !routineIds.has(hint.routineId) && !hint.planActionId) return true;
      if (hint.planActionId && !planIds.has(hint.planActionId)) return true;
      return true;
    });
  }, [recentHints, normalizedQuery, activities, planActions]);

  const showSpontaneousCreate =
    normalizedQuery.length >= 2 &&
    !filteredRoutine.some((row) => row.name.trim().toLowerCase() === normalizedQuery) &&
    !filteredPlan.some((row) => row.title.trim().toLowerCase() === normalizedQuery);

  function applySelection(next: CaptureSelection) {
    setError(null);
    setSelection(next);
    setPhase('confirmation');
    const mapped = selectionToInitial(next);
    setSelectedActivityId(mapped.selectedActivityId);
    setSelectedPlanActionId(mapped.selectedPlanActionId);
    setSelectedOccurrenceKey(null);
    setTitle(mapped.title);
    setStatus('DONE');
    setDetailsOpen(false);
  }

  function backToSelection() {
    setPhase('selection');
    setSelection(null);
    setSelectedActivityId(null);
    setSelectedPlanActionId(null);
    setSelectedOccurrenceKey(null);
    setTitle('');
    setError(null);
    window.requestAnimationFrame(() => searchRef.current?.focus());
  }

  useEffect(() => {
    if (!open) return;
    submitLockRef.current = false;
    setDay(effectiveDefaultDay);
    setStatus('DONE');
    setMinutesText('');
    setLinkedPlanId('');
    setNote('');
    setDetailsOpen(false);
    setError(null);
    setBusy(false);
    setQuery('');

    if (initialPlanActionId) {
      const action = planActions.find((a) => a.actionId === initialPlanActionId) ?? null;
      if (action) {
        const mapped = selectionToInitial({ kind: 'plan', action });
        setSelection({ kind: 'plan', action });
        setPhase('confirmation');
        setSelectedActivityId(mapped.selectedActivityId);
        setSelectedPlanActionId(mapped.selectedPlanActionId);
        setTitle(mapped.title);
        return;
      }
    }
    if (initialActivity) {
      const mapped = selectionToInitial({ kind: 'routine', activity: initialActivity });
      setSelection({ kind: 'routine', activity: initialActivity });
      setPhase('confirmation');
      setSelectedActivityId(mapped.selectedActivityId);
      setSelectedPlanActionId(mapped.selectedPlanActionId);
      setTitle(mapped.title);
      return;
    }

    setPhase('selection');
    setSelection(null);
    setSelectedActivityId(null);
    setSelectedPlanActionId(null);
    setSelectedOccurrenceKey(null);
    setTitle('');
  }, [open, initialActivity, initialPlanActionId, effectiveDefaultDay, planActions]);

  useEffect(() => {
    if (!open) return;
    const token = getAccessToken();
    if (!token) return;
    void fetchLifeActivityLogs(token, { from: addIsoDays(todayIso, -14), to: todayIso }).then((rows) => {
      setRecentHints(buildRecentHints(rows));
    });
  }, [open, todayIso]);

  useEffect(() => {
    if (!open || phase !== 'selection') return;
    window.requestAnimationFrame(() => searchRef.current?.focus());
  }, [open, phase]);

  useEffect(() => {
    if (!activePlanAction) {
      setSelectedOccurrenceKey(null);
      return;
    }
    if (resolvedOccurrences.length === 1) {
      const only = resolvedOccurrences[0]!;
      setSelectedOccurrenceKey(only.occurrenceKey);
      if (only.currentNote && !note) setNote(only.currentNote);
    } else if (
      selectedOccurrenceKey &&
      !resolvedOccurrences.some((occ) => occ.occurrenceKey === selectedOccurrenceKey)
    ) {
      setSelectedOccurrenceKey(null);
    }
  }, [activePlanAction, resolvedOccurrences, selectedOccurrenceKey, note]);

  async function handleSaveLog() {
    const token = getAccessToken();
    if (!token || busy || submitLockRef.current) return;
    if (day > todayIso) {
      setError('Podrás registrar lo ocurrido cuando llegue este día.');
      return;
    }

    const parsedMinutes = minutesText.trim() ? Number(minutesText.trim()) : null;
    if (
      parsedMinutes !== null &&
      (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 1440)
    ) {
      setError('Si indicas duración, usa un número de minutos entre 1 y 1440.');
      return;
    }

    if (activePlanAction) {
      if (needsExplicitOccurrenceChoice && !chosenOccurrence) {
        setError('Elige a cuál de las sesiones del día corresponde este registro.');
        return;
      }
      const occ = chosenOccurrence ?? {
        occurrenceKey: creationOccurrenceKey(day, []),
        label: 'Sesión del día',
        currentRevision: null,
      };
      const occKey = occurrenceKeyOf(occ);
      const expectedRevision = expectedRevisionOf({ revision: occ.currentRevision });
      const previousStatus: ActionRecordStatus = occ.currentStatus ?? 'PENDING';

      submitLockRef.current = true;
      setBusy(true);
      setError(null);
      try {
        const saved = await saveRecord(token, {
          actionId: activePlanAction.actionId,
          day,
          occurrenceKey: occKey === 'default' ? undefined : occKey,
          status,
          note: note.trim() ? note.trim() : undefined,
          actualMinutes: parsedMinutes,
          expectedRevision,
        });
        onPlanActionSaved?.({
          actionId: activePlanAction.actionId,
          title: activePlanAction.title,
          day,
          occurrenceKey: occKey,
          status,
          previousStatus,
          note: note.trim() || null,
          actualMinutes: parsedMinutes,
          revision: typeof saved?.revision === 'number' ? saved.revision : null,
        });
        onClose();
      } catch (err) {
        if (err instanceof JourneyApiError) {
          setError(recordErrorCopy(err.code, err.status));
          if (err.status === 409) onConflict?.();
        } else {
          setError('No pudimos guardar el registro. Inténtalo de nuevo.');
        }
      } finally {
        submitLockRef.current = false;
        setBusy(false);
      }
      return;
    }

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Indica qué actividad quieres registrar.');
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    setError(null);
    const res = await saveLifeActivityLog(token, {
      day,
      source: selectedActivityId ? 'HABITUAL' : 'SPONTANEOUS',
      lifeActivityId: selectedActivityId,
      title: cleanTitle,
      status: 'DONE',
      actualMinutes: parsedMinutes,
      note: note.trim() || null,
      linkedPlanId: linkedPlanId || null,
    });
    submitLockRef.current = false;
    setBusy(false);
    if (!res.ok || !res.log) {
      setError(res.message ?? 'No pudimos guardar el registro. Inténtalo de nuevo.');
      return;
    }
    onLogged(res.log);
    onClose();
  }

  const canSubmit = activePlanAction
    ? !needsExplicitOccurrenceChoice || Boolean(chosenOccurrence)
    : title.trim().length > 0;

  const selectedType: ActivityType | undefined =
    selection?.kind === 'routine' ? selection.activity.type : undefined;

  function renderSuggestionRow(params: {
    key: string;
    title: string;
    meta: string;
    icon: ReactNode;
    accent?: string;
    onPick: () => void;
  }) {
    return (
      <button key={params.key} type="button" className={styles.suggestionRow} onClick={params.onPick}>
        <span className={styles.suggestionIcon} style={params.accent ? { color: params.accent } : undefined}>
          {params.icon}
        </span>
        <span className={styles.suggestionCopy}>
          <strong>{params.title}</strong>
          <span>{params.meta}</span>
        </span>
      </button>
    );
  }

  return (
    <BottomSheet
      open={open}
      layout="wide"
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
      title="Registrar actividad"
      description={phase === 'selection' ? 'Busca en tu rutina, en tu plan o añade una actividad nueva.' : undefined}
      actions={
        phase === 'confirmation' ? (
          <div className={styles.footer}>
            <Button
              variant="primary"
              size="lg"
              block
              loading={busy}
              loadingLabel="Guardando…"
              disabled={!canSubmit}
              onClick={() => void handleSaveLog()}
            >
              {isPlanCapture ? 'Guardar cumplimiento' : 'Registrar'}
            </Button>
          </div>
        ) : null
      }
    >
      <div className={`${styles.shell} ${phase === 'confirmation' ? styles.shellConfirm : styles.shellSelect}`}>
        {phase === 'selection' ? (
          <div className={styles.selectionPane}>
            <label className={styles.searchField}>
              <Search size={18} aria-hidden="true" className={styles.searchIcon} />
              <input
                ref={searchRef}
                type="search"
                className={styles.searchInput}
                placeholder="Buscar o añadir una actividad…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && showSpontaneousCreate) {
                    event.preventDefault();
                    applySelection({ kind: 'spontaneous', title: query.trim() });
                  }
                }}
                autoComplete="off"
                enterKeyHint="done"
              />
            </label>

            <div className={styles.suggestionGroups}>
              {showSpontaneousCreate
                ? renderSuggestionRow({
                    key: `new:${normalizedQuery}`,
                    title: query.trim(),
                    meta: 'Nueva actividad espontánea',
                    icon: <Plus size={18} aria-hidden="true" />,
                    onPick: () => applySelection({ kind: 'spontaneous', title: query.trim() }),
                  })
                : null}

              {filteredRecent.length > 0 ? (
                <section className={styles.group} aria-label="Recientes">
                  <h3 className={styles.groupTitle}>Recientes</h3>
                  <div className={styles.groupList}>
                    {filteredRecent.slice(0, CAPTURE_LIST_LIMITS.recent).map((hint) =>
                      renderSuggestionRow({
                        key: hint.key,
                        title: hint.title,
                        meta: 'Reciente',
                        icon: <Clock3 size={18} aria-hidden="true" />,
                        onPick: () => {
                          const resolved = resolveRecentSelection(hint, activities, planActions);
                          if (resolved) applySelection(resolved);
                        },
                      }),
                    )}
                  </div>
                </section>
              ) : null}

              {filteredPlan.length > 0 ? (
                <section className={styles.group} aria-label="De tu plan">
                  <h3 className={styles.groupTitle}>De tu plan</h3>
                  <div className={styles.groupList}>
                    {filteredPlan.slice(0, CAPTURE_LIST_LIMITS.plan).map((action) =>
                      renderSuggestionRow({
                        key: action.actionId,
                        title: action.title,
                        meta: action.planTitle,
                        icon: <Target size={18} aria-hidden="true" />,
                        accent: 'var(--color-success, #80c5a5)',
                        onPick: () => applySelection({ kind: 'plan', action }),
                      }),
                    )}
                  </div>
                </section>
              ) : null}

              {filteredRoutine.length > 0 ? (
                <section className={styles.group} aria-label="Tu rutina">
                  <h3 className={styles.groupTitle}>Tu rutina</h3>
                  <div className={styles.groupList}>
                    {filteredRoutine.slice(0, CAPTURE_LIST_LIMITS.routine).map((activity) =>
                      renderSuggestionRow({
                        key: activity.id,
                        title: activity.name,
                        meta: 'Tu rutina',
                        icon: activity.type ? <TypeMark type={activity.type} size={18} /> : <Clock3 size={18} aria-hidden="true" />,
                        accent: activity.type ? typeColor(activity.type) : undefined,
                        onPick: () => applySelection({ kind: 'routine', activity }),
                      }),
                    )}
                  </div>
                </section>
              ) : null}

              {!showSpontaneousCreate &&
              filteredRecent.length === 0 &&
              filteredPlan.length === 0 &&
              filteredRoutine.length === 0 ? (
                <p className={styles.emptyHint}>
                  {normalizedQuery
                    ? 'No encontramos coincidencias. Escribe al menos dos caracteres para añadir una actividad nueva.'
                    : 'Empieza escribiendo el nombre de la actividad o elige una sugerencia.'}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className={styles.confirmPane}>
            {selection ? (
              <div
                className={styles.selectionCard}
                style={
                  selectedType
                    ? { borderColor: `color-mix(in srgb, ${typeColor(selectedType)} 36%, transparent)` }
                    : undefined
                }
              >
                <div className={styles.selectionCardMain}>
                  <span
                    className={styles.selectionCardIcon}
                    style={selectedType ? { color: typeColor(selectedType) } : undefined}
                    aria-hidden="true"
                  >
                    {selection.kind === 'plan' ? (
                      <Target size={20} />
                    ) : selectedType ? (
                      <TypeMark type={selectedType} size={20} />
                    ) : (
                      <Plus size={20} />
                    )}
                  </span>
                  <p className={styles.selectionCardCopy}>
                    <strong>{selectionLabel(selection)}</strong>
                    <span>{selectionOrigin(selection)}</span>
                  </p>
                </div>
                <button type="button" className={styles.changeBtn} onClick={backToSelection}>
                  Cambiar
                </button>
              </div>
            ) : null}

            <p className={styles.timeContext}>
              <Clock3 size={16} aria-hidden="true" />
              <span>
                {day === todayIso ? 'Hoy' : longCivilDay(day)}
                {day !== todayIso ? ` · ${day}` : ''}
              </span>
            </p>

            {activePlanAction?.doneWhen ? (
              <p className={styles.planCriterion}>
                <span>Criterio:</span> {activePlanAction.doneWhen}
              </p>
            ) : null}

            {isPlanCapture ? (
              <div className={styles.field}>
                <span className={styles.fieldLabel}>Cumplimiento</span>
                <div className={styles.statusRow} role="radiogroup" aria-label="Estado del registro">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={status === 'DONE'}
                    className={`${styles.statusBtn} ${status === 'DONE' ? styles.statusBtnDone : ''}`}
                    onClick={() => setStatus('DONE')}
                  >
                    <Check size={15} aria-hidden="true" />
                    <span>Realizada</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={status === 'PARTIAL'}
                    className={`${styles.statusBtn} ${status === 'PARTIAL' ? styles.statusBtnPartial : ''}`}
                    onClick={() => setStatus('PARTIAL')}
                  >
                    <Contrast size={15} aria-hidden="true" />
                    <span>Parcial</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={status === 'SKIPPED'}
                    className={`${styles.statusBtn} ${status === 'SKIPPED' ? styles.statusBtnSkipped : ''}`}
                    onClick={() => setStatus('SKIPPED')}
                  >
                    <Minus size={15} aria-hidden="true" />
                    <span>No realizada</span>
                  </button>
                </div>
              </div>
            ) : null}

            {needsExplicitOccurrenceChoice ? (
              <div className={styles.field}>
                <span className={styles.fieldLabel}>Sesión del día</span>
                <div className={styles.occurrenceList} role="radiogroup" aria-label="Sesiones programadas en esta fecha">
                  {resolvedOccurrences.map((occ) => {
                    const picked = selectedOccurrenceKey === occ.occurrenceKey;
                    return (
                      <button
                        key={occ.occurrenceKey}
                        type="button"
                        role="radio"
                        aria-checked={picked}
                        className={`${styles.occurrenceBtn} ${picked ? styles.occurrenceBtnActive : ''}`}
                        onClick={() => {
                          setSelectedOccurrenceKey(occ.occurrenceKey);
                          setError(null);
                        }}
                      >
                        <strong>{occ.label}</strong>
                        <span>{statusShortLabel(occ.currentStatus)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className={styles.detailsAccordion}>
              <button
                type="button"
                className={styles.detailsAccordionTrigger}
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((openDetails) => !openDetails)}
              >
                <span>Añadir duración o nota</span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={detailsOpen ? styles.detailsChevronOpen : styles.detailsChevron}
                />
              </button>
              <div
                className={`${styles.detailsAccordionPanel} ${detailsOpen ? styles.detailsAccordionPanelOpen : ''}`}
                aria-hidden={!detailsOpen}
              >
                <div className={styles.detailsAccordionInner} {...(!detailsOpen ? { inert: true } : {})}>
                  <div className={styles.detailsBlock}>
                    <div className={styles.field}>
                      <span className={styles.fieldLabel} id="mk-quick-capture-day-label">
                        Fecha
                      </span>
                      <DateField
                        value={day}
                        max={todayIso}
                        todayIso={todayIso}
                        aria-labelledby="mk-quick-capture-day-label"
                        onChange={(iso) => {
                          setDay(iso);
                          setError(null);
                        }}
                      />
                    </div>

                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Duración en minutos (opcional)</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={1440}
                        className={styles.input}
                        placeholder="Ej. 30"
                        value={minutesText}
                        onChange={(event) => setMinutesText(event.target.value)}
                      />
                    </label>

                    {!activePlanAction && plans.length > 0 ? (
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Relacionar con un plan (opcional)</span>
                        <select
                          className={styles.select}
                          value={linkedPlanId}
                          onChange={(event) => setLinkedPlanId(event.target.value)}
                        >
                          <option value="">Ninguno</option>
                          {plans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}

                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Nota (opcional)</span>
                      <textarea
                        className={styles.textarea}
                        rows={2}
                        maxLength={activePlanAction ? 400 : 1500}
                        placeholder="Contexto breve si te ayuda a recordarlo."
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}