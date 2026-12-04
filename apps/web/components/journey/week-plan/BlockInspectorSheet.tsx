'use client';

import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { civilDayLabel } from '@/lib/dashboard-next';
import { formatDurationLabel } from '@/lib/calendar-clock';
import { categoryLabel, type TimelineBlock } from '@/lib/day-timeline';
import { friendlyNetworkError } from '@/lib/network-error';
import { daysSummary } from '@/lib/week-agenda';
import {
  WeekPlanStaleError,
  normalizePayload,
  saveWeekOrganization,
  type Commitment,
  type CommitmentException,
  type PlacementTime,
  type RestWindow,
  type WeekPlanWeekView,
} from '@/lib/week-plan-api';
import { getAccessToken } from '@/lib/auth-storage';
import styles from './BlockInspectorSheet.module.css';

const DAY_PILLS = [
  { num: 1, label: 'Lu' },
  { num: 2, label: 'Ma' },
  { num: 3, label: 'Mi' },
  { num: 4, label: 'Ju' },
  { num: 5, label: 'Vi' },
  { num: 6, label: 'Sá' },
  { num: 7, label: 'Do' },
] as const;

function isoWeekday(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

type EditScope = 'single_day' | 'pattern';
type SheetMode = 'inspect' | 'edit' | 'move_action';

type Props = {
  block: TimelineBlock | null;
  dayIso: string;
  weekClosed: boolean;
  weekPlanView: WeekPlanWeekView | null;
  onClose: () => void;
  onWeekUpdated: (next: WeekPlanWeekView) => void;
  onReloadWeek: () => void;
  onActionStatus?: (actionId: string, status: 'DONE' | 'SKIPPED' | 'NOT_APPLICABLE' | 'PENDING') => Promise<void> | void;
  onSaveActionNote?: (actionId: string, text: string) => Promise<boolean>;
};

export function BlockInspectorSheet({
  block,
  dayIso,
  weekClosed,
  weekPlanView,
  onClose,
  onWeekUpdated,
  onReloadWeek,
  onActionStatus,
  onSaveActionNote,
}: Props) {
  const [mode, setMode] = useState<SheetMode>('inspect');
  const [editScope, setEditScope] = useState<EditScope>('single_day');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<null | 'single_day' | 'pattern'>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState('');
  const initialSnapshotRef = useRef<string>('');

  // Editable form state (commitments, rest, spaces)
  const [label, setLabel] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [days, setDays] = useState<number[]>([]);
  const [targetDay, setTargetDay] = useState<number>(1);

  // Move / reschedule plan action placement state
  const [actionMoveDay, setActionMoveDay] = useState<number>(1);
  const [actionTimeMode, setActionTimeMode] = useState<'AT' | 'MOMENT' | 'ANY'>('AT');
  const [actionStart, setActionStart] = useState('09:00');
  const [actionMoment, setActionMoment] = useState<'MORNING' | 'AFTERNOON' | 'EVENING'>('MORNING');

  // Action note draft
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  const currentWeekday = dayIso ? isoWeekday(dayIso) : 1;
  const org = weekPlanView?.organization ?? null;
  const payload = org ? normalizePayload(org.payload) : null;
  const isPastWeek = Boolean(weekPlanView && weekPlanView.weekStart < weekPlanView.today && dayIso < weekPlanView.today && weekClosed);
  const canEditOrg = Boolean(org && !weekClosed && !isPastWeek);

  const matchedCommitment: Commitment | null =
    block && block.category === 'commitment' && payload?.commitments
      ? payload.commitments.find((c) => c.id === block.sourceId) ?? null
      : null;

  const matchedRest: RestWindow | null =
    block && block.category === 'rest' && payload?.rest?.status === 'ANSWERED'
      ? payload.rest.windows.find((w) => w.id === block.sourceId) ?? null
      : null;

  const matchedSpaceSlot: 'personal' | 'relationship' | null =
    block && (block.category === 'space_personal' || block.category === 'space_relational') && payload?.spaces
      ? payload.spaces.personal?.kind === 'RESERVED' && payload.spaces.personal.id === block.sourceId
        ? 'personal'
        : payload.spaces.relationship?.kind === 'RESERVED' && payload.spaces.relationship.id === block.sourceId
          ? 'relationship'
          : null
      : null;

  const isMultiDayCommitment = Boolean(matchedCommitment && matchedCommitment.days.length > 1);
  const existingException = matchedCommitment?.exceptions?.find((ex) => ex.day === currentWeekday) ?? null;

  const matchedActionAvailable = block?.planAction
    ? weekPlanView?.catalog?.available.find((item) => item.actionId === block.planAction!.id) ?? null
    : null;
  const canMoveActionPlacement = Boolean(canEditOrg && block?.planAction && matchedActionAvailable);

  const isDirectlyEditable = Boolean(canEditOrg && (matchedCommitment || matchedRest || matchedSpaceSlot));

  const initializedBlockIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!block) {
      initializedBlockIdRef.current = null;
      setMode('inspect');
      setConfirmDelete(null);
      setConfirmDiscard(false);
      setError('');
      setNoteSaved(false);
      return;
    }
    // Preserve form drafts across network errors or STALE_WEEK_PLAN (409) reloads
    if (initializedBlockIdRef.current === block.id) return;
    initializedBlockIdRef.current = block.id;
    setMode('inspect');
    setConfirmDelete(null);
    setConfirmDiscard(false);
    setError('');
    setNoteSaved(false);
    setTargetDay(currentWeekday);

    if (block.planAction) {
      setNoteDraft(block.planAction.note ?? '');
      setActionMoveDay(currentWeekday);
      if (block.start && /^\d{2}:\d{2}$/.test(block.start)) {
        setActionTimeMode('AT');
        setActionStart(block.start);
      } else if (block.moment) {
        setActionTimeMode('MOMENT');
        setActionMoment(block.moment);
      } else {
        setActionTimeMode('AT');
        setActionStart('09:00');
      }
    }

    if (matchedCommitment) {
      const ex = matchedCommitment.exceptions?.find((item) => item.day === currentWeekday);
      const effLabel = ex?.kind === 'OVERRIDE' && ex.label ? ex.label : matchedCommitment.label;
      const effTime = ex?.kind === 'OVERRIDE' && ex.time ? ex.time : matchedCommitment.time;
      setEditScope(matchedCommitment.days.length > 1 ? 'single_day' : 'pattern');
      setLabel(effLabel);
      setDays([...matchedCommitment.days]);
      const initS = effTime.kind === 'AT' ? effTime.start : '09:00';
      const initE = effTime.kind === 'AT' ? effTime.end : '10:00';
      if (effTime.kind === 'AT') {
        setStart(effTime.start);
        setEnd(effTime.end);
      }
      initialSnapshotRef.current = JSON.stringify({ label: effLabel, start: initS, end: initE, days: [...matchedCommitment.days], targetDay: currentWeekday });
    } else if (matchedRest) {
      setEditScope('pattern');
      setLabel('Descanso');
      setDays([...matchedRest.days]);
      setStart(matchedRest.sleep);
      setEnd(matchedRest.wake);
      initialSnapshotRef.current = JSON.stringify({ label: 'Descanso', start: matchedRest.sleep, end: matchedRest.wake, days: [...matchedRest.days], targetDay: currentWeekday });
    } else if (matchedSpaceSlot && payload?.spaces) {
      const slot = payload.spaces[matchedSpaceSlot];
      setEditScope('pattern');
      if (slot?.kind === 'RESERVED') {
        setLabel(slot.label);
        setDays([...slot.days]);
        const initS = slot.time.kind === 'AT' ? slot.time.start : '09:00';
        const initE = slot.time.kind === 'AT' ? slot.time.end : '10:00';
        if (slot.time.kind === 'AT') {
          setStart(slot.time.start);
          setEnd(slot.time.end);
        }
        initialSnapshotRef.current = JSON.stringify({ label: slot.label, start: initS, end: initE, days: [...slot.days], targetDay: currentWeekday });
      }
    }
  }, [block, currentWeekday, matchedCommitment, matchedRest, matchedSpaceSlot, payload?.spaces]);

  if (!block) return null;

  const toggleDay = (num: number) => {
    setDays((prev) => (prev.includes(num) ? prev.filter((d) => d !== num) : [...prev, num].sort((a, b) => a - b)));
  };

  const scopeDescription = (): string => {
    if (matchedCommitment) {
      if (editScope === 'single_day') {
        const dayName = civilDayLabel(dayIso) ?? dayIso;
        return targetDay !== currentWeekday
          ? `Solo mueve la ocurrencia de ${dayName} al día elegido. El resto del patrón (${daysSummary(matchedCommitment.days)}) se conserva intacto.`
          : `Solo ajusta ${dayName}. Los demás días de «${matchedCommitment.label}» (${daysSummary(matchedCommitment.days)}) no cambian.`;
      }
      return `Actualiza el patrón completo (${daysSummary(days.length ? days : matchedCommitment.days)}) de esta semana. Las semanas anteriores no cambian.`;
    }
    if (matchedRest) {
      return `Actualiza tu ventana de descanso en ${daysSummary(days.length ? days : matchedRest.days)} de esta semana.`;
    }
    if (matchedSpaceSlot) {
      return `Actualiza este espacio reservado en ${daysSummary(days.length ? days : [1])} de esta semana.`;
    }
    return '';
  };

  const handleSaveEdit = async () => {
    if (!org || !payload || !weekPlanView || saving) return;
    const token = getAccessToken();
    if (!token) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión para guardar.');
      return;
    }
    if (editScope === 'pattern' && days.length === 0) {
      setError('Elige al menos un día para conservar este bloque.');
      return;
    }
    if (!matchedRest && !label.trim()) {
      setError('Escribe un nombre para este bloque.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
      setError('Indica una hora de inicio y término válida (HH:MM).');
      return;
    }
    if (!matchedRest && start === end) {
      setError('La hora de término debe ser distinta de la de inicio.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      let nextView: WeekPlanWeekView;
      if (matchedCommitment) {
        let nextCommitments: Commitment[];
        if (editScope === 'single_day') {
          const prevExceptions = matchedCommitment.exceptions ?? [];
          let nextExceptions: CommitmentException[] = prevExceptions.filter(
            (ex) => ex.day !== currentWeekday && ex.day !== targetDay,
          );
          if (targetDay !== currentWeekday) {
            if (matchedCommitment.days.includes(currentWeekday)) {
              nextExceptions.push({ day: currentWeekday, kind: 'SKIP' });
            }
            nextExceptions.push({
              day: targetDay,
              kind: 'OVERRIDE',
              label: label.trim(),
              time: { kind: 'AT', start, end },
            });
          } else {
            nextExceptions.push({
              day: currentWeekday,
              kind: 'OVERRIDE',
              label: label.trim(),
              time: { kind: 'AT', start, end },
            });
          }
          nextExceptions = nextExceptions.sort((a, b) => a.day - b.day);
          nextCommitments = (payload.commitments ?? []).map((c) =>
            c.id === matchedCommitment.id
              ? { ...c, exceptions: nextExceptions }
              : c,
          );
        } else {
          // Pattern edit: preserve valid exceptions on other days
          const preservedExceptions = (matchedCommitment.exceptions ?? []).filter(
            (ex) => ex.kind === 'OVERRIDE' || days.includes(ex.day),
          );
          nextCommitments = (payload.commitments ?? []).map((c) =>
            c.id === matchedCommitment.id
              ? {
                  ...c,
                  label: label.trim(),
                  days,
                  time: matchedCommitment.time.kind === 'AT' ? { kind: 'AT' as const, start, end } : matchedCommitment.time,
                  ...(preservedExceptions.length > 0 ? { exceptions: preservedExceptions } : { exceptions: undefined }),
                }
              : c,
          );
        }
        nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
          expectedRevision: org.revision,
          commitments: nextCommitments,
        });
      } else if (matchedRest && payload.rest?.status === 'ANSWERED') {
        const nextWindows = payload.rest.windows.map((w) =>
          w.id === matchedRest.id ? { ...w, days, sleep: start, wake: end } : w,
        );
        nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
          expectedRevision: org.revision,
          rest: { status: 'ANSWERED', windows: nextWindows },
        });
      } else if (matchedSpaceSlot && payload.spaces) {
        const currentSlot = payload.spaces[matchedSpaceSlot];
        if (currentSlot?.kind !== 'RESERVED') return;
        const updatedSlot = {
          ...currentSlot,
          label: label.trim(),
          days,
          time: currentSlot.time.kind === 'AT' ? { kind: 'AT' as const, start, end } : currentSlot.time,
        };
        nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
          expectedRevision: org.revision,
          spaces: {
            ...payload.spaces,
            [matchedSpaceSlot]: updatedSlot,
          },
        });
      } else {
        return;
      }
      onWeekUpdated(nextView);
      setMode('inspect');
      onClose();
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setError('Esta semana cambió en otra pestaña. Actualizamos tu vista para no pisar cambios.');
        onReloadWeek();
      } else {
        setError(friendlyNetworkError(err, 'No se pudo guardar el ajuste. Inténtalo nuevamente.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateBlock = async () => {
    if (!org || !payload || !weekPlanView || !matchedCommitment || saving) return;
    const token = getAccessToken();
    if (!token) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const nextId = `c-dup-${Date.now().toString(36)}`;
      const duplicate: Commitment = {
        id: nextId,
        kind: matchedCommitment.kind,
        label: `${label.trim() || matchedCommitment.label} (copia)`.slice(0, 80),
        days: [targetDay],
        time: matchedCommitment.time.kind === 'AT' ? { kind: 'AT', start, end } : matchedCommitment.time,
      };
      const nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
        expectedRevision: org.revision,
        commitments: [...(payload.commitments ?? []), duplicate],
      });
      onWeekUpdated(nextView);
      onClose();
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setError('Esta semana cambió en otra pestaña. Actualizamos tu vista.');
        onReloadWeek();
      } else {
        setError(friendlyNetworkError(err, 'No se pudo duplicar el bloque.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBlock = async (scope: 'single_day' | 'pattern') => {
    if (!org || !payload || !weekPlanView || saving) return;
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      let nextView: WeekPlanWeekView;
      if (matchedCommitment) {
        if (scope === 'single_day' && isMultiDayCommitment) {
          const prevExceptions = (matchedCommitment.exceptions ?? []).filter((ex) => ex.day !== currentWeekday);
          const skipEx: CommitmentException = { day: currentWeekday, kind: 'SKIP' };
          const nextExceptions: CommitmentException[] = [...prevExceptions, skipEx].sort(
            (a, b) => a.day - b.day,
          );
          const nextCommitments = (payload.commitments ?? []).map((c) =>
            c.id === matchedCommitment.id ? { ...c, exceptions: nextExceptions } : c,
          );
          nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
            expectedRevision: org.revision,
            commitments: nextCommitments,
          });
        } else {
          const nextCommitments = (payload.commitments ?? []).filter((c) => c.id !== matchedCommitment.id);
          nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
            expectedRevision: org.revision,
            commitments: nextCommitments,
          });
        }
      } else if (matchedSpaceSlot && payload.spaces) {
        nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
          expectedRevision: org.revision,
          spaces: {
            ...payload.spaces,
            [matchedSpaceSlot]: { kind: 'NOT_NOW' },
          },
        });
      } else {
        return;
      }
      onWeekUpdated(nextView);
      onClose();
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setError('Esta semana cambió en otra pestaña. Actualizamos tu vista.');
        onReloadWeek();
      } else {
        setError(friendlyNetworkError(err, 'No se pudo quitar el bloque. Inténtalo nuevamente.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveActionMove = async () => {
    if (!org || !payload || !weekPlanView || !block.planAction || !matchedActionAvailable || saving) return;
    const token = getAccessToken();
    if (!token) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión.');
      return;
    }
    if (actionTimeMode === 'AT' && !/^\d{2}:\d{2}$/.test(actionStart)) {
      setError('Indica una hora de inicio válida (HH:MM).');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const nextTime: PlacementTime =
        actionTimeMode === 'AT'
          ? { kind: 'AT', start: actionStart }
          : actionTimeMode === 'MOMENT'
            ? { kind: 'MOMENT', moment: actionMoment }
            : { kind: 'ANY' };

      const actionId = block.planAction.id;
      const existingRefs = payload.references ?? [];
      const existingRef = existingRefs.find((r) => r.actionId === actionId);
      const schedule = matchedActionAvailable.schedule;
      const chosenDay =
        schedule.kind === 'FIXED' && !schedule.days.includes(actionMoveDay)
          ? currentWeekday
          : actionMoveDay;

      let nextReferences = [...existingRefs];
      if (existingRef) {
        const hasPlacementOnCurrent = existingRef.placements.some((p) => p.day === currentWeekday);
        const updatedPlacements = hasPlacementOnCurrent
          ? existingRef.placements.map((p) =>
              p.day === currentWeekday ? { ...p, day: chosenDay, time: nextTime } : p,
            )
          : [
              ...existingRef.placements.filter((p) => p.day !== chosenDay),
              { id: `pl-${Date.now().toString(36)}`, day: chosenDay, time: nextTime },
            ];
        nextReferences = existingRefs.map((r) =>
          r.actionId === actionId ? { ...r, placements: updatedPlacements } : r,
        );
      } else {
        nextReferences.push({
          actionId,
          contractDigest: matchedActionAvailable.contractDigest,
          placements: [{ id: `pl-${Date.now().toString(36)}`, day: chosenDay, time: nextTime }],
        });
      }

      const nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
        expectedRevision: org.revision,
        actions: { references: nextReferences },
      });
      onWeekUpdated(nextView);
      setMode('inspect');
      onClose();
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setError('Esta semana cambió en otra pestaña. Actualizamos tu vista para no pisar cambios.');
        onReloadWeek();
      } else {
        setError(friendlyNetworkError(err, 'No se pudo reprogramar la colocación de esta acción.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNote = async () => {
    if (!block.planAction || !onSaveActionNote || noteSaving) return;
    setNoteSaving(true);
    setNoteSaved(false);
    try {
      const ok = await onSaveActionNote(block.planAction.id, noteDraft);
      if (ok) setNoteSaved(true);
    } finally {
      setNoteSaving(false);
    }
  };

  const obstacles = payload?.obstacles ?? [];
  const planHref = block.planAction?.planId ? `/planes/${block.planAction.planId}` : '/planes';
  const isActionFixedSchedule = matchedActionAvailable?.schedule.kind === 'FIXED';

  const isEditDirty =
    mode === 'edit' &&
    Boolean(initialSnapshotRef.current) &&
    JSON.stringify({ label, start, end, days, targetDay }) !== initialSnapshotRef.current;

  const requestCancelEdit = () => {
    if (isEditDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    setMode('inspect');
    setConfirmDelete(null);
    setError('');
  };

  return (
    <BottomSheet
      open={Boolean(block)}
      onOpenChange={(open) => {
        if (!open) {
          if (isEditDirty && !confirmDiscard) {
            setConfirmDiscard(true);
            return;
          }
          onClose();
        }
      }}
      title={
        mode === 'edit'
          ? `Editar ${categoryLabel(block.category).toLowerCase()}`
          : mode === 'move_action'
            ? 'Reprogramar colocación'
            : block.label
      }
      description={
        mode !== 'inspect'
          ? undefined
          : `${civilDayLabel(dayIso) ?? dayIso}${block.start && block.end ? `, ${block.start} a ${block.end}` : ', horario flexible'}${block.durationMin ? ` (${formatDurationLabel(block.durationMin)})` : ''}`
      }
      actions={
        mode === 'edit' ? (
          <>
            <Button
              variant="primary"
              size="lg"
              loading={saving}
              loadingLabel="Guardando…"
              onClick={() => void handleSaveEdit()}
            >
              Guardar cambio
            </Button>
            <Button
              variant="ghost"
              disabled={saving}
              onClick={requestCancelEdit}
            >
              {confirmDiscard ? 'Descartar cambios' : 'Cancelar'}
            </Button>
          </>
        ) : mode === 'move_action' ? (
          <>
            <Button
              variant="primary"
              size="lg"
              loading={saving}
              loadingLabel="Guardando…"
              onClick={() => void handleSaveActionMove()}
            >
              Guardar horario
            </Button>
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setMode('inspect');
                setError('');
              }}
            >
              Cancelar
            </Button>
          </>
        ) : (
          <>
            {isDirectlyEditable ? (
              <Button variant="primary" size="lg" onClick={() => setMode('edit')}>
                Editar o mover
              </Button>
            ) : null}
            {canMoveActionPlacement ? (
              <Button variant="secondary" size="lg" onClick={() => setMode('move_action')}>
                Reprogramar horario
              </Button>
            ) : null}
            {!isDirectlyEditable && weekPlanView?.organization && !weekClosed && block.category !== 'action' && block.category !== 'review' ? (
              <ButtonLink variant="secondary" href={`/semana/ajustar?semana=${weekPlanView.weekStart}`}>
                Abrir editor semanal
              </ButtonLink>
            ) : null}
            {block.category === 'review' && weekPlanView ? (
              <ButtonLink variant="primary" size="lg" href={`/semana/organizacion?semana=${weekPlanView.weekStart}`}>
                Abrir revisión semanal
              </ButtonLink>
            ) : null}
            <Button variant="ghost" onClick={onClose}>
              Cerrar
            </Button>
          </>
        )
      }
    >
      <div className={styles.body}>
        {error ? <p className={styles.errorBox} role="alert">{error}</p> : null}
        {confirmDiscard ? (
          <p className={styles.scopeNotice} role="status">
            Tienes cambios sin guardar. Pulsa «Descartar cambios» para salir sin guardar o continúa editando.
          </p>
        ) : null}

        {mode === 'edit' ? (
          <div className={styles.form}>
            {isMultiDayCommitment ? (
              <div className={styles.field}>
                <span className={styles.label}>Alcance del cambio</span>
                <div className={styles.scopeToggle} role="group" aria-label="Alcance del cambio">
                  <button
                    type="button"
                    className={`${styles.scopeBtn} ${editScope === 'single_day' ? styles.scopeBtnActive : ''}`}
                    aria-pressed={editScope === 'single_day'}
                    onClick={() => setEditScope('single_day')}
                  >
                    Solo este día
                  </button>
                  <button
                    type="button"
                    className={`${styles.scopeBtn} ${editScope === 'pattern' ? styles.scopeBtnActive : ''}`}
                    aria-pressed={editScope === 'pattern'}
                    onClick={() => setEditScope('pattern')}
                  >
                    Patrón semanal
                  </button>
                </div>
              </div>
            ) : null}

            {!matchedRest ? (
              <label className={styles.field}>
                <span className={styles.label}>Nombre</span>
                <input
                  type="text"
                  className={styles.input}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  disabled={saving}
                />
              </label>
            ) : null}

            {(matchedCommitment?.time.kind === 'AT' || matchedRest || (matchedSpaceSlot && payload?.spaces?.[matchedSpaceSlot]?.kind === 'RESERVED' && payload.spaces[matchedSpaceSlot].time.kind === 'AT')) ? (
              <div className={styles.timeGrid}>
                <label className={styles.field}>
                  <span className={styles.label}>{matchedRest ? 'Dormir' : 'Inicio'}</span>
                  <input
                    type="time"
                    className={styles.input}
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                    disabled={saving}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.label}>{matchedRest ? 'Despertar' : 'Término'}</span>
                  <input
                    type="time"
                    className={styles.input}
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                    disabled={saving}
                  />
                </label>
              </div>
            ) : null}

            {matchedCommitment && editScope === 'single_day' ? (
              <div className={styles.field}>
                <span className={styles.label}>Día para esta ocurrencia</span>
                <div className={styles.dayPills} role="group" aria-label="Día destino de esta ocurrencia">
                  {DAY_PILLS.map((pill) => {
                    const active = targetDay === pill.num;
                    return (
                      <button
                        key={pill.num}
                        type="button"
                        className={`${styles.dayPill} ${active ? styles.dayPillActive : ''}`}
                        aria-pressed={active}
                        disabled={saving}
                        onClick={() => setTargetDay(pill.num)}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className={styles.field}>
                <span className={styles.label}>Días de esta semana</span>
                <div className={styles.dayPills} role="group" aria-label="Días del bloque">
                  {DAY_PILLS.map((pill) => {
                    const active = days.includes(pill.num);
                    return (
                      <button
                        key={pill.num}
                        type="button"
                        className={`${styles.dayPill} ${active ? styles.dayPillActive : ''}`}
                        aria-pressed={active}
                        disabled={saving}
                        onClick={() => toggleDay(pill.num)}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <p className={styles.scopeNotice}>{scopeDescription()}</p>

            {matchedCommitment ? (
              <div className={styles.secondaryActions}>
                <Button
                  variant="ghost"
                  disabled={saving}
                  onClick={() => void handleDuplicateBlock()}
                >
                  Duplicar como bloque nuevo
                </Button>
              </div>
            ) : null}

            {matchedCommitment || matchedSpaceSlot ? (
              <div className={styles.dangerRow}>
                {!confirmDelete ? (
                  <div className={styles.secondaryActions}>
                    {isMultiDayCommitment ? (
                      <Button
                        variant="ghost"
                        disabled={saving}
                        onClick={() => setConfirmDelete('single_day')}
                      >
                        Quitar solo este día
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      disabled={saving}
                      onClick={() => setConfirmDelete('pattern')}
                    >
                      {isMultiDayCommitment ? 'Quitar patrón de la semana' : 'Quitar de esta semana'}
                    </Button>
                  </div>
                ) : (
                  <>
                    <p className={styles.scopeNotice}>
                      {confirmDelete === 'single_day'
                        ? `Se quitará «${block.label}» solo de ${civilDayLabel(dayIso) ?? dayIso}. Los demás días se mantienen.`
                        : `Se quitará «${block.label}» de todos sus días en esta semana.`}
                    </p>
                    <div className={styles.secondaryActions}>
                      <Button
                        variant="danger"
                        loading={saving}
                        loadingLabel="Quitando…"
                        onClick={() => void handleDeleteBlock(confirmDelete)}
                      >
                        Confirmar eliminación
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={saving}
                        onClick={() => setConfirmDelete(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        ) : mode === 'move_action' && block.planAction ? (
          <div className={styles.form}>
            <p className={styles.scopeNotice}>
              Esto mueve solo la colocación de «{block.label}» en tu agenda de esta semana. No cambia la frecuencia, el criterio ni tus registros previos del plan.
            </p>
            {block.planAction.status === 'DONE' || block.planAction.status === 'SKIPPED' ? (
              <p className={styles.inlineHint}>
                Esta ocasión ya tiene estado registrado ({block.planAction.status === 'DONE' ? 'Hecha' : 'Omitida'}). Cambiar su horario visual no borra ni duplica el registro.
              </p>
            ) : null}

            {!isActionFixedSchedule ? (
              <div className={styles.field}>
                <span className={styles.label}>Día en esta semana</span>
                <div className={styles.dayPills} role="group" aria-label="Día para colocar la acción">
                  {DAY_PILLS.map((pill) => {
                    const active = actionMoveDay === pill.num;
                    return (
                      <button
                        key={pill.num}
                        type="button"
                        className={`${styles.dayPill} ${active ? styles.dayPillActive : ''}`}
                        aria-pressed={active}
                        disabled={saving}
                        onClick={() => setActionMoveDay(pill.num)}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className={styles.inlineHint}>
                Esta acción tiene día fijo en su plan. Puedes cambiar su hora o momento aquí, o ajustar los días desde Planes.
              </p>
            )}

            <div className={styles.field}>
              <span className={styles.label}>Tipo de horario</span>
              <div className={styles.scopeToggle} role="group" aria-label="Tipo de horario">
                <button
                  type="button"
                  className={`${styles.scopeBtn} ${actionTimeMode === 'AT' ? styles.scopeBtnActive : ''}`}
                  aria-pressed={actionTimeMode === 'AT'}
                  onClick={() => setActionTimeMode('AT')}
                >
                  Hora exacta
                </button>
                <button
                  type="button"
                  className={`${styles.scopeBtn} ${actionTimeMode !== 'AT' ? styles.scopeBtnActive : ''}`}
                  aria-pressed={actionTimeMode !== 'AT'}
                  onClick={() => setActionTimeMode('MOMENT')}
                >
                  Flexible
                </button>
              </div>
            </div>

            {actionTimeMode === 'AT' ? (
              <label className={styles.field}>
                <span className={styles.label}>Hora de inicio</span>
                <input
                  type="time"
                  className={styles.input}
                  value={actionStart}
                  onChange={(e) => setActionStart(e.target.value)}
                  disabled={saving}
                />
              </label>
            ) : (
              <label className={styles.field}>
                <span className={styles.label}>Momento del día</span>
                <select
                  className={styles.input}
                  value={actionMoment}
                  onChange={(e) => setActionMoment(e.target.value as 'MORNING' | 'AFTERNOON' | 'EVENING')}
                  disabled={saving}
                >
                  <option value="MORNING">Mañana</option>
                  <option value="AFTERNOON">Tarde</option>
                  <option value="EVENING">Noche</option>
                </select>
              </label>
            )}
          </div>
        ) : (
          <>
            <div className={styles.metaRow}>
              <span className={styles.pill}>{categoryLabel(block.category)}</span>
              {existingException?.kind === 'OVERRIDE' ? (
                <span className={styles.pill}>Ajuste puntual</span>
              ) : null}
              {block.fromPreviousDay ? <span className={styles.timeText}>Continúa desde la noche anterior</span> : null}
              {block.continuesNextDay ? <span className={styles.timeText}>Sigue al día siguiente</span> : null}
              {matchedCommitment ? (
                <span className={styles.timeText}>Patrón: {daysSummary(matchedCommitment.days)}</span>
              ) : null}
            </div>

            {block.overlapWith?.length ? (
              <p className={styles.scopeNotice}>
                Se cruza con {block.overlapWith.join(', ')}. Puedes ajustar solo este día o el patrón completo aquí.
              </p>
            ) : null}

            {weekClosed ? (
              <p className={styles.scopeNotice}>
                Esta semana histórica ya está cerrada y no se puede editar.
              </p>
            ) : null}

            {block.planAction ? (
              <>
                {block.planAction.planTitle ? (
                  <div className={styles.infoBlock}>
                    <p className={styles.infoLabel}>Plan vinculado</p>
                    <p className={styles.infoCopy}>{block.planAction.planTitle}</p>
                  </div>
                ) : null}
                {block.planAction.doneWhen ? (
                  <div className={styles.infoBlock}>
                    <p className={styles.infoLabel}>Cómo sabrás que la has completado</p>
                    <p className={styles.editorialCopy}>{block.planAction.doneWhen}</p>
                  </div>
                ) : null}
                {block.planAction.minimumVersion ? (
                  <div className={styles.infoBlock}>
                    <p className={styles.infoLabel}>Alternativa mínima si el día se complica</p>
                    <p className={styles.infoCopy}>{block.planAction.minimumVersion}</p>
                  </div>
                ) : null}

                {!block.planAction.readOnly && onActionStatus ? (
                  <div className={styles.actionFooter}>
                    <span className={styles.label}>Estado de hoy</span>
                    <div className={styles.statusGroup} role="group" aria-label="Estado de la acción">
                      {([
                        ['DONE', 'Hecha'],
                        ['PENDING', 'Sin registrar'],
                        ['SKIPPED', 'Omitida'],
                        ['NOT_APPLICABLE', 'No aplica'],
                      ] as const).map(([code, text]) => (
                        <Button
                          key={code}
                          variant={block.planAction?.status === code || (code === 'PENDING' && !block.planAction?.status) ? 'secondary' : 'ghost'}
                          aria-pressed={block.planAction?.status === code || (code === 'PENDING' && !block.planAction?.status)}
                          disabled={block.planAction?.busy}
                          onClick={() => void onActionStatus(block.planAction!.id, code)}
                        >
                          {text}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : block.planAction.disabledReason ? (
                  <p className={styles.timeText}>{block.planAction.disabledReason}</p>
                ) : null}

                {!block.planAction.readOnly && onSaveActionNote ? (
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="mk-inspector-action-note">
                      Nota de esta ocasión
                    </label>
                    <textarea
                      id="mk-inspector-action-note"
                      className={styles.textarea}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      disabled={noteSaving}
                      placeholder="Anota algo útil sobre cómo resultó…"
                    />
                    <Button
                      variant="secondary"
                      loading={noteSaving}
                      loadingLabel="Guardando…"
                      onClick={() => void handleSaveNote()}
                    >
                      {noteSaved ? 'Nota guardada' : 'Guardar nota'}
                    </Button>
                  </div>
                ) : null}

                <ButtonLink variant="ghost" href={planHref}>
                  Ver plan, criterio o frecuencia
                </ButtonLink>
              </>
            ) : null}

            {!block.planAction && obstacles.length > 0 && block.category !== 'rest' ? (
              <div className={styles.infoBlock}>
                <p className={styles.infoLabel}>Alternativas previstas ante imprevistos</p>
                {obstacles.map((ob) => (
                  <p key={ob.id} className={styles.infoCopy}>
                    <strong>{ob.obstacle}</strong>
                    {ob.alternative ? `: ${ob.alternative}` : ''}
                  </p>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </BottomSheet>
  );
}
