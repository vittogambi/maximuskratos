'use client';

import { useEffect, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Check, CircleDashed, Contrast, Minus } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError, saveRecord } from '@/lib/journey-api';
import { longCivilDay, santiagoToday } from '@/lib/life/life-week';
import { expectedRevisionOf, occurrenceKeyOf } from '@/features/week/records/record-identity';
import styles from './ActionRecordSheet.module.css';

export type ActionRecordStatus = 'PENDING' | 'DONE' | 'PARTIAL' | 'SKIPPED' | 'NOT_APPLICABLE';

export type RecordTargetAction = {
  actionId: string;
  planId?: string;
  title: string;
  territoryLabel?: string | null;
  day: string;
  occurrenceKey?: string;
  doneWhen?: string | null;
  currentStatus?: ActionRecordStatus | string;
  currentNote?: string | null;
  currentActualMinutes?: number | null;
  currentRevision?: number | null;
};

type Props = {
  open: boolean;
  target: RecordTargetAction | null;
  todayIso?: string;
  finalFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
  onConflict?: () => void;
  onSaved: (saved: {
    actionId: string;
    day: string;
    occurrenceKey?: string;
    status: ActionRecordStatus;
    note: string | null;
    actualMinutes?: number | null;
    revision: number | null;
  }) => void;
};

type Choice = 'DONE' | 'PARTIAL' | 'SKIPPED' | 'PENDING' | 'NOT_APPLICABLE';

function recordErrorCopy(code: string | null, status: number): string {
  if (code === 'STALE_RECORD') return 'Este registro cambió en otra pestaña o dispositivo. Recarga para ver el estado actual.';
  if (code === 'OCCASION_DONE') return 'Ya registraste esta ocasión. No pasa a no correspondía.';
  if (code === 'ACTION_NOT_STARTED') return 'Esa acción todavía no empieza en esa fecha.';
  if (code === 'ACTION_ENDED') return 'Esa acción ya no está vigente para ese día.';
  if (code === 'NOT_AN_OCCASION') return 'Esta acción no estaba programada para ese día.';
  if (code === 'FLEX_WEEK_CAP') return 'Ya completaste los registros programados para esta semana.';
  if (code === 'FUTURE_EXECUTION_DATE') return 'Podrás registrar lo ocurrido cuando llegue este día.';
  if (status === 403) return 'Esta semana ya está cerrada. Puedes ver sus registros.';
  return 'No pudimos guardar el registro. Inténtalo de nuevo.';
}

export function ActionRecordSheet({ open, target, todayIso, finalFocus, onClose, onConflict, onSaved }: Props) {
  const effectiveToday = todayIso ?? santiagoToday();
  const isFutureTarget = Boolean(target && target.day > effectiveToday);
  const isRetrospective = Boolean(target && target.day < effectiveToday);
  const router = useRouter();
  const [status, setStatus] = useState<Choice | null>(null);
  const [note, setNote] = useState('');
  const [minutesText, setMinutesText] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [reorganizeAfter, setReorganizeAfter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasPriorRecord = Boolean(
    target?.currentStatus &&
      target.currentStatus !== 'PENDING' &&
      target.currentStatus !== 'DUE_UNMARKED',
  );

  useEffect(() => {
    if (!open || !target) return;
    const initial: Choice | null =
      target.currentStatus === 'DONE'
        ? 'DONE'
        : target.currentStatus === 'PARTIAL'
          ? 'PARTIAL'
          : target.currentStatus === 'SKIPPED'
            ? 'SKIPPED'
            : target.currentStatus === 'NOT_APPLICABLE'
              ? 'NOT_APPLICABLE'
              : null;
    setStatus(initial);
    setNote(target.currentNote ?? '');
    setMinutesText(target.currentActualMinutes ? String(target.currentActualMinutes) : '');
    setDetailsOpen(Boolean(target.currentNote || target.currentActualMinutes));
    setReorganizeAfter(false);
    setError(null);
    setBusy(false);
  }, [open, target?.actionId, target?.day, target?.occurrenceKey]);

  async function handleSave() {
    const token = getAccessToken();
    if (!token || !target || busy) return;
    if (target.day > effectiveToday) {
      setError('Podrás registrar lo ocurrido cuando llegue este día.');
      return;
    }
    if (!status) {
      setError('Elige qué ocurrió antes de guardar.');
      return;
    }
    const parsedMinutes = minutesText.trim() ? Number(minutesText.trim()) : null;
    if (
      parsedMinutes !== null &&
      (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 1440)
    ) {
      setError('Si indicas duración real, usa minutos enteros positivos.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const occurrenceKey = occurrenceKeyOf(target);
      const expectedRevision = expectedRevisionOf({ revision: target.currentRevision });
      const saved = await saveRecord(token, {
        actionId: target.actionId,
        day: target.day,
        occurrenceKey,
        status,
        note: note.trim() ? note.trim() : undefined,
        actualMinutes: parsedMinutes,
        expectedRevision,
      });
      onSaved({
        actionId: target.actionId,
        day: target.day,
        occurrenceKey,
        status,
        note: note.trim() || null,
        actualMinutes: parsedMinutes,
        revision: typeof saved?.revision === 'number' ? saved.revision : null,
      });
      onClose();
      if (reorganizeAfter) {
        const dest = target.planId
          ? `/semana?planId=${encodeURIComponent(target.planId)}&dia=${encodeURIComponent(target.day)}`
          : `/semana?dia=${encodeURIComponent(target.day)}`;
        router.push(dest);
      }
    } catch (err) {
      if (err instanceof JourneyApiError) {
        setError(recordErrorCopy(err.code, err.status));
        if (err.status === 409) onConflict?.();
      } else {
        setError('No pudimos guardar el registro. Inténtalo de nuevo.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      open={open && Boolean(target)}
      finalFocus={finalFocus}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Registrar sesión"
      description={
        target
          ? [
              target.title,
              target.territoryLabel,
              isRetrospective ? `${longCivilDay(target.day)} (fecha pasada)` : longCivilDay(target.day),
            ]
              .filter(Boolean)
              .join(', ')
          : undefined
      }
      actions={
        <div className={styles.footer}>
          {!isFutureTarget ? (
            <Button
              variant="primary"
              size="lg"
              block
              disabled={!status}
              loading={busy}
              loadingLabel="Guardando…"
              onClick={() => void handleSave()}
            >
              Guardar registro
            </Button>
          ) : null}
          <Button variant="ghost" block disabled={busy} onClick={onClose}>
            {isFutureTarget ? 'Cerrar' : 'Cerrar sin registrar'}
          </Button>
        </div>
      }
    >
      {target && isFutureTarget ? (
        <p className={styles.criteria} role="status">
          Podrás registrar lo ocurrido cuando llegue este día.
        </p>
      ) : target ? (
        <div className={styles.body}>
          {target.doneWhen ? (
            <p className={styles.criteria}>
              <strong>Tu criterio:</strong> {target.doneWhen}
            </p>
          ) : null}

          <div className={styles.options} role="radiogroup" aria-label="Estado de la acción">
            <button
              type="button"
              role="radio"
              aria-checked={status === 'DONE'}
              className={`${styles.option} ${status === 'DONE' ? styles.optionActive : ''}`}
              onClick={() => setStatus('DONE')}
            >
              <span className={`${styles.optIcon} ${styles.optIconDone}`} aria-hidden="true">
                <Check size={16} />
              </span>
              <span className={styles.optText}>
                <strong>Realizada</strong>
                <span>Hice lo que había definido.</span>
              </span>
              <span className={styles.radioDot} aria-hidden="true">
                {status === 'DONE' ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={status === 'PARTIAL'}
              className={`${styles.option} ${status === 'PARTIAL' ? styles.optionActive : ''}`}
              onClick={() => setStatus('PARTIAL')}
            >
              <span className={`${styles.optIcon} ${styles.optIconSkip}`} aria-hidden="true">
                <Contrast size={16} />
              </span>
              <span className={styles.optText}>
                <strong>Parcial</strong>
                <span>Avancé en una parte.</span>
              </span>
              <span className={styles.radioDot} aria-hidden="true">
                {status === 'PARTIAL' ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={status === 'SKIPPED'}
              className={`${styles.option} ${status === 'SKIPPED' ? styles.optionActive : ''}`}
              onClick={() => setStatus('SKIPPED')}
            >
              <span className={styles.optIcon} aria-hidden="true">
                <Minus size={16} />
              </span>
              <span className={styles.optText}>
                <strong>No realizada</strong>
                <span>No se hizo esa vez.</span>
              </span>
              <span className={styles.radioDot} aria-hidden="true">
                {status === 'SKIPPED' ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={status === 'NOT_APPLICABLE'}
              className={`${styles.option} ${status === 'NOT_APPLICABLE' ? styles.optionActive : ''}`}
              onClick={() => setStatus('NOT_APPLICABLE')}
            >
              <span className={styles.optIcon} aria-hidden="true">
                <Minus size={16} />
              </span>
              <span className={styles.optText}>
                <strong>No correspondía</strong>
                <span>Esta ocasión no aplicaba.</span>
              </span>
              <span className={styles.radioDot} aria-hidden="true">
                {status === 'NOT_APPLICABLE' ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </button>

            {hasPriorRecord ? (
              <button
                type="button"
                role="radio"
                aria-checked={status === 'PENDING'}
                className={`${styles.option} ${status === 'PENDING' ? styles.optionActive : ''}`}
                onClick={() => setStatus('PENDING')}
              >
                <span className={styles.optIcon} aria-hidden="true">
                  <CircleDashed size={16} />
                </span>
                <span className={styles.optText}>
                <strong>Sin registro</strong>
                <span>Quitar el registro de esta ocasión.</span>
                </span>
                <span className={styles.radioDot} aria-hidden="true">
                  {status === 'PENDING' ? <Check size={12} strokeWidth={3} /> : null}
                </span>
              </button>
            ) : null}
          </div>

          <button
            type="button"
            className={styles.detailsToggle}
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((openDetails) => !openDetails)}
          >
            {detailsOpen ? 'Ocultar duración y nota' : 'Añadir duración o nota'}
          </button>

          {detailsOpen ? (
            <>
              <label className={styles.noteField}>
                <span className={styles.noteLabel}>Nota (opcional)</span>
                <textarea
                  className={styles.textarea}
                  rows={3}
                  maxLength={400}
                  placeholder="¿Qué facilitó o dificultó la sesión?"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>

              <label className={styles.noteField}>
                <span className={styles.noteLabel}>Duración real en minutos (opcional)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1440}
                  className={styles.textarea}
                  placeholder="No indicada"
                  value={minutesText}
                  onChange={(event) => setMinutesText(event.target.value)}
                />
              </label>
            </>
          ) : null}

          <label className={styles.reorgLink} style={{ cursor: 'pointer' }}>
            <span className={styles.optIcon} aria-hidden="true">
              <Calendar size={15} />
            </span>
            <span className={styles.optText}>
              <strong>Reorganizar después</strong>
              <span>Sin borrar el registro de hoy.</span>
            </span>
            <input
              type="checkbox"
              checked={reorganizeAfter}
              onChange={(event) => setReorganizeAfter(event.target.checked)}
              aria-label="Reorganizar después sin borrar el registro de hoy"
            />
          </label>

          <p className={styles.helper}>
            Si cierras sin guardar, no se borra ni se anota nada. Sin registro no significa que no lo hayas hecho.
          </p>

          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </BottomSheet>
  );
}
