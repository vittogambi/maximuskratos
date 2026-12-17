'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Check, CircleDashed, Contrast, Minus } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError, saveRecord } from '@/lib/journey-api';
import { longCivilDay, santiagoToday } from '@/lib/life/life-week';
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
  onClose: () => void;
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

export function ActionRecordSheet({ open, target, todayIso, onClose, onSaved }: Props) {
  const effectiveToday = todayIso ?? santiagoToday();
  const isFutureTarget = Boolean(target && target.day > effectiveToday);
  const isRetrospective = Boolean(target && target.day < effectiveToday);
  const router = useRouter();
  const [status, setStatus] = useState<Choice | null>(null);
  const [note, setNote] = useState('');
  const [minutesText, setMinutesText] = useState('');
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
    setReorganizeAfter(false);
    setError(null);
    setBusy(false);
  }, [
    open,
    target?.actionId,
    target?.day,
    target?.occurrenceKey,
    target?.currentStatus,
    target?.currentNote,
    target?.currentActualMinutes,
  ]);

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
      const saved = await saveRecord(token, {
        actionId: target.actionId,
        day: target.day,
        occurrenceKey: target.occurrenceKey,
        status,
        note: note.trim() ? note.trim() : undefined,
        actualMinutes: parsedMinutes,
        expectedRevision: typeof target.currentRevision === 'number' ? target.currentRevision : null,
      });
      onSaved({
        actionId: target.actionId,
        day: target.day,
        occurrenceKey: target.occurrenceKey,
        status,
        note: note.trim() || null,
        actualMinutes: parsedMinutes,
        revision: typeof saved?.revision === 'number' ? saved.revision : null,
      });
      onClose();
      if (reorganizeAfter) {
        const dest = target.planId
          ? `/semana/acciones?planId=${encodeURIComponent(target.planId)}&dia=${encodeURIComponent(target.day)}`
          : `/semana?dia=${encodeURIComponent(target.day)}`;
        router.push(dest);
      }
    } catch (err) {
      if (err instanceof JourneyApiError && err.status === 409) {
        setError('Este registro cambió en otra ventana. Cierra y vuelve a abrir para ver el estado vigente.');
      } else {
        setError(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      open={open && Boolean(target)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="¿Cómo te fue?"
      description={
        target
          ? [
              target.title,
              target.territoryLabel,
              isRetrospective ? `${longCivilDay(target.day)}, registro retrospectivo` : longCivilDay(target.day),
            ]
              .filter(Boolean)
              .join(' · ')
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
                <strong>Lo hice</strong>
                <span>Realicé lo que había definido.</span>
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
                <strong>Hice una parte</strong>
                <span>Avancé de otra manera.</span>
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
                <strong>No lo hice</strong>
                <span>Reconozco lo que ocurrió, sin penalización.</span>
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
                  <strong>Dejar sin registro</strong>
                  <span>Quitar la anotación de esta ocasión.</span>
                </span>
                <span className={styles.radioDot} aria-hidden="true">
                  {status === 'PENDING' ? <Check size={12} strokeWidth={3} /> : null}
                </span>
              </button>
            ) : null}
          </div>

          <label className={styles.noteField}>
            <span className={styles.noteLabel}>Algo que quieras recordar (opcional)</span>
            <textarea
              className={styles.textarea}
              rows={3}
              maxLength={400}
              placeholder="¿Qué facilitó o dificultó la acción?"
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
