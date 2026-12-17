'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Briefcase, Coffee, Target } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { friendlyNetworkError } from '@/lib/utils/network-error';
import {
  WeekPlanStaleError,
  normalizePayload,
  saveWeekOrganization,
  type CommitmentKind,
  type WeekPlanWeekView,
} from '@/lib/week-plan-api';
import styles from './QuickAddSheet.module.css';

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

type Mode = 'choose' | 'commitment' | 'space';

type Props = {
  open: boolean;
  selectedDay: string;
  initialStart?: string | null;
  initialEnd?: string | null;
  initialMode?: Mode;
  weekClosed: boolean;
  weekPlanView: WeekPlanWeekView | null;
  hasActivePlan: boolean;
  onClose: () => void;
  onWeekUpdated: (next: WeekPlanWeekView) => void;
  onReloadWeek: () => void;
};

export function QuickAddSheet({
  open,
  selectedDay,
  initialStart = null,
  initialEnd = null,
  initialMode = 'choose',
  weekClosed,
  weekPlanView,
  hasActivePlan,
  onClose,
  onWeekUpdated,
  onReloadWeek,
}: Props) {
  const [mode, setMode] = useState<Mode>('choose');
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<CommitmentKind>('WORK');
  const [spaceKind, setSpaceKind] = useState<'personal' | 'relationship'>('personal');
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState('10:00');
  const [end, setEnd] = useState('11:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const org = weekPlanView?.organization ?? null;
  const canPersistInline = Boolean(org && !weekClosed);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setLabel('');
    setKind('WORK');
    setSpaceKind('personal');
    setDays(selectedDay ? [isoWeekday(selectedDay)] : [1]);
    setStart(initialStart && /^\d{2}:\d{2}$/.test(initialStart) ? initialStart : '10:00');
    setEnd(initialEnd && /^\d{2}:\d{2}$/.test(initialEnd) ? initialEnd : '11:00');
    setError('');
  }, [open, selectedDay, initialStart, initialEnd, initialMode]);

  const toggleDay = (num: number) => {
    setDays((prev) => (prev.includes(num) ? prev.filter((d) => d !== num) : [...prev, num].sort((a, b) => a - b)));
  };

  const handleSave = async () => {
    if (!org || !weekPlanView || saving) return;
    const token = getAccessToken();
    if (!token) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión.');
      return;
    }
    if (!label.trim()) {
      setError('Escribe un nombre para continuar.');
      return;
    }
    if (days.length === 0) {
      setError('Selecciona al menos un día.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || start === end) {
      setError('Indica una hora de inicio y término válida.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = normalizePayload(org.payload);
      let nextView: WeekPlanWeekView;
      if (mode === 'commitment') {
        const id = `c-${Date.now().toString(36)}`;
        const nextCommitments = [
          ...(payload.commitments ?? []),
          {
            id,
            kind,
            label: label.trim(),
            days,
            time: { kind: 'AT' as const, start, end },
          },
        ];
        nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
          expectedRevision: org.revision,
          commitments: nextCommitments,
        });
      } else {
        const id = `s-${Date.now().toString(36)}`;
        const existingSpaces = payload.spaces ?? { personal: null, relationship: null };
        nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
          expectedRevision: org.revision,
          spaces: {
            ...existingSpaces,
            [spaceKind]: {
              kind: 'RESERVED' as const,
              id,
              label: label.trim(),
              days,
              time: { kind: 'AT' as const, start, end },
            },
          },
        });
      }
      onWeekUpdated(nextView);
      onClose();
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setError('Esta semana cambió en otra pestaña. Actualizamos tu vista.');
        onReloadWeek();
      } else {
        setError(friendlyNetworkError(err, 'No pudimos guardar el bloque. Inténtalo nuevamente.'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={
        mode === 'choose'
          ? 'Añadir a mi semana'
          : mode === 'commitment'
            ? 'Nuevo compromiso'
            : 'Reservar espacio'
      }
      description={
        mode === 'choose'
          ? 'Elige qué quieres incorporar a tu semana.'
          : undefined
      }
      actions={
        mode === 'choose' ? (
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              size="lg"
              loading={saving}
              loadingLabel="Guardando…"
              onClick={() => void handleSave()}
            >
              Guardar en la semana
            </Button>
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setMode('choose');
                setError('');
              }}
            >
              Volver
            </Button>
          </>
        )
      }
    >
      <div className={styles.body}>
        {error ? <p className={styles.errorBox} role="alert">{error}</p> : null}

        {mode === 'choose' ? (
          <div className={styles.choices}>
            {canPersistInline ? (
              <button type="button" className={styles.choiceBtn} onClick={() => setMode('commitment')}>
                <span className={styles.choiceIcon} aria-hidden="true">
                  <Briefcase size={18} />
                </span>
                <span className={styles.choiceText}>
                  <span className={styles.choiceTitle}>Compromiso</span>
                  <span className={styles.choiceSub}>Trabajo, estudio, traslado, cuidado u otra obligación con horario.</span>
                </span>
              </button>
            ) : (
              <Link href="/semana/organizar" className={styles.choiceBtn} onClick={onClose}>
                <span className={styles.choiceIcon} aria-hidden="true">
                  <Briefcase size={18} />
                </span>
                <span className={styles.choiceText}>
                  <span className={styles.choiceTitle}>Organizar mi semana</span>
                  <span className={styles.choiceSub}>Reserva espacio para tus compromisos y tu descanso.</span>
                </span>
              </Link>
            )}

            {canPersistInline ? (
              <button type="button" className={styles.choiceBtn} onClick={() => setMode('space')}>
                <span className={styles.choiceIcon} aria-hidden="true">
                  <Coffee size={18} />
                </span>
                <span className={styles.choiceText}>
                  <span className={styles.choiceTitle}>Espacio personal o relacional</span>
                  <span className={styles.choiceSub}>Reserva tiempo para ti o para estar con alguien importante.</span>
                </span>
              </button>
            ) : null}

            <Link
              href={hasActivePlan ? '/planes' : '/disenar'}
              className={styles.choiceBtn}
              onClick={onClose}
            >
              <span className={styles.choiceIcon} aria-hidden="true">
                <Target size={18} />
              </span>
              <span className={styles.choiceText}>
                <span className={styles.choiceTitle}>Incorporar acciones de un plan</span>
                <span className={styles.choiceSub}>
                  {hasActivePlan
                    ? 'Gestiona las acciones que puedes registrar desde tu plan en marcha.'
                    : 'Diseña un plan y lleva tus prioridades a la práctica.'}
                </span>
              </span>
            </Link>
          </div>
        ) : (
          <div className={styles.form}>
            {mode === 'commitment' ? (
              <label className={styles.field}>
                <span className={styles.label}>Categoría</span>
                <select
                  className={styles.select}
                  value={kind}
                  onChange={(e) => setKind(e.target.value as CommitmentKind)}
                  disabled={saving}
                >
                  <option value="WORK">Trabajo</option>
                  <option value="STUDY">Estudio</option>
                  <option value="COMMUTE">Traslado</option>
                  <option value="CARE">Cuidado</option>
                  <option value="OTHER">Otro compromiso</option>
                </select>
              </label>
            ) : (
              <label className={styles.field}>
                <span className={styles.label}>Tipo de espacio</span>
                <select
                  className={styles.select}
                  value={spaceKind}
                  onChange={(e) => setSpaceKind(e.target.value as 'personal' | 'relationship')}
                  disabled={saving}
                >
                  <option value="personal">Espacio personal</option>
                  <option value="relationship">Relaciones</option>
                </select>
              </label>
            )}

            <label className={styles.field}>
              <span className={styles.label}>Nombre</span>
              <input
                type="text"
                className={styles.input}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={mode === 'commitment' ? 'Ej. Reunión de equipo' : 'Ej. Caminata o cena en familia'}
                disabled={saving}
              />
            </label>

            <div className={styles.timeGrid}>
              <label className={styles.field}>
                <span className={styles.label}>Inicio</span>
                <input
                  type="time"
                  className={styles.input}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  disabled={saving}
                />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Término</span>
                <input
                  type="time"
                  className={styles.input}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  disabled={saving}
                />
              </label>
            </div>

            <div className={styles.field}>
              <span className={styles.label}>Días de esta semana</span>
              <div className={styles.dayPills} role="group" aria-label="Días del nuevo bloque">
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

            <p className={styles.hint}>
              Se guarda directamente en la organización de esta semana. Si cancelas, no se modifica tu agenda.
            </p>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
