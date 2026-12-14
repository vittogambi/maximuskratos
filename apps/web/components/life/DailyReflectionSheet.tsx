'use client';

import { useEffect, useState } from 'react';
import { Check, Heart, Moon, Repeat, SlidersHorizontal, Sun } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth-storage';
import {
  deleteDailyReflection,
  saveDailyReflection,
  type DailyReflectionDto,
  type DailyReflectionFeeling,
  type DailyReflectionFollowUp,
} from '@/lib/life-v7-api';
import styles from './DailyReflectionSheet.module.css';

type Props = {
  open: boolean;
  day: string;
  initial: DailyReflectionDto | null;
  onClose: () => void;
  onSaved: (reflection: DailyReflectionDto | null) => void;
};

const FEELINGS: { value: DailyReflectionFeeling; label: string; icon: 'moon' | 'heart' | 'sun' }[] = [
  { value: 'DIFFICULT', label: 'Difícil', icon: 'moon' },
  { value: 'NORMAL', label: 'Normal', icon: 'heart' },
  { value: 'GOOD', label: 'Bien', icon: 'sun' },
];

const FOLLOW_UPS: { value: DailyReflectionFollowUp; label: string; icon: 'keep' | 'adjust' | 'space' }[] = [
  { value: 'KEEP', label: 'Mantener lo que funciona', icon: 'keep' },
  { value: 'ADJUST_ROUTINE', label: 'Ajustar algo de mi rutina', icon: 'adjust' },
  { value: 'MORE_SPACE', label: 'Darme un poco más de espacio', icon: 'space' },
];

export function DailyReflectionSheet({ open, day, initial, onClose, onSaved }: Props) {
  // Never pre-select answers when empty: every choice belongs strictly to the member.
  const [feeling, setFeeling] = useState<DailyReflectionFeeling | null>(null);
  const [note, setNote] = useState('');
  const [followUp, setFollowUp] = useState<DailyReflectionFollowUp | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeeling(initial?.feeling ?? null);
    setNote(initial?.note ?? '');
    setFollowUp(initial?.followUp ?? null);
    setError(null);
    setBusy(false);
  }, [open, day, initial?.id, initial?.updatedAt]);

  const hasContent = Boolean(feeling || note.trim() || followUp);

  async function handleSave() {
    const token = getAccessToken();
    if (!token || busy) return;
    if (!hasContent) {
      setError('Escribe unas líneas o elige una opción antes de guardar.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await saveDailyReflection(token, {
      day,
      feeling,
      note: note.trim() || null,
      followUp,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? 'No se pudo guardar tu reflexión.');
      return;
    }
    onSaved(res.reflection);
    onClose();
  }

  async function handleDelete() {
    const token = getAccessToken();
    if (!token || busy || !initial) return;
    setBusy(true);
    setError(null);
    const res = await deleteDailyReflection(token, day);
    setBusy(false);
    if (!res.ok) {
      setError('No se pudo eliminar la reflexión.');
      return;
    }
    onSaved(null);
    onClose();
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="¿Cómo has vivido hoy?"
      description="No necesitas haberlo hecho todo para reconocer lo que ocurrió."
      actions={
        <div className={styles.footer}>
          <Button
            variant="primary"
            size="lg"
            block
            loading={busy}
            loadingLabel="Guardando…"
            disabled={!hasContent}
            onClick={() => void handleSave()}
          >
            Guardar mi reflexión
          </Button>
          <div className={styles.secondaryFoot}>
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              Ahora no
            </Button>
            {initial ? (
              <Button variant="ghost" disabled={busy} onClick={() => void handleDelete()}>
                Eliminar reflexión
              </Button>
            ) : null}
          </div>
        </div>
      }
    >
      <div className={styles.body}>
        <div className={styles.horizon} aria-hidden="true">
          <svg viewBox="0 0 180 62" width="144" height="50" fill="none">
            <circle cx="90" cy="30" r="24" stroke="rgba(215,178,109,0.22)" strokeWidth="1" />
            <circle cx="90" cy="30" r="15" stroke="rgba(215,178,109,0.34)" strokeWidth="1" />
            <circle cx="90" cy="24" r="5" fill="#d7b26d" />
            <path d="M10 46 Q55 18 90 42 T170 40" stroke="rgba(215,178,109,0.48)" strokeWidth="1.2" />
          </svg>
        </div>

        <div className={styles.feelGrid} role="group" aria-label="Cómo se sintió el día (opcional)">
          {FEELINGS.map((item) => {
            const active = feeling === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                className={`${styles.feelCard} ${active ? styles.feelCardActive : ''}`}
                onClick={() => setFeeling(active ? null : item.value)}
              >
                {item.icon === 'moon' ? <Moon size={18} aria-hidden="true" /> : null}
                {item.icon === 'heart' ? <Heart size={18} aria-hidden="true" /> : null}
                {item.icon === 'sun' ? <Sun size={18} aria-hidden="true" /> : null}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <label className={styles.field}>
          <span className={styles.fieldTitle}>¿Qué quieres recordar?</span>
          <textarea
            className={styles.textarea}
            rows={4}
            maxLength={1500}
            placeholder="Algo que me ayudó, algo que me costó…"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        <div className={styles.followSection}>
          <p className={styles.fieldTitle}>¿Cómo quieres seguir? (opcional)</p>
          <div className={styles.followList} role="group" aria-label="Cómo quieres seguir">
            {FOLLOW_UPS.map((item) => {
              const active = followUp === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  className={`${styles.followRow} ${active ? styles.followRowActive : ''}`}
                  onClick={() => setFollowUp(active ? null : item.value)}
                >
                  <span className={styles.followIcon} aria-hidden="true">
                    {item.icon === 'keep' ? <Repeat size={15} /> : null}
                    {item.icon === 'adjust' ? <SlidersHorizontal size={15} /> : null}
                    {item.icon === 'space' ? <Moon size={15} /> : null}
                  </span>
                  <span className={styles.followLabel}>{item.label}</span>
                  <span className={styles.radioDot} aria-hidden="true">
                    {active ? <Check size={12} strokeWidth={3} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <p className={styles.helper}>
            Es una nota privada para tu recorrido. No modifica tu rutina ni tus planes automáticamente.
          </p>
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
