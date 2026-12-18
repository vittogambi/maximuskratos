'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Check, Plus, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { DAY_LABEL, DAY_SHORT } from '@/lib/life/model';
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

export function PlanWeekStrip({
  token,
  weekStart,
  todayIso,
  planFilterId,
  onSelectPlan,
  onClearPlan,
  onChanged,
}: {
  token: string;
  weekStart: string;
  todayIso: string;
  planFilterId: string | null;
  onSelectPlan: (planId: string) => void;
  onClearPlan: () => void;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<PlanPlacementsWeekDto | null>(null);
  const [calendarRecords, setCalendarRecords] = useState<CalendarPayload['records']>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editingAction, setEditingAction] = useState<PlanPlacementsActionDto | null>(null);
  const [newDay, setNewDay] = useState<number>(1);
  const [newStart, setNewStart] = useState<string>('18:30');

  const reload = useCallback(async () => {
    if (!token || !weekStart) return;
    setLoading(true);
    try {
      const [res, calendar] = await Promise.all([
        fetchPlanPlacements(token, weekStart, planFilterId),
        journeyCalendar(token, undefined, weekStart).catch(() => null),
      ]);
      setData(res);
      setCalendarRecords(calendar && calendar.weekStart === weekStart ? calendar.records : []);
    } finally {
      setLoading(false);
    }
  }, [token, weekStart, planFilterId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!data && !loading) return null;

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

  // Unfiltered mode: show subtle 1-tap plan filter chips if user has active plans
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
  const recordedOther = records.filter((r) => r.status !== 'DONE' && r.status !== 'PARTIAL').length;
  const unrecordedCount = Math.max(0, totalScheduled - doneCount - partialCount - recordedOther);
  const canRecordToday = todayIso >= weekStart && todayIso <= isoFromWeekday(weekStart, 7);
  const currentWeek = weekStart === mondayOf(todayIso);

  async function handleAddPlacement(action: PlanPlacementsActionDto) {
    if (!data || weekStart !== mondayOf(todayIso)) return;
    setFeedback(null);
    const current = data.placementsByActionId[action.actionId] ?? [];
    if (current.length >= action.occasionsPerWeek) {
      setFeedback('Esta acción ya tiene todas sus sesiones ubicadas.');
      return;
    }
    const sameSlot = current.some((slot) => slot.day === newDay && slot.time.kind === 'AT' && slot.time.start === newStart);
    if (sameSlot) {
      setFeedback('Esa sesión ya está ubicada.');
      return;
    }
    setBusyId(action.actionId);
    const next: PlanPlacement[] = [
      ...current,
      {
        id: `pl-${action.actionId.slice(0, 8)}-${Date.now().toString(36)}`,
        day: newDay,
        time: { kind: 'AT', start: newStart },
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
    setEditingAction(null);
    setFeedback(`Sesión ubicada el ${DAY_LABEL[newDay].toLowerCase()} a las ${newStart}.`);
    await reload();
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
      setFeedback(res.message ?? 'No pudimos quitar la ubicación.');
      return;
    }
    await reload();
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
      setFeedback(`Registraste «${briefActionTitle(action.title)}» como realizada hoy.`);
      await reload();
      onChanged?.();
    } catch {
      setFeedback('No pudimos guardar el registro. Inténtalo de nuevo.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className={styles.wrap} aria-label="Plan filtrado en Semana" data-testid="plan-week-strip">
      <div className={styles.filterRow}>
        <span className={styles.chip}>
          <span className={styles.chipText}>{activePlan ? activePlan.title : 'Plan'}</span>
          <button
            type="button"
            className={styles.chipClose}
            aria-label="Quitar filtro de plan"
            onClick={onClearPlan}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" className={styles.linkBtn} onClick={onClearPlan}>
            Ver todo
          </button>
          <Link href={`/semana/revision?planId=${encodeURIComponent(planFilterId)}&semana=${encodeURIComponent(weekStart)}`} className={styles.linkBtn}>
            Revisar plan
          </Link>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.progressHead}>
          <span>Acciones de la semana</span>
          {currentWeek ? <strong>{`${doneCount} de ${totalScheduled}`}</strong> : null}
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
        <p className={styles.meta}>
          {currentWeek
            ? `${doneCount} ${doneCount === 1 ? 'realizada' : 'realizadas'}${partialCount > 0 ? ` · ${partialCount} ${partialCount === 1 ? 'parcial' : 'parciales'}` : ''} · ${unrecordedCount} sin registro`
            : `${doneCount} ${doneCount === 1 ? 'realizada' : 'realizadas'}${partialCount > 0 ? ` · ${partialCount} ${partialCount === 1 ? 'parcial' : 'parciales'}` : ''}. Esta semana muestra los registros guardados.`}
        </p>

        {feedback ? (
          <p className={styles.meta} role="status" style={{ color: 'var(--color-success, #62c48c)' }}>
            {feedback}
          </p>
        ) : null}

        <ul className={styles.actionList}>
          {actions.map((action) => {
            const slots = data?.placementsByActionId[action.actionId] ?? [];
            const weekRecords = records.filter((r) => r.actionId === action.actionId);
            const done = weekRecords.filter((r) => r.status === 'DONE').length;
            const partial = weekRecords.filter((r) => r.status === 'PARTIAL').length;
            const skipped = weekRecords.filter((r) => r.status === 'SKIPPED').length;
            const weekDone = done >= action.occasionsPerWeek;
            const canPlace = slots.length < action.occasionsPerWeek;
            const unplaced = Math.max(0, action.occasionsPerWeek - slots.length);
            return (
              <li key={action.actionId} className={styles.actionItem} data-action-id={action.actionId}>
                <div className={styles.actionTop}>
                  <div>
                    <div className={styles.actionTitle}>{briefActionTitle(action.title)}</div>
                    <p className={styles.meta}>
                      {`${action.occasionsPerWeek} ${action.occasionsPerWeek === 1 ? 'vez' : 'veces'} por semana`}
                      {action.minutesPerOccasion ? ` · ${action.minutesPerOccasion} min` : ''}
                      {unplaced > 0 ? ` · ${unplaced} sin hora fija` : ''}
                      {partial > 0 ? ` · ${partial} ${partial === 1 ? 'parcial' : 'parciales'}` : ''}
                      {skipped > 0 ? ` · ${skipped} ${skipped === 1 ? 'no realizada' : 'no realizadas'}` : ''}
                    </p>
                  </div>
                  <span className={styles.meta} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {`${done}/${action.occasionsPerWeek}`}
                  </span>
                </div>

                {slots.length > 0 ? (
                  <div className={styles.slotList}>
                    {slots.map((slot) => (
                      <span key={slot.id} className={styles.slotPill}>
                        {slotLabel(slot)}
                        {currentWeek ? (
                        <button
                          type="button"
                          className={styles.chipClose}
                          aria-label={`Quitar horario ${slotLabel(slot)}`}
                          disabled={busyId === action.actionId}
                          onClick={() => void handleRemovePlacement(action, slot.id)}
                        >
                          <X size={12} aria-hidden="true" />
                        </button>
                        ) : null}
                      </span>
                    ))}
                  </div>
                ) : null}

                {currentWeek ? (
                <div className={styles.actionBtns}>
                  {weekDone ? (
                    <span className={styles.meta} style={{ color: 'var(--color-success)', fontWeight: 600 }}>
                      Realizada esta semana
                    </span>
                  ) : null}
                  {canPlace ? (
                    <Button
                      variant="secondary"
                      disabled={busyId === action.actionId}
                      onClick={() => {
                        setEditingAction(action);
                        setNewDay(1);
                        setNewStart('18:30');
                      }}
                    >
                      <Plus size={14} aria-hidden="true" />
                      {slots.length > 0 ? 'Añadir horario' : 'Programar una sesión'}
                    </Button>
                  ) : null}
                  {!weekDone && canRecordToday ? (
                    <Button
                      variant="ghost"
                      loading={busyId === action.actionId}
                      onClick={() => void handleQuickDone(action)}
                    >
                      <Check size={14} aria-hidden="true" />
                      Marcar como realizada hoy
                    </Button>
                  ) : null}
                </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <BottomSheet
        open={editingAction !== null}
        onOpenChange={(open) => {
          if (!open) setEditingAction(null);
        }}
        title={editingAction ? `Ubicar · ${editingAction.title}` : 'Ubicar sesión'}
        description="Elige un día y hora para esta semana. Tu rutina habitual no cambia."
        actions={
          <>
            <Button
              variant="primary"
              block
              loading={busyId !== null}
              onClick={() => editingAction && void handleAddPlacement(editingAction)}
            >
              Guardar en esta semana
            </Button>
            <Button variant="ghost" block onClick={() => setEditingAction(null)}>
              Cancelar
            </Button>
          </>
        }
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6, fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
            Día
            <select
              value={newDay}
              onChange={(e) => setNewDay(Number(e.target.value))}
              style={{
                minHeight: 44,
                padding: '8px 12px',
                borderRadius: 10,
                border: '1px solid rgba(244,240,232,0.14)',
                background: '#0c0d10',
                color: '#f3f1ed',
                fontSize: 16,
              }}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <option key={d} value={d}>{DAY_LABEL[d]}</option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
            Hora (24 h)
            <input
              type="time"
              value={newStart}
              onChange={(e) => setNewStart(e.target.value)}
              style={{
                minHeight: 44,
                padding: '8px 12px',
                borderRadius: 10,
                border: '1px solid rgba(244,240,232,0.14)',
                background: '#0c0d10',
                color: '#f3f1ed',
                fontSize: 16,
              }}
            />
          </label>
        </div>
      </BottomSheet>
    </section>
  );
}
