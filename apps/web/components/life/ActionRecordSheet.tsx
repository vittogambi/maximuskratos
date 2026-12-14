'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Check, CircleDashed, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth-storage';
import { JourneyApiError, saveRecord } from '@/lib/journey-api';
import styles from './ActionRecordSheet.module.css';

export type ActionRecordStatus = 'PENDING' | 'DONE' | 'SKIPPED' | 'NOT_APPLICABLE';

export type RecordTargetAction = {
  actionId: string;
  planId?: string;
  title: string;
  territoryLabel?: string | null;
  day: string;
  doneWhen?: string | null;
  currentStatus?: ActionRecordStatus | string;
  currentNote?: string | null;
  currentRevision?: number | null;
};

type Props = {
  open: boolean;
  target: RecordTargetAction | null;
  onClose: () => void;
  onSaved: (saved: {
    actionId: string;
    day: string;
    status: ActionRecordStatus;
    note: string | null;
    revision: number | null;
  }) => void;
};

type Choice = 'DONE' | 'SKIPPED' | 'PENDING';

export function ActionRecordSheet({ open, target, onClose, onSaved }: Props) {
  const [status, setStatus] = useState<Choice>('DONE');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !target) return;
    const initial: Choice =
      target.currentStatus === 'SKIPPED'
        ? 'SKIPPED'
        : target.currentStatus === 'PENDING'
          ? 'DONE'
          : target.currentStatus === 'DONE'
            ? 'DONE'
            : 'DONE';
    setStatus(initial);
    setNote(target.currentNote ?? '');
    setError(null);
    setBusy(false);
  }, [open, target?.actionId, target?.day, target?.currentStatus, target?.currentNote]);

  async function handleSave() {
    const token = getAccessToken();
    if (!token || !target || busy) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await saveRecord(token, {
        actionId: target.actionId,
        day: target.day,
        status,
        note: note.trim() ? note.trim() : undefined,
        expectedRevision: typeof target.currentRevision === 'number' ? target.currentRevision : null,
      });
      onSaved({
        actionId: target.actionId,
        day: target.day,
        status,
        note: note.trim() || null,
        revision: typeof saved?.revision === 'number' ? saved.revision : null,
      });
      onClose();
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
          ? target.territoryLabel
            ? `${target.title} · ${target.territoryLabel}`
            : target.title
          : undefined
      }
      actions={
        <div className={styles.footer}>
          <Button variant="primary" size="lg" block loading={busy} loadingLabel="Guardando…" onClick={() => void handleSave()}>
            Guardar registro
          </Button>
          <Button variant="ghost" block disabled={busy} onClick={onClose}>
            Cerrar sin registrar
          </Button>
        </div>
      }
    >
      {target ? (
        <div className={styles.body}>
          {target.doneWhen ? (
            <p className={styles.criteria}>
              <strong>Criterio:</strong> {target.doneWhen}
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
                <span>Registrar que la acción ocurrió.</span>
              </span>
              <span className={styles.radioDot} aria-hidden="true">
                {status === 'DONE' ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={status === 'SKIPPED'}
              className={`${styles.option} ${status === 'SKIPPED' ? styles.optionActive : ''}`}
              onClick={() => setStatus('SKIPPED')}
            >
              <span className={`${styles.optIcon} ${styles.optIconSkip}`} aria-hidden="true">
                <X size={16} />
              </span>
              <span className={styles.optText}>
                <strong>Hoy no lo hice</strong>
                <span>Registrar lo ocurrido, sin penalización.</span>
              </span>
              <span className={styles.radioDot} aria-hidden="true">
                {status === 'SKIPPED' ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </button>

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
                <span>No anotar ejecución todavía.</span>
              </span>
              <span className={styles.radioDot} aria-hidden="true">
                {status === 'PENDING' ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </button>
          </div>

          <Link
            href={
              target.planId
                ? `/semana/acciones?planId=${encodeURIComponent(target.planId)}&dia=${encodeURIComponent(target.day)}`
                : `/semana?dia=${encodeURIComponent(target.day)}`
            }
            className={styles.reorgLink}
            onClick={onClose}
          >
            <span className={styles.optIcon} aria-hidden="true">
              <Calendar size={15} />
            </span>
            <span className={styles.optText}>
              <strong>Quiero reorganizarla</strong>
              <span>Cambiar la planificación, no el resultado.</span>
            </span>
          </Link>

          <label className={styles.noteField}>
            <span className={styles.noteLabel}>Algo que quieras recordar (opcional)</span>
            <textarea
              className={styles.textarea}
              rows={3}
              maxLength={400}
              placeholder="Hoy me di cuenta de…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>

          <p className={styles.helper}>
            Si no registras nada, queda sin registro. No significa que no lo hayas hecho.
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
