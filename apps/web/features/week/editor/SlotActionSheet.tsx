'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Clock, Plus } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ChoiceToggle } from '@/components/ui/ChoiceControl';
import { TextField } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectionList, SelectionRow } from '@/components/ui/SelectionRow';
import { type SlotSelection } from '@/components/time/ActionSlotPicker';
import { STATUS_COLOR } from '@/components/time/calendar-colors';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { SlotTimeChange } from '@/features/week/editor/SlotTimeChange';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { DAY_LABEL } from '@/lib/life/model';
import { isoFromWeekday, longCivilDay } from '@/lib/life/life-week';
import { clockAfter, type WeekSession } from '@/lib/life/life-overlay';
import { formatMinutes } from '@/lib/life/time';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import type { PlanPlacementsActionDto } from '@/lib/plan-placements-api';
import {
  groupEquivalentSessions,
  matchesQuery,
  pickOccurrenceForSlot,
  sessionOpenForSlot,
  sortBySpanishName,
  type OccurrenceLogRef,
} from '@/features/week/editor/slot-sessions';
import styles from './SlotActionSheet.module.css';

export type SlotTarget = {
  day: number;
  minute: number;
  start: string;
  durationMinutes: number;
};

export type SlotOverlapNotice = {
  kind: 'allowed' | 'conflict';
  names: string[];
  rangeLabel: string;
};

export type SlotSheetResume = {
  mode: 'schedule' | 'record';
  query: string;
};

type SheetView = 'list' | 'schedule' | 'recordSession' | 'recordForm' | 'plan' | 'changeTime' | 'discard';

function clockMinutes(start: string): number {
  const [hours, minutes] = start.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return hours * 60 + minutes;
}

function slotInterval(target: SlotTarget): string {
  const clock = clockAfter(target.start, target.durationMinutes);
  const range = clock ? `${target.start}–${clock.end}` : target.start;
  return `${range} · ${formatMinutes(target.durationMinutes)}`;
}

function sessionInterval(session: WeekSession, target: SlotTarget): string {
  const clock = clockAfter(target.start, session.minutes);
  if (!clock) return target.start;
  return `${target.start}–${clock.end}${clock.spansNextDay ? ' (+1 día)' : ''}`;
}

function targetRange(target: SlotTarget): string {
  const clock = clockAfter(target.start, target.durationMinutes);
  if (!clock) return target.start;
  return `${target.start}–${clock.end}${clock.spansNextDay ? ' (+1 día)' : ''}`;
}

function sameTarget(a: SlotTarget, b: SlotTarget): boolean {
  return a.day === b.day && a.start === b.start;
}

function parseMinutes(raw: string): number | null {
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value < 1 || value > 1440) return null;
  return value;
}

export function SlotActionSheet({
  slotTarget,
  canRecord,
  preferRecord = false,
  preparing = false,
  canScheduleWeek = true,
  freeSessions,
  weekLogs = [],
  schedulablePlanActions,
  planTerritoriesByPlanId = {},
  missingDurationPlanCount,
  weekStart,
  todayIso,
  finalFocus,
  resume = null,
  selectedPlanAction,
  selectedPlanPick,
  planBusy,
  planError,
  logBusy,
  logError,
  sessionBusy = false,
  sessionError = null,
  overlapFor,
  blockReasonFor,
  onClose,
  onConfirmFreeSession,
  onPickPlanAction,
  onPlanPickChange,
  onConfirmPlanAction,
  onBackFromPlanAction,
  onSaveQuickLog,
  onAddToRoutine,
}: {
  slotTarget: SlotTarget | null;
  canRecord: boolean;
  preferRecord?: boolean;
  preparing?: boolean;
  canScheduleWeek?: boolean;
  freeSessions: WeekSession[];
  weekLogs?: OccurrenceLogRef[];
  schedulablePlanActions: PlanPlacementsActionDto[];
  planTerritoriesByPlanId?: Record<string, string | null>;
  missingDurationPlanCount: number;
  weekStart: string;
  todayIso: string;
  finalFocus?: RefObject<HTMLElement | null>;
  resume?: SlotSheetResume | null;
  selectedPlanAction: PlanPlacementsActionDto | null;
  selectedPlanPick: SlotSelection;
  planBusy: boolean;
  planError: string | null;
  logBusy: boolean;
  logError: string | null;
  sessionBusy?: boolean;
  sessionError?: string | null;
  overlapFor?: (session: WeekSession, target: SlotTarget) => SlotOverlapNotice | null;
  blockReasonFor?: (session: WeekSession, target: SlotTarget) => string | null;
  onClose: () => void;
  onConfirmFreeSession: (
    session: WeekSession,
    target: SlotTarget,
    opts: { record?: 'DONE' | 'PARTIAL' | 'SKIPPED'; actualMinutes?: number | null; acceptConflict?: boolean },
  ) => void;
  onPickPlanAction: (action: PlanPlacementsActionDto, target: SlotTarget) => void;
  onPlanPickChange: (pick: SlotSelection) => void;
  onConfirmPlanAction: () => void;
  onBackFromPlanAction: () => void;
  onSaveQuickLog: (input: { title: string; status: 'DONE' | 'PARTIAL' | 'SKIPPED'; actualMinutes: number | null; target: SlotTarget }) => void;
  onAddToRoutine: (context: SlotSheetResume) => void;
}) {
  const [mode, setMode] = useState<'schedule' | 'record'>('schedule');
  const [view, setView] = useState<SheetView>('list');
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<'DONE' | 'PARTIAL' | 'SKIPPED'>('DONE');
  const [localError, setLocalError] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<WeekSession | null>(null);
  const [sessionMark, setSessionMark] = useState<'DONE' | 'PARTIAL' | 'SKIPPED'>('DONE');
  const [minutesText, setMinutesText] = useState('60');
  const [effectiveTarget, setEffectiveTarget] = useState<SlotTarget | null>(null);
  const [changePick, setChangePick] = useState<SlotSelection>(null);
  const [returnView, setReturnView] = useState<SheetView>('list');
  const contentRef = useRef<HTMLDivElement | null>(null);
  const listScrollRef = useRef(0);

  useEffect(() => {
    if (!slotTarget) return;
    const nextMode = resume?.mode ?? (canRecord && preferRecord ? 'record' : canRecord && !canScheduleWeek ? 'record' : 'schedule');
    setMode(nextMode === 'record' && canRecord ? 'record' : 'schedule');
    setView('list');
    setQuery(resume?.query ?? '');
    setTitle('');
    setStatus('DONE');
    setLocalError(null);
    setSelectedSession(null);
    setSessionMark('DONE');
    setMinutesText(String(slotTarget.durationMinutes || 60));
    setEffectiveTarget(slotTarget);
    setChangePick({ day: slotTarget.day, start: slotTarget.start });
    setReturnView('list');
    listScrollRef.current = 0;
  }, [slotTarget, canRecord, preferRecord, canScheduleWeek, resume]);

  useEffect(() => {
    if (selectedPlanAction) setView('plan');
  }, [selectedPlanAction]);

  const busy = planBusy || logBusy || sessionBusy;
  const target = effectiveTarget ?? slotTarget;
  const slotIso = target && weekStart ? isoFromWeekday(weekStart, target.day) : '';
  const canSchedule = Boolean(canScheduleWeek && slotIso && todayIso && slotIso >= todayIso);
  const canRecordDay = Boolean(todayIso && slotIso && slotIso <= todayIso);
  const isPast = Boolean(slotIso && todayIso && slotIso < todayIso);
  const bothModes = canRecordDay && canSchedule;
  const overlap = selectedSession && target && overlapFor ? overlapFor(selectedSession, target) : null;
  const blockReason = selectedSession && target && blockReasonFor ? blockReasonFor(selectedSession, target) : null;
  const missingDuration = Boolean(selectedSession && selectedSession.minutes < 1);

  const sessionGroups = useMemo(() => {
    const eligible = freeSessions.filter(
      (session) =>
        session.day === null &&
        session.status !== 'CANCELLED' &&
        sessionOpenForSlot(session, slotIso, weekLogs),
    );
    return groupEquivalentSessions(eligible).filter((group) => matchesQuery(group[0]?.name ?? '', query));
  }, [freeSessions, query, slotIso, weekLogs]);

  const planActions = useMemo(
    () =>
      sortBySpanishName(
        schedulablePlanActions
          .map((action) => ({ ...action, name: briefActionTitle(action.title) }))
          .filter((action) => matchesQuery(action.name, query)),
      ),
    [schedulablePlanActions, query],
  );

  const selectableCount =
    sessionGroups.length + (mode === 'schedule' && canSchedule ? planActions.length : 0) + (mode === 'record' && canRecordDay ? 1 : 0);
  const showSearch = selectableCount >= 6 || query.length > 0;

  const dirty =
    Boolean(title.trim()) ||
    Boolean(slotTarget && target && !sameTarget(slotTarget, target)) ||
    Boolean(
      selectedPlanAction &&
        slotTarget &&
        selectedPlanPick &&
        (selectedPlanPick.day !== slotTarget.day || selectedPlanPick.start !== slotTarget.start),
    );

  const rememberListScroll = () => {
    if (contentRef.current) listScrollRef.current = contentRef.current.scrollTop;
  };

  const restoreListScroll = () => {
    window.requestAnimationFrame(() => {
      if (contentRef.current) contentRef.current.scrollTop = listScrollRef.current;
    });
  };

  const goList = () => {
    setView('list');
    setSelectedSession(null);
    setLocalError(null);
    if (selectedPlanAction) onBackFromPlanAction();
    restoreListScroll();
  };

  const requestClose = () => {
    if (busy) return;
    if (dirty && view !== 'discard') {
      setReturnView(view);
      setView('discard');
      return;
    }
    onClose();
  };

  const submitLog = () => {
    if (busy) return;
    const clean = title.trim();
    if (!clean) {
      setLocalError('Escribe el nombre de la actividad.');
      return;
    }
    setLocalError(null);
    if (!target || !canRecordDay) return;
    const actualMinutes = status === 'SKIPPED' ? null : parseMinutes(minutesText);
    if (status !== 'SKIPPED' && actualMinutes == null) {
      setLocalError('Indica la duración real en minutos.');
      return;
    }
    onSaveQuickLog({ title: clean, status, actualMinutes, target });
  };

  const openSession = (group: WeekSession[]) => {
    const session = pickOccurrenceForSlot(group, slotIso, weekLogs);
    if (!session) return;
    rememberListScroll();
    setSelectedSession(session);
    setSessionMark('DONE');
    setMinutesText(String(session.minutes > 0 ? session.minutes : target?.durationMinutes || 60));
    setView(mode === 'record' && canRecordDay ? 'recordSession' : 'schedule');
  };

  const confirmSession = () => {
    if (!selectedSession || !target || busy) return;
    const record = view === 'recordSession' ? sessionMark : undefined;
    const actualMinutes = record && record !== 'SKIPPED' ? parseMinutes(minutesText) : null;
    if (record && record !== 'SKIPPED' && actualMinutes == null) {
      setLocalError('Indica la duración real en minutos.');
      return;
    }
    onConfirmFreeSession(selectedSession, target, {
      record,
      actualMinutes,
      acceptConflict: overlap?.kind === 'conflict' ? true : undefined,
    });
  };

  const applyChangedTime = () => {
    if (!changePick || !target) return;
    const next: SlotTarget = {
      day: changePick.day,
      start: changePick.start,
      minute: clockMinutes(changePick.start),
      durationMinutes: selectedSession?.minutes ?? selectedPlanAction?.minutesPerOccasion ?? target.durationMinutes,
    };
    setEffectiveTarget(next);
    if (selectedPlanAction) onPlanPickChange(changePick);
    const nextIso = weekStart ? isoFromWeekday(weekStart, next.day) : '';
    if (nextIso && todayIso && nextIso < todayIso) {
      setMode('record');
      setView(returnView === 'schedule' ? 'recordSession' : returnView === 'changeTime' ? 'list' : returnView);
      return;
    }
    if (nextIso && todayIso && nextIso > todayIso) {
      setMode('schedule');
      setView(returnView === 'recordSession' || returnView === 'recordForm' ? 'schedule' : returnView === 'changeTime' ? 'list' : returnView);
      return;
    }
    setView(returnView === 'changeTime' ? 'list' : returnView);
  };

  const civilTitle = slotIso ? longCivilDay(slotIso) : slotTarget ? DAY_LABEL[slotTarget.day] : '';
  const listTitle = bothModes ? civilTitle : canRecordDay && !canSchedule ? 'Registrar actividad' : 'Agendar sesión';
  const listDescription = slotTarget ? slotInterval(slotTarget) : undefined;

  const sheetTitle =
    view === 'discard'
      ? 'Descartar cambios'
      : view === 'changeTime'
        ? 'Cambiar horario'
        : view === 'recordForm'
          ? 'Registrar otra actividad'
          : selectedPlanAction && view === 'plan'
            ? briefActionTitle(selectedPlanAction.title)
            : selectedSession && (view === 'schedule' || view === 'recordSession')
              ? selectedSession.name
              : listTitle;

  const sheetDescription =
    view === 'list'
      ? listDescription
      : view === 'schedule' || view === 'recordSession'
        ? civilTitle
        : view === 'recordForm' || view === 'plan'
          ? listDescription
          : view === 'changeTime'
            ? `${selectedSession?.name ?? (selectedPlanAction ? briefActionTitle(selectedPlanAction.title) : 'Actividad')} · ${formatMinutes(selectedSession?.minutes ?? selectedPlanAction?.minutesPerOccasion ?? target?.durationMinutes ?? 0)}`
            : undefined;

  const showBack = view !== 'list' && view !== 'discard';

  const onBack = () => {
    if (busy) return;
    if (view === 'changeTime') {
      setView(returnView);
      return;
    }
    goList();
  };

  const sessionCta =
    view === 'recordSession'
      ? isPast
        ? 'Guardar registro'
        : 'Agendar y registrar'
      : overlap?.kind === 'conflict' && canSchedule
        ? 'Agendar de todas formas'
        : 'Agendar sesión';

  const actions =
    view === 'discard' ? (
      <>
        <Button variant="danger" block disabled={busy} onClick={onClose}>
          Descartar cambios
        </Button>
        <Button variant="ghost" block disabled={busy} onClick={() => setView(returnView)}>
          Seguir editando
        </Button>
      </>
    ) : view === 'schedule' || view === 'recordSession' ? (
      <Button
        variant="primary"
        block
        loading={sessionBusy}
        disabled={busy || Boolean(blockReason) || missingDuration || (view === 'schedule' && (preparing || !canSchedule))}
        onClick={confirmSession}
      >
        {sessionCta}
      </Button>
    ) : view === 'recordForm' ? (
      <Button variant="primary" block loading={logBusy} disabled={busy} onClick={submitLog}>
        Guardar registro
      </Button>
    ) : view === 'plan' ? (
      <Button variant="primary" block loading={planBusy} disabled={busy} onClick={onConfirmPlanAction}>
        Confirmar horario
      </Button>
    ) : view === 'changeTime' ? (
      <Button variant="primary" block disabled={busy || !changePick} onClick={applyChangedTime}>
        Usar este horario
      </Button>
    ) : undefined;

  return (
    <BottomSheet
      open={slotTarget !== null}
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
      finalFocus={finalFocus}
      title={sheetTitle}
      description={sheetDescription}
      onBack={showBack ? onBack : undefined}
      contentRef={contentRef}
      actions={actions}
    >
      {slotTarget && target ? (
        <div className={styles.wrap}>
          {view === 'discard' ? (
            <p className={styles.note}>Hay cambios sin guardar. Si cierras ahora, se pierden.</p>
          ) : null}

          {view === 'list' ? (
            <>
              {bothModes ? (
                <SegmentedControl
                  label="Qué hacer"
                  hideLabel
                  value={mode}
                  onChange={(value) => setMode(value === 'record' ? 'record' : 'schedule')}
                  options={[
                    { value: 'schedule', label: 'Agendar' },
                    { value: 'record', label: 'Registrar' },
                  ]}
                />
              ) : null}

              {showSearch ? (
                <TextField
                  label="Buscar"
                  hideLabel
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar"
                />
              ) : null}

              {preparing && canSchedule && mode === 'schedule' ? (
                <p className={styles.note} role="status">
                  Preparando esta semana para poder agendar.
                </p>
              ) : null}

              {mode === 'schedule' && canSchedule && planActions.length > 0 ? (
                <div className={styles.section}>
                  <p className={styles.sectionLabel}>Acciones de tus planes</p>
                  <SelectionList label="Acciones de tus planes">
                    {planActions.map((action) => {
                      const identity = territoryIdentity(planTerritoriesByPlanId[action.planId] ?? null);
                      return (
                      <SelectionRow
                        key={action.actionId}
                        title={action.name}
                        description={action.minutesPerOccasion ? formatMinutes(action.minutesPerOccasion) : undefined}
                        icon={
                          <span
                            className={styles.typeIcon}
                            style={{
                              background: `color-mix(in srgb, ${identity.color} 16%, transparent)`,
                              color: identity.color,
                            }}
                          >
                            <MkIcon concept={identity.concept} size={16} />
                          </span>
                        }
                        navigate
                        disabled={busy}
                        onSelect={() => {
                          rememberListScroll();
                          onPickPlanAction(action, target);
                          setView('plan');
                        }}
                      />
                    );
                    })}
                  </SelectionList>
                </div>
              ) : null}

              {sessionGroups.length > 0 && (mode === 'schedule' ? canSchedule || canRecordDay : canRecordDay) ? (
                <div className={styles.section}>
                  <p className={styles.sectionLabel}>Sesiones sin horario</p>
                  <SelectionList label="Sesiones sin horario">
                    {sessionGroups.map((group) => {
                      const first = group[0];
                      const countLabel = group.length > 1 ? `${group.length} sesiones` : null;
                      return (
                        <SelectionRow
                          key={first.id}
                          title={first.name}
                          description={countLabel ? `${formatMinutes(first.minutes)} · ${countLabel}` : formatMinutes(first.minutes)}
                          icon={
                            <span
                              className={styles.typeIcon}
                              style={{
                                background: `color-mix(in srgb, ${typeColor(first.type)} 16%, transparent)`,
                                color: typeColor(first.type),
                              }}
                            >
                              <TypeMark type={first.type} size={16} />
                            </span>
                          }
                          navigate
                          disabled={busy}
                          onSelect={() => openSession(group)}
                        />
                      );
                    })}
                  </SelectionList>
                </div>
              ) : null}

              {mode === 'record' && canRecordDay ? (
                <div className={styles.section}>
                  <SelectionList label="Otras opciones de registro">
                    <SelectionRow
                      title="Registrar otra actividad"
                      navigate
                      disabled={busy}
                      onSelect={() => {
                        rememberListScroll();
                        setMinutesText(String(target?.durationMinutes || 60));
                        setView('recordForm');
                      }}
                    />
                  </SelectionList>
                </div>
              ) : null}

              {mode === 'schedule' && canSchedule && !preparing && sessionGroups.length === 0 && planActions.length === 0 ? (
                <p className={styles.empty}>No hay sesiones ni acciones pendientes de horario.</p>
              ) : null}

              {mode === 'schedule' && canSchedule && missingDurationPlanCount > 0 ? (
                <p className={styles.note}>
                  Hay acciones de plan sin duración. Ábrelas en Planes para indicar cuánto duran.
                </p>
              ) : null}

              {mode === 'schedule' && canSchedule ? (
                <SelectionList label="Rutina">
                  <SelectionRow
                    title="Añadir a mi rutina"
                    icon={<Plus size={18} aria-hidden="true" />}
                    navigate
                    disabled={busy}
                    onSelect={() => onAddToRoutine({ mode, query })}
                  />
                </SelectionList>
              ) : null}
            </>
          ) : null}

          {view === 'schedule' || view === 'recordSession' ? (
            <div className={styles.section}>
              <div className={styles.when}>
                <p className={styles.whenTime}>{selectedSession ? sessionInterval(selectedSession, target) : target.start}</p>
                <p className={styles.whenMeta}>{selectedSession ? formatMinutes(selectedSession.minutes) : formatMinutes(target.durationMinutes)}</p>
              </div>
              {canSchedule || canRecordDay ? (
                <SelectionList label="Horario">
                  <SelectionRow
                    title="Cambiar horario"
                    icon={<Clock size={18} aria-hidden="true" />}
                    navigate
                    disabled={busy}
                    onSelect={() => {
                      setReturnView(view);
                      setChangePick({ day: target.day, start: target.start });
                      setView('changeTime');
                    }}
                  />
                </SelectionList>
              ) : null}
              {selectedSession && target.durationMinutes < selectedSession.minutes ? (
                <p className={styles.note}>
                  Esta sesión dura {formatMinutes(selectedSession.minutes)} y el hueco dura {formatMinutes(slotTarget.durationMinutes)}.
                </p>
              ) : null}
              {view === 'recordSession' && canRecordDay ? (
                <>
                  <div className={styles.statusGrid} role="group" aria-label="Estado de la sesión">
                    <ChoiceToggle
                      className={styles.statusDone}
                      selected={sessionMark === 'DONE'}
                      onSelect={() => setSessionMark('DONE')}
                      title="Realizada"
                      icon={<span style={{ color: STATUS_COLOR.done }}>✓</span>}
                      disabled={busy}
                    />
                    <ChoiceToggle
                      className={styles.statusPartial}
                      selected={sessionMark === 'PARTIAL'}
                      onSelect={() => setSessionMark('PARTIAL')}
                      title="Parcial"
                      icon={<span style={{ color: STATUS_COLOR.partial }}>◐</span>}
                      disabled={busy}
                    />
                    <ChoiceToggle
                      className={`${styles.statusSkip} ${styles.statusSkipWide}`}
                      selected={sessionMark === 'SKIPPED'}
                      onSelect={() => setSessionMark('SKIPPED')}
                      title="No realizada"
                      icon={<span style={{ color: STATUS_COLOR.skipped }}>−</span>}
                      disabled={busy}
                    />
                  </div>
                  {sessionMark !== 'SKIPPED' ? (
                    <TextField
                      label="Duración real"
                      inputMode="numeric"
                      value={minutesText}
                      disabled={busy}
                      hint={selectedSession ? `Tiempo programado: ${formatMinutes(selectedSession.minutes)}` : undefined}
                      onChange={(event) => {
                        setMinutesText(event.target.value.replace(/[^\d]/g, ''));
                        if (localError) setLocalError(null);
                      }}
                    />
                  ) : null}
                </>
              ) : null}
              {preparing && view === 'schedule' ? (
                <p className={styles.note} role="status">
                  Preparando esta semana para poder agendar.
                </p>
              ) : null}
              {blockReason ? <p className={styles.error} role="alert">{blockReason}</p> : null}
              {missingDuration ? (
                <p className={styles.error} role="alert">
                  Esta sesión no tiene duración. Indícala en la rutina antes de ponerle hora.
                </p>
              ) : null}
              {overlap ? (
                <p className={overlap.kind === 'conflict' ? styles.error : styles.note} role="alert">
                  {overlap.kind === 'conflict'
                    ? `Coincide con ${overlap.names.join(' y ')} de ${overlap.rangeLabel}. Esa coincidencia no está autorizada en tu rutina.`
                    : `Coincide con ${overlap.names.join(' y ')} de ${overlap.rangeLabel}. El horario ocupado cuenta esos minutos una sola vez.`}
                </p>
              ) : null}
              {localError || sessionError ? <p className={styles.error} role="alert">{localError ?? sessionError}</p> : null}
            </div>
          ) : null}

          {view === 'recordForm' ? (
            <div className={styles.section}>
              <div className={styles.when}>
                <p className={styles.whenTime}>{target ? targetRange(target) : ''}</p>
                <p className={styles.whenMeta}>{target ? formatMinutes(target.durationMinutes) : ''}</p>
              </div>
              <SelectionList label="Horario">
                <SelectionRow
                  title="Cambiar horario"
                  icon={<Clock size={18} aria-hidden="true" />}
                  navigate
                  disabled={busy}
                  onSelect={() => {
                    setReturnView('recordForm');
                    setChangePick({ day: target.day, start: target.start });
                    setView('changeTime');
                  }}
                />
              </SelectionList>
              <TextField
                label="Actividad"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (localError) setLocalError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    submitLog();
                  }
                }}
                placeholder="Caminar, lectura, orden"
                autoFocus
                error={localError ?? logError}
              />
              <div className={styles.statusGrid} role="group" aria-label="Estado">
                <ChoiceToggle
                  className={styles.statusDone}
                  selected={status === 'DONE'}
                  onSelect={() => setStatus('DONE')}
                  title="Realizada"
                  icon={<span style={{ color: STATUS_COLOR.done }}>✓</span>}
                  disabled={busy}
                />
                <ChoiceToggle
                  className={styles.statusPartial}
                  selected={status === 'PARTIAL'}
                  onSelect={() => setStatus('PARTIAL')}
                  title="Parcial"
                  icon={<span style={{ color: STATUS_COLOR.partial }}>◐</span>}
                  disabled={busy}
                />
                <ChoiceToggle
                  className={`${styles.statusSkip} ${styles.statusSkipWide}`}
                  selected={status === 'SKIPPED'}
                  onSelect={() => setStatus('SKIPPED')}
                  title="No realizada"
                  icon={<span style={{ color: STATUS_COLOR.skipped }}>−</span>}
                  disabled={busy}
                />
              </div>
              {status !== 'SKIPPED' ? (
                <TextField
                  label="Duración real"
                  inputMode="numeric"
                  value={minutesText}
                  disabled={busy}
                  hint={target ? `Tiempo programado: ${formatMinutes(target.durationMinutes)}` : undefined}
                  onChange={(event) => {
                    setMinutesText(event.target.value.replace(/[^\d]/g, ''));
                    if (localError) setLocalError(null);
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {view === 'plan' && selectedPlanAction ? (
            <div className={styles.section}>
              <div className={styles.when}>
                <p className={styles.whenTime}>
                  {selectedPlanAction.minutesPerOccasion
                    ? sessionInterval(
                        {
                          id: selectedPlanAction.actionId,
                          activityId: selectedPlanAction.actionId,
                          name: briefActionTitle(selectedPlanAction.title),
                          type: 'other',
                          minutes: selectedPlanAction.minutesPerOccasion,
                          day: target.day,
                          iso: slotIso,
                          start: target.start,
                          end: null,
                          spansNextDay: false,
                          revision: 0,
                          shield: null,
                          status: 'PLANNED',
                        },
                        target,
                      )
                    : target.start}
                </p>
                <p className={styles.whenMeta}>
                  {selectedPlanAction.minutesPerOccasion
                    ? formatMinutes(selectedPlanAction.minutesPerOccasion)
                    : 'Sin duración'}
                </p>
              </div>
              <SelectionList label="Horario">
                <SelectionRow
                  title="Cambiar horario"
                  icon={<Clock size={18} aria-hidden="true" />}
                  navigate
                  disabled={busy}
                  onSelect={() => {
                    setReturnView('plan');
                    setChangePick(selectedPlanPick ?? { day: target.day, start: target.start });
                    setView('changeTime');
                  }}
                />
              </SelectionList>
              {planError ? <p className={styles.error} role="alert">{planError}</p> : null}
            </div>
          ) : null}

          {view === 'changeTime' ? (
            <SlotTimeChange
              weekStart={weekStart}
              todayIso={todayIso}
              day={changePick?.day ?? target.day}
              start={changePick?.start ?? target.start}
              durationMinutes={selectedSession?.minutes ?? selectedPlanAction?.minutesPerOccasion ?? target.durationMinutes}
              allowPastDays={mode === 'record' || isPast}
              onChange={setChangePick}
            />
          ) : null}
        </div>
      ) : null}
    </BottomSheet>
  );
}
