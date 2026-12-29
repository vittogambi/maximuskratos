'use client';

import { useEffect, useState } from 'react';
import { Check, Clock, Contrast, Minus, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { SelectionList, SelectionRow } from '@/components/ui/SelectionRow';
import { SlotTimeChange } from '@/features/week/editor/SlotTimeChange';
import { isoFromWeekday } from '@/lib/life/life-week';
import { formatMinutes } from '@/lib/life/time';
import styles from './SessionGlanceSheet.module.css';

type GlanceView = 'main' | 'time' | 'title' | 'delete';

function futureScheduleWarning(status: string): string | null {
  if (status === 'Realizada' || status === 'No realizada' || status === 'Parcial' || status === 'No correspondía') {
    return `La sesión pasará de “${status}” a “Programada”.`;
  }
  return null;
}

function parseRecordMinutes(raw: string): number | null {
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value < 1 || value > 1440) return null;
  return value;
}

export function SessionGlanceSheet({
  open,
  title,
  when,
  status,
  canRecord,
  canEdit = true,
  canDelete = false,
  deleteLabel = 'Eliminar registro',
  deleteKeepLabel = 'Conservar registro',
  deleteNote,
  busy,
  error = null,
  logMove = null,
  titleEdit = null,
  recordMinutes = null,
  onDone,
  onPartial,
  onSkip,
  onEdit,
  onDelete,
  onClose,
}: {
  open: boolean;
  title: string;
  when: string;
  status: string;
  canRecord: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  deleteLabel?: string;
  deleteKeepLabel?: string;
  deleteNote?: string;
  busy: boolean;
  error?: string | null;
  logMove?: {
    weekStart: string;
    todayIso: string;
    day: number;
    start: string;
    durationMinutes: number;
    allowFutureDays?: boolean;
    onSave: (next: { day: number; start: string }) => void;
  } | null;
  titleEdit?: {
    value: string;
    onSave: (title: string) => void;
  } | null;
  recordMinutes?: {
    plannedMinutes: number;
    actualMinutes: number | null;
  } | null;
  onDone: (actualMinutes: number) => void;
  onPartial: (actualMinutes: number) => void;
  onSkip: () => void;
  onEdit: () => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const isDone = status === 'Realizada';
  const isSkipped = status === 'No realizada';
  const isPartial = status === 'Parcial';
  const badgeClass = isDone
    ? styles.badgeDone
    : isPartial
      ? styles.badgePartial
      : isSkipped
        ? styles.badgeSkipped
        : styles.badgeNeutral;
  const plannedMinutes = recordMinutes?.plannedMinutes && recordMinutes.plannedMinutes > 0 ? recordMinutes.plannedMinutes : 60;
  const initialMinutes = recordMinutes?.actualMinutes && recordMinutes.actualMinutes > 0 ? recordMinutes.actualMinutes : plannedMinutes;
  const [view, setView] = useState<GlanceView>('main');
  const [pick, setPick] = useState({ day: logMove?.day ?? 1, start: logMove?.start ?? '12:00' });
  const [draftTitle, setDraftTitle] = useState(titleEdit?.value ?? title);
  const [minutesText, setMinutesText] = useState(String(initialMinutes));
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setView('main');
    setPick({ day: logMove?.day ?? 1, start: logMove?.start ?? '12:00' });
    setDraftTitle(titleEdit?.value ?? title);
    setMinutesText(String(initialMinutes));
    setLocalError(null);
  }, [open, title, logMove?.day, logMove?.start, titleEdit?.value, initialMinutes]);

  const sheetTitle =
    view === 'time' ? 'Cambiar horario' : view === 'title' ? 'Cambiar nombre' : view === 'delete' ? deleteLabel : title;
  const sheetDescription =
    view === 'main'
      ? when || undefined
      : view === 'time' && logMove
        ? `${title} · ${formatMinutes(logMove.durationMinutes)}`
        : undefined;
  const shownError = localError ?? error;
  const pickIso = logMove ? isoFromWeekday(logMove.weekStart, pick.day) : '';
  const schedulingFuture = Boolean(logMove?.allowFutureDays && pickIso && logMove.todayIso && pickIso > logMove.todayIso);
  const scheduleWarning = schedulingFuture ? futureScheduleWarning(status) : null;
  const timeUnchanged = Boolean(logMove && pick.day === logMove.day && pick.start === logMove.start);
  const showDuration = Boolean(canRecord && recordMinutes);

  function recordedMinutes(): number | null {
    if (!recordMinutes) return plannedMinutes;
    const parsed = parseRecordMinutes(minutesText);
    if (parsed == null) {
      setLocalError('Indica la duración real en minutos.');
      return null;
    }
    setLocalError(null);
    return parsed;
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
      title={sheetTitle}
      description={sheetDescription}
      onBack={
        view === 'main'
          ? undefined
          : () => {
              if (!busy) {
                setView('main');
                setLocalError(null);
              }
            }
      }
      actions={
        view === 'time' && logMove ? (
          <Button
            variant="primary"
            block
            loading={busy}
            disabled={busy || timeUnchanged}
            onClick={() => logMove.onSave(pick)}
          >
            {schedulingFuture ? 'Agendar sesión' : 'Guardar horario'}
          </Button>
        ) : view === 'title' && titleEdit ? (
          <Button
            variant="primary"
            block
            loading={busy}
            disabled={busy}
            onClick={() => {
              const clean = draftTitle.trim();
              if (!clean) {
                setLocalError('Escribe el nombre de la actividad.');
                return;
              }
              titleEdit.onSave(clean);
            }}
          >
            Guardar nombre
          </Button>
        ) : view === 'delete' ? (
          <>
            <Button variant="danger" block loading={busy} disabled={busy} onClick={onDelete}>
              {deleteLabel}
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={() => setView('main')}>
              {deleteKeepLabel}
            </Button>
          </>
        ) : canEdit && !logMove ? (
          <Button variant="secondary" block disabled={busy} onClick={onEdit}>
            <Clock size={16} aria-hidden="true" />
            Cambiar horario
          </Button>
        ) : undefined
      }
    >
      <div className={styles.wrap}>
        {view === 'main' ? (
          <>
            <p className={`${styles.badge} ${badgeClass}`}>
              {isDone ? <Check size={14} aria-hidden="true" /> : null}
              {isPartial ? <Contrast size={14} aria-hidden="true" /> : null}
              {isSkipped ? <Minus size={14} aria-hidden="true" /> : null}
              {status}
            </p>

            {canRecord ? (
              <div className={styles.recordGrid}>
                <Button
                  variant="secondary"
                  block
                  disabled={busy}
                  aria-pressed={isDone}
                  className={isDone ? styles.markDoneOn : styles.markDone}
                  onClick={() => {
                    const minutes = recordedMinutes();
                    if (minutes == null) return;
                    onDone(minutes);
                  }}
                >
                  <Check size={16} aria-hidden="true" />
                  Realizada
                </Button>
                <Button
                  variant="secondary"
                  block
                  disabled={busy}
                  aria-pressed={isPartial}
                  className={isPartial ? styles.markPartialOn : styles.markPartial}
                  onClick={() => {
                    const minutes = recordedMinutes();
                    if (minutes == null) return;
                    onPartial(minutes);
                  }}
                >
                  <Contrast size={16} aria-hidden="true" />
                  Parcial
                </Button>
                <Button
                  variant="secondary"
                  block
                  disabled={busy}
                  aria-pressed={isSkipped}
                  className={`${isSkipped ? styles.markSkipOn : styles.markSkip} ${styles.markSkipWide}`}
                  onClick={onSkip}
                >
                  <Minus size={16} aria-hidden="true" />
                  No realizada
                </Button>
              </div>
            ) : status === 'Programada' ? (
              <p className={styles.futureNote}>Podrás marcarla cuando llegue este día.</p>
            ) : null}

            {showDuration ? (
              <TextField
                label="Duración real"
                inputMode="numeric"
                value={minutesText}
                disabled={busy}
                hint={`Tiempo programado: ${formatMinutes(plannedMinutes)}`}
                onChange={(event) => {
                  setMinutesText(event.target.value.replace(/[^\d]/g, ''));
                  if (localError) setLocalError(null);
                }}
              />
            ) : !canRecord && recordMinutes?.actualMinutes && recordMinutes.actualMinutes > 0 && !isSkipped ? (
              <p className={styles.futureNote}>Duración real: {formatMinutes(recordMinutes.actualMinutes)}</p>
            ) : null}

            {logMove || titleEdit || canDelete ? (
              <SelectionList label="Registro">
                {logMove ? (
                  <SelectionRow
                    title="Cambiar horario"
                    icon={<Clock size={18} aria-hidden="true" />}
                    navigate
                    disabled={busy}
                    onSelect={() => setView('time')}
                  />
                ) : null}
                {titleEdit ? (
                  <SelectionRow
                    title="Cambiar nombre"
                    icon={<Pencil size={18} aria-hidden="true" />}
                    navigate
                    disabled={busy}
                    onSelect={() => setView('title')}
                  />
                ) : null}
                {canDelete ? (
                  <SelectionRow
                    title={deleteLabel}
                    icon={<Trash2 size={18} aria-hidden="true" />}
                    navigate
                    disabled={busy}
                    onSelect={() => setView('delete')}
                  />
                ) : null}
              </SelectionList>
            ) : null}
          </>
        ) : null}

        {view === 'time' && logMove ? (
          <SlotTimeChange
            weekStart={logMove.weekStart}
            todayIso={logMove.todayIso}
            day={pick.day}
            start={pick.start}
            durationMinutes={logMove.durationMinutes}
            allowPastDays
            allowFutureDays={Boolean(logMove.allowFutureDays)}
            onChange={setPick}
          />
        ) : null}

        {view === 'time' && scheduleWarning ? (
          <div className={styles.warning} role="status">
            <TriangleAlert size={16} aria-hidden="true" />
            <p>{scheduleWarning}</p>
          </div>
        ) : null}

        {view === 'title' && titleEdit ? (
          <TextField
            label="Actividad"
            value={draftTitle}
            onChange={(event) => {
              setDraftTitle(event.target.value);
              if (localError) setLocalError(null);
            }}
            autoFocus
          />
        ) : null}

        {view === 'delete' ? (
          <p className={styles.futureNote}>{deleteNote ?? 'Este registro se quitará del calendario.'}</p>
        ) : null}

        {shownError ? (
          <p className={styles.error} role="alert">
            {shownError}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
