'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Calendar, Check, ChevronDown, ChevronUp, Clock, Plus, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ActionSlotPicker, type SlotSelection } from '@/components/time/ActionSlotPicker';
import { DAY_LABEL, DAY_SHORT, type Activity } from '@/lib/life/model';
import { journeyCalendar, saveRecord, type CalendarPayload } from '@/lib/journey-api';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { isoFromWeekday, mondayOf } from '@/lib/life/life-week';
import { creationOccurrenceKey, expectedRevisionOf, occurrenceKeyOf, recordsForDay } from '@/features/week/records/record-identity';
import {
  fetchPlanPlacements,
  savePlanPlacements,
  type PlanPlacement,
  type PlanPlacementsActionDto,
  type PlanPlacementsWeekDto,
} from '@/lib/plan-placements-api';
import styles from './PlanWeekStrip.module.css';

function slotLabel(slot: PlanPlacement): string {
  const day = DAY_SHORT[slot.day] ?? `D${slot.day}`;
  if (slot.time.kind === 'AT') return `${day} ${slot.time.start}`;
  if (slot.time.kind === 'MOMENT') {
    const m = slot.time.moment === 'MORNING' ? 'mañana' : slot.time.moment === 'AFTERNOON' ? 'tarde' : 'noche';
    return `${day} (${m})`;
  }
  return `${day} (flexible)`;
}

type EditingTarget = {
  action: PlanPlacementsActionDto;
  placementId: string | null;
};

export function PlanWeekStrip({
  token,
  weekStart,
  todayIso,
  activities = [],
  planFilterId,
  onSelectPlan,
  onClearPlan,
  onChanged,
  sharedPlacements,
  sharedLoading,
  onReloadPlacements,
}: {
  token: string;
  weekStart: string;
  todayIso: string;
  activities?: Activity[];
  planFilterId: string | null;
  onSelectPlan: (planId: string) => void;
  onClearPlan: () => void;
  onChanged?: () => void;
  sharedPlacements?: PlanPlacementsWeekDto | null;
  sharedLoading?: boolean;
  onReloadPlacements?: () => void;
}) {
  const [localData, setLocalData] = useState<PlanPlacementsWeekDto | null>(null);
  const data = sharedPlacements !== undefined ? sharedPlacements : localData;
  const [calendarRecords, setCalendarRecords] = useState<CalendarPayload['records']>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState<EditingTarget | null>(null);
  const [slotValue, setSlotValue] = useState<SlotSelection>(null);

  const usesShared = sharedPlacements !== undefined;
  const reload = useCallback(async () => {
    if (!token || !weekStart) return;
    setLoading(true);
    try {
      const calendar = await journeyCalendar(token, undefined, weekStart).catch(() => null);
      if (!usesShared) {
        const res = await fetchPlanPlacements(token, weekStart, planFilterId);
        setLocalData(res);
      }
      setCalendarRecords(calendar && calendar.weekStart === weekStart ? calendar.records : []);
    } finally {
      setLoading(false);
    }
  }, [token, weekStart, planFilterId, usesShared]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const refreshAfterWrite = useCallback(async () => {
    if (onReloadPlacements) onReloadPlacements();
    await reload();
  }, [onReloadPlacements, reload]);

  const otherPlacements = useMemo(() => {
    if (!data || !editing) return [];
    const list: Array<{ day: number; start: string; durationMinutes?: number; label?: string }> = [];
    for (const action of data.actions) {
      const slots = data.placementsByActionId[action.actionId] ?? [];
      for (const slot of slots) {
        if (editing.placementId && slot.id === editing.placementId) continue;
        if (slot.time.kind !== 'AT') continue;
        list.push({
          day: slot.day,
          start: slot.time.start,
          durationMinutes: action.minutesPerOccasion ?? undefined,
          label: briefActionTitle(action.title),
        });
      }
    }
    return list;
  }, [data, editing]);

  if (!data && !(sharedLoading ?? loading)) return null;

  if (planFilterId && data?.planNotFound) {
    return (
      <section className={styles.wrap} aria-label="Plan no encontrado" data-testid="plan-filter-not-found">
        <div className={styles.errorCard} role="alert">
          <strong>No encontramos ese plan en esta cuenta.</strong>
          <p className={styles.meta}>
            Puede que pertenezca a otra cuenta o haya sido eliminado. Tu calendario sigue disponible.
          </p>
          <Button variant="secondary" onClick={onClearPlan}>
            Ver toda mi semana
          </Button>
        </div>
      </section>
    );
  }

  if (!planFilterId) {
    const activePlans = data?.plans ?? [];
    if (activePlans.length === 0) return null;
    return (
      <section className={styles.wrap} aria-label="Filtrar por plan activo">
        <div className={styles.planBar}>
          {activePlans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              className={styles.planChipIdle}
              onClick={() => onSelectPlan(plan.id)}
            >
              <Calendar size={13} aria-hidden="true" />
              <span>{plan.title.length > 32 ? `${plan.title.slice(0, 32)}…` : plan.title}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const activePlan = data?.plans[0] ?? null;
  const actions = data?.actions ?? [];
  const records = data?.records ?? [];
  const totalScheduled = actions.reduce((sum, a) => sum + Math.max(1, a.occasionsPerWeek), 0);
  const doneCount = records.filter((r) => r.status === 'DONE').length;
  const partialCount = records.filter((r) => r.status === 'PARTIAL').length;
  const canRecordToday = todayIso >= weekStart && todayIso <= isoFromWeekday(weekStart, 7);
  const currentWeek = weekStart === mondayOf(todayIso);
  const visibleActions = expanded || actions.length <= 1 ? actions : actions.slice(0, 1);

  function openAddSlot(action: PlanPlacementsActionDto) {
    setEditing({ action, placementId: null });
    setSlotValue(null);
  }

  function openEditSlot(action: PlanPlacementsActionDto, slot: PlanPlacement) {
    setEditing({ action, placementId: slot.id });
    setSlotValue(slot.time.kind === 'AT' ? { day: slot.day, start: slot.time.start } : null);
  }

  async function handleSaveSlot() {
    if (!data || !editing || weekStart !== mondayOf(todayIso)) return;
    const { action, placementId } = editing;
    if (!action.minutesPerOccasion || action.minutesPerOccasion < 1) {
      setFeedback('Esta acción no tiene una duración definida. Ábrela en el plan para indicarla antes de agendar.');
      return;
    }
    setFeedback(null);
    const current = data.placementsByActionId[action.actionId] ?? [];

    if (!slotValue) {
      if (placementId) {
        await handleRemovePlacement(action, placementId);
      }
      setEditing(null);
      return;
    }

    const base = placementId ? current.filter((p) => p.id !== placementId) : current;
    if (!placementId && base.length >= action.occasionsPerWeek) {
      setFeedback('Esta acción ya tiene todas sus sesiones ubicadas.');
      return;
    }
    const duplicate = base.some(
      (slot) => slot.day === slotValue.day && slot.time.kind === 'AT' && slot.time.start === slotValue.start,
    );
    if (duplicate) {
      setFeedback('Ya tienes esa sesión en ese mismo horario.');
      return;
    }

    setBusyId(action.actionId);
    const next: PlanPlacement[] = [
      ...base,
      {
        id: placementId ?? `pl-${action.actionId.slice(0, 8)}-${Date.now().toString(36)}`,
        day: slotValue.day,
        time: { kind: 'AT', start: slotValue.start },
      },
    ];
    const res = await savePlanPlacements(token, weekStart, {
      actionId: action.actionId,
      placements: next,
      expectedRevision: data.revision,
    });
    setBusyId(null);
    if (!res.ok) {
      setFeedback(res.message ?? 'No pudimos guardar el horario.');
      return;
    }
    setEditing(null);
    setFeedback(`Sesión agendada para ${DAY_LABEL[slotValue.day].toLowerCase()} a las ${slotValue.start}.`);
    await refreshAfterWrite();
    onChanged?.();
  }

  async function handleRemovePlacement(action: PlanPlacementsActionDto, placementId: string) {
    if (!data) return;
    setBusyId(action.actionId);
    setFeedback(null);
    const current = data.placementsByActionId[action.actionId] ?? [];
    const next = current.filter((p) => p.id !== placementId);
    const res = await savePlanPlacements(token, weekStart, {
      actionId: action.actionId,
      placements: next,
      expectedRevision: data.revision,
    });
    setBusyId(null);
    if (!res.ok) {
      setFeedback(res.message ?? 'No pudimos quitar el horario.');
      return;
    }
    setEditing(null);
    setFeedback('Horario quitado. La acción queda flexible para esta semana.');
    await refreshAfterWrite();
    onChanged?.();
  }

  async function handleQuickDone(action: PlanPlacementsActionDto) {
    if (!canRecordToday || weekStart !== mondayOf(todayIso)) return;
    setBusyId(action.actionId);
    setFeedback(null);
    try {
      const existingToday = recordsForDay(calendarRecords, action.actionId, todayIso);
      const pending = existingToday.find((row) => row.status === 'PENDING');
      const recorded = existingToday.filter((row) => row.status !== 'PENDING');
      const flexible = action.occasionsPerWeek > 1;
      if (recorded.length > 0 && (!flexible || recorded.length >= action.occasionsPerWeek)) {
        setFeedback('Ya registraste esta acción hoy.');
        return;
      }
      const target = pending ?? null;
      const occurrenceKey = target
        ? occurrenceKeyOf(target)
        : creationOccurrenceKey(todayIso, existingToday.map((row) => occurrenceKeyOf(row)));
      await saveRecord(token, {
        actionId: action.actionId,
        day: todayIso,
        occurrenceKey,
        status: 'DONE',
        expectedRevision: expectedRevisionOf(target),
      });
      setFeedback(`Registraste «${briefActionTitle(action.title)}» como realizada.`);
      await refreshAfterWrite();
      onChanged?.();
    } catch {
      setFeedback('No pudimos guardar el registro. Inténtalo de nuevo.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className={styles.wrap} aria-label="Plan activo en Semana" data-testid="plan-week-strip">
      <div className={styles.card}>
        <div className={styles.headerRow}>
          <div className={styles.titleGroup}>
            <p className={styles.planTitle}>{activePlan ? activePlan.title : 'Plan activo'}</p>
            {currentWeek ? (
              <span className={styles.progressBadge}>{`${doneCount} de ${totalScheduled}`}</span>
            ) : null}
          </div>
          <div className={styles.headerActions}>
            <Link
              href={`/planes/${encodeURIComponent(planFilterId)}`}
              className={styles.linkBtn}
            >
              Ver plan
            </Link>
            <button
              type="button"
              className={styles.closeBtn}
              aria-label="Quitar filtro de plan"
              onClick={onClearPlan}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {currentWeek && totalScheduled > 0 ? (
          <div className={styles.progressBar} aria-hidden="true">
            {Array.from({ length: Math.min(totalScheduled, 12) }).map((_, idx) => (
              <i
                key={idx}
                className={`${styles.seg} ${
                  idx < doneCount ? styles.segDone : idx < doneCount + partialCount ? styles.segPartial : ''
                }`}
              />
            ))}
          </div>
        ) : null}

        {feedback ? (
          <p className={styles.feedback} role="status">
            {feedback}
          </p>
        ) : null}

        <ul className={styles.actionList}>
          {visibleActions.map((action) => {
            const slots = data?.placementsByActionId[action.actionId] ?? [];
            const weekRecords = records.filter((r) => r.actionId === action.actionId);
            const done = weekRecords.filter((r) => r.status === 'DONE').length;
            const weekDone = done >= action.occasionsPerWeek;
            const canPlace = slots.length < action.occasionsPerWeek;
            const hasSlotToday =
              slots.length === 0 || slots.some((s) => isoFromWeekday(weekStart, s.day) === todayIso);

            return (
              <li key={action.actionId} className={styles.actionItem} data-action-id={action.actionId}>
                <div className={styles.actionInfo}>
                  <span className={styles.actionTitle}>{briefActionTitle(action.title)}</span>
                  <p className={styles.meta}>
                    {`${action.occasionsPerWeek} ${action.occasionsPerWeek === 1 ? 'vez' : 'veces'}/sem`}
                    {action.minutesPerOccasion ? ` · ${action.minutesPerOccasion} min` : ''}
                  </p>
                </div>

                <div className={styles.actionControls}>
                  {slots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      className={styles.slotBtn}
                      disabled={!currentWeek || busyId === action.actionId}
                      aria-label={`Cambiar horario ${slotLabel(slot)}`}
                      onClick={() => openEditSlot(action, slot)}
                    >
                      <Clock size={13} aria-hidden="true" />
                      <span>{slotLabel(slot)}</span>
                    </button>
                  ))}

                  {currentWeek && canPlace ? (
                    <Button
                      variant="secondary"
                      disabled={busyId === action.actionId}
                      onClick={() => {
                        if (!action.minutesPerOccasion || action.minutesPerOccasion < 1) {
                          setFeedback('Esta acción no tiene una duración definida. Ábrela en el plan para indicarla antes de agendar.');
                          return;
                        }
                        openAddSlot(action);
                      }}
                    >
                      <Plus size={14} aria-hidden="true" />
                      <span>{slots.length > 0 ? 'Añadir horario' : 'Agendar'}</span>
                    </Button>
                  ) : null}

                  {currentWeek && weekDone ? (
                    <span className={styles.doneBadge}>
                      <Check size={14} aria-hidden="true" />
                      <span>Realizada</span>
                    </span>
                  ) : currentWeek && canRecordToday ? (
                    <Button
                      variant="ghost"
                      loading={busyId === action.actionId}
                      onClick={() => void handleQuickDone(action)}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>{hasSlotToday ? 'Registrar hoy' : 'Registrar'}</span>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        {actions.length > 1 ? (
          <button
            type="button"
            className={styles.expandBtn}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            <span>{expanded ? 'Mostrar menos' : `Ver todas las acciones (${actions.length})`}</span>
          </button>
        ) : null}
      </div>

      <BottomSheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title={
          editing
            ? editing.placementId
              ? 'Cambiar horario'
              : 'Agendar sesión'
            : 'Agendar sesión'
        }
        description="Elige un día y hora para esta semana. Tu rutina habitual no cambia."
        actions={
          <>
            <Button
              variant="primary"
              block
              loading={busyId !== null}
              onClick={() => void handleSaveSlot()}
            >
              Confirmar horario
            </Button>
            {editing?.placementId ? (
              <Button
                variant="danger"
                block
                disabled={busyId !== null}
                onClick={() =>
                  editing.placementId && void handleRemovePlacement(editing.action, editing.placementId)
                }
              >
                Quitar horario
              </Button>
            ) : null}
            <Button variant="ghost" block onClick={() => setEditing(null)}>
              Cancelar
            </Button>
          </>
        }
      >
        {editing ? (
          <ActionSlotPicker
            key={`${editing.action.actionId}-${editing.placementId ?? 'new'}`}
            activityName={briefActionTitle(editing.action.title)}
            durationMinutes={editing.action.minutesPerOccasion}
            activities={activities}
            weekStart={weekStart}
            todayIso={todayIso}
            existingPlacements={otherPlacements}
            value={slotValue}
            onChange={setSlotValue}
            allowFlexible={Boolean(editing.placementId)}
          />
        ) : null}
      </BottomSheet>
    </section>
  );
}
