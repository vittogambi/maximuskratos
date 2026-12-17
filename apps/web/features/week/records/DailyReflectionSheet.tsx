'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown, Heart, Link2, Moon, Repeat, SlidersHorizontal, Sun } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  deleteDailyReflection,
  saveDailyReflection,
  type DailyReflectionDto,
  type DailyReflectionFeeling,
  type DailyReflectionFollowUp,
} from '@/lib/life/life-records-api';
import styles from './DailyReflectionSheet.module.css';

type LinkOption = { id: string; label: string };

type Props = {
  open: boolean;
  day: string;
  initial: DailyReflectionDto | null;
  activities?: LinkOption[];
  plans?: LinkOption[];
  onClose: () => void;
  onSaved: (reflection: DailyReflectionDto | null) => void;
};

const FEELINGS: { value: DailyReflectionFeeling; label: string; icon: 'moon' | 'heart' | 'sun' }[] = [
  { value: 'DIFFICULT', label: 'Difícil', icon: 'moon' },
  { value: 'NORMAL', label: 'Tranquilo', icon: 'heart' },
  { value: 'GOOD', label: 'Bueno', icon: 'sun' },
];

const FOLLOW_UPS: { value: DailyReflectionFollowUp; label: string; icon: 'keep' | 'adjust' | 'space' }[] = [
  { value: 'KEEP', label: 'Mantener lo que funciona', icon: 'keep' },
  { value: 'ADJUST_ROUTINE', label: 'Ajustar algo de mi rutina', icon: 'adjust' },
  { value: 'MORE_SPACE', label: 'Darme un poco más de espacio', icon: 'space' },
];

const TERRITORIES: LinkOption[] = [
  { id: 'MENTALIDAD', label: 'Mentalidad' },
  { id: 'RELACIONES', label: 'Relaciones' },
  { id: 'FINANZAS', label: 'Finanzas' },
  { id: 'SALUD_FISICA', label: 'Salud física' },
];

export function DailyReflectionSheet({
  open,
  day,
  initial,
  activities = [],
  plans = [],
  onClose,
  onSaved,
}: Props) {
  const [feeling, setFeeling] = useState<DailyReflectionFeeling | null>(null);
  const [note, setNote] = useState('');
  const [deepNote, setDeepNote] = useState('');
  const [followUp, setFollowUp] = useState<DailyReflectionFollowUp | null>(null);
  const [linkedActivityId, setLinkedActivityId] = useState('');
  const [linkedPlanId, setLinkedPlanId] = useState('');
  const [linkedTerritory, setLinkedTerritory] = useState('');
  const [deepOpen, setDeepOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeeling(initial?.feeling ?? null);
    setNote(initial?.note ?? '');
    setDeepNote(initial?.deepNote ?? '');
    setFollowUp(initial?.followUp ?? null);
    setLinkedActivityId(initial?.linkedActivityId ?? '');
    setLinkedPlanId(initial?.linkedPlanId ?? '');
    setLinkedTerritory(initial?.linkedTerritory ?? '');
    setDeepOpen(Boolean(initial?.deepNote));
    setLinkOpen(Boolean(initial?.linkedActivityId || initial?.linkedPlanId || initial?.linkedTerritory));
    setFollowUpOpen(Boolean(initial?.followUp));
    setError(null);
    setBusy(false);
  }, [open, day, initial?.id, initial?.updatedAt]);

  const hasContent = Boolean(feeling || note.trim() || deepNote.trim() || followUp);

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
      deepNote: deepNote.trim() || null,
      followUp,
      linkedActivityId: linkedActivityId || null,
      linkedPlanId: linkedPlanId || null,
      linkedTerritory: linkedTerritory || null,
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
      description="Puedes escribir algo breve o detenerte un poco más."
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
          {(() => {
            const tone =
              feeling === 'DIFFICULT' ? '#b9adeb' : feeling === 'GOOD' ? '#8ec8aa' : '#ddb878';
            const cy = feeling === 'DIFFICULT' ? 40 : feeling === 'GOOD' ? 20 : 30;
            return (
              <svg viewBox="0 0 180 62" width="160" height="54" fill="none">
                <circle cx="90" cy={cy} r="22" stroke={tone} strokeOpacity="0.22" strokeWidth="1" />
                <circle cx="90" cy={cy} r="13" stroke={tone} strokeOpacity="0.34" strokeWidth="1" />
                <path
                  d={`M10 44 Q55 18 90 ${cy} T170 40`}
                  stroke={tone}
                  strokeOpacity="0.7"
                  strokeWidth="1.4"
                />
                <circle cx="90" cy={cy} r="5" fill={tone} />
              </svg>
            );
          })()}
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
            placeholder="Escribe unas líneas sobre lo que ocurrió o notaste hoy…"
            style={{
              background: '#111318',
              borderColor: 'rgba(243, 241, 237, 0.16)',
            }}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        <div>
          <button
            type="button"
            className={styles.followRow}
            aria-expanded={deepOpen}
            onClick={() => setDeepOpen((prev) => !prev)}
            style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span className={styles.followLabel}>Quiero profundizar</span>
            <ChevronDown
              size={16}
              aria-hidden="true"
              style={{ transform: deepOpen ? 'rotate(180deg)' : 'none', transition: 'transform 160ms ease' }}
            />
          </button>
          {deepOpen ? (
            <label className={styles.field} style={{ marginTop: 10 }}>
              <span className={styles.fieldTitle}>¿Qué ayudó, qué costó o qué descubriste?</span>
              <textarea
                className={styles.textarea}
                rows={3}
                maxLength={2000}
                placeholder="Puedes ampliar aquí sin convertirlo en un cuestionario…"
                value={deepNote}
                onChange={(event) => setDeepNote(event.target.value)}
              />
            </label>
          ) : null}
        </div>

        <div>
          <button
            type="button"
            className={styles.followRow}
            aria-expanded={linkOpen}
            onClick={() => setLinkOpen((prev) => !prev)}
            style={{ width: '100%' }}
          >
            <span className={styles.followIcon} aria-hidden="true">
              <Link2 size={15} />
            </span>
            <span className={styles.followLabel}>
              Relacionar con algo de mi vida (opcional)
            </span>
            <ChevronDown
              size={16}
              aria-hidden="true"
              style={{ transform: linkOpen ? 'rotate(180deg)' : 'none', transition: 'transform 160ms ease' }}
            />
          </button>
          {linkOpen ? (
            <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
              {activities.length > 0 ? (
                <label className={styles.field}>
                  <span className={styles.fieldTitle}>Actividad habitual</span>
                  <select
                    className={styles.textarea}
                    value={linkedActivityId}
                    onChange={(event) => setLinkedActivityId(event.target.value)}
                  >
                    <option value="">Ninguna</option>
                    {activities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {plans.length > 0 ? (
                <label className={styles.field}>
                  <span className={styles.fieldTitle}>Plan en marcha</span>
                  <select
                    className={styles.textarea}
                    value={linkedPlanId}
                    onChange={(event) => setLinkedPlanId(event.target.value)}
                  >
                    <option value="">Ninguno</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className={styles.field}>
                <span className={styles.fieldTitle}>Ámbito</span>
                <select
                  className={styles.textarea}
                  value={linkedTerritory}
                  onChange={(event) => setLinkedTerritory(event.target.value)}
                >
                  <option value="">Ninguno</option>
                  {TERRITORIES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </div>

        <div className={styles.followSection}>
          <button
            type="button"
            className={styles.followRow}
            aria-expanded={followUpOpen}
            onClick={() => setFollowUpOpen((prev) => !prev)}
            style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span className={styles.followLabel}>¿Cómo quieres seguir? (opcional)</span>
            <ChevronDown
              size={16}
              aria-hidden="true"
              style={{ transform: followUpOpen ? 'rotate(180deg)' : 'none', transition: 'transform 160ms ease' }}
            />
          </button>
          {followUpOpen ? (
            <div className={styles.followList} role="group" aria-label="Cómo quieres seguir" style={{ marginTop: 10 }}>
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
          ) : null}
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
