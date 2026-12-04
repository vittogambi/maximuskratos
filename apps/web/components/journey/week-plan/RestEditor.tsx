'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { daysSummary } from '@/lib/week-agenda';
import type { RestPayload, RestWindow } from '@/lib/week-plan-api';
import { AppIcon } from '@/components/app-icon';
import { Button } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { DayPicker } from './DayPicker';
import { EditorSheet } from './EditorSheet';
import { TimeField } from './TimeField';
import { useEditorFocus } from './use-editor-focus';
import styles from './WeekPlan.module.css';

type Props = {
  value: RestPayload | null;
  onChange: (next: RestPayload | null) => void;
  locked?: boolean;
  onEditingChange?: (open: boolean) => void;
};

function newId() {
  return `r-${Math.random().toString(36).slice(2, 10)}`;
}

function restHours(row: RestWindow): string {
  if (!row.sleep || !row.wake) return 'Horario por completar';
  return row.wake <= row.sleep ? `${row.sleep} a ${row.wake}, hasta el día siguiente` : `${row.sleep} a ${row.wake}`;
}

export function RestEditor({ value, onChange, locked = false, onEditingChange }: Props) {
  const windows = value?.status === 'ANSWERED' ? value.windows : [];
  const [draft, setDraft] = useState<RestWindow | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const { headingRef, rememberTrigger, restoreFocus } = useEditorFocus(Boolean(draft));
  const addRef = useRef<HTMLButtonElement>(null);
  const isNew = Boolean(draft) && !windows.some((row) => row.id === draft?.id);

  useEffect(() => {
    onEditingChange?.(Boolean(draft));
  }, [draft, onEditingChange]);

  const open = (row: RestWindow) => {
    rememberTrigger();
    setDayError(null);
    setTimeError(null);
    setDraft(row);
  };

  const close = () => {
    setDraft(null);
    setDayError(null);
    setTimeError(null);
    restoreFocus(() => addRef.current);
  };

  const commit = () => {
    if (!draft) return;
    const dayMissing = draft.days.length === 0;
    const timeMissing = !draft.sleep || !draft.wake;
    setDayError(dayMissing ? 'Elige al menos un día.' : null);
    setTimeError(timeMissing ? 'Indica a qué hora te acuestas y a qué hora te levantas.' : null);
    if (dayMissing || timeMissing) return;
    const exists = windows.some((row) => row.id === draft.id);
    const next = exists ? windows.map((row) => (row.id === draft.id ? draft : row)) : [...windows, draft];
    onChange({ status: 'ANSWERED', windows: next });
    close();
  };

  const remove = (id: string) => {
    const next = windows.filter((row) => row.id !== id);
    onChange(next.length ? { status: 'ANSWERED', windows: next } : { status: 'SKIPPED' });
    if (draft?.id === id) close();
  };

  const overnight = Boolean(draft?.sleep && draft.wake && draft.wake <= draft.sleep);
  const blocked = locked && !draft;

  return (
    <section className="mk-wp-group mk-wp-section--rest" aria-labelledby="mk-wp-rest-title">
      <h2 id="mk-wp-rest-title" className="mk-wp-section__title">Descanso</h2>
      <p className="mk-wp-section__intro">Define el horario que quieres dedicar al descanso.</p>

      {value === null && !draft ? <p className="mk-wp-empty">Aún no has definido tus horarios de descanso.</p> : null}
      {value?.status === 'SKIPPED' && !draft ? (
        <p className="mk-wp-empty">Prefieres no anotarlo por ahora.</p>
      ) : null}

      {windows.length ? (
        <ul className={styles.list}>
          {windows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={cn(cardClassName({ tone: 'raised', interactive: true }), styles.rowButton)}
                disabled={Boolean(draft) || blocked}
                aria-label={`Editar descanso de ${daysSummary(row.days).toLowerCase()}`}
                onClick={() => open({ ...row, days: [...row.days] })}
              >
                <span className={styles.rowText}>
                  <span className={styles.rowMain}>{daysSummary(row.days)}</span>
                  <span className={styles.rowMeta}>{restHours(row)}</span>
                </span>
                <AppIcon name="chevron-right" size={18} className={styles.rowChevron} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {draft ? (
        <EditorSheet
          title={isNew ? 'Añadir horario de descanso' : 'Editar horario de descanso'}
          titleId="mk-wp-rest-editor-title"
          headingRef={headingRef}
          onClose={close}
          primaryLabel="Listo"
          onPrimary={commit}
          removeLabel={isNew ? undefined : 'Quitar esta ventana'}
          onRemove={isNew ? undefined : () => remove(draft.id)}
        >
          <DayPicker
            id="mk-wp-rest-days"
            legend="Noches a las que se aplica"
            emptySelectionHint="Selecciona las noches."
            days={draft.days}
            onChange={(days) => { setDraft({ ...draft, days }); if (days.length) setDayError(null); }}
            error={dayError}
          />
          <div className={styles.timeRow}>
            <TimeField
              label="Hora de acostarme"
              value={draft.sleep}
              invalid={Boolean(timeError && !draft.sleep)}
              describedBy={timeError ? 'mk-wp-rest-time-error' : undefined}
              onChange={(sleep) => { setDraft({ ...draft, sleep }); if (sleep && draft.wake) setTimeError(null); }}
            />
            <TimeField
              label="Hora de levantarme"
              value={draft.wake}
              invalid={Boolean(timeError && !draft.wake)}
              describedBy={timeError ? 'mk-wp-rest-time-error' : undefined}
              onChange={(wake) => { setDraft({ ...draft, wake }); if (wake && draft.sleep) setTimeError(null); }}
            />
            {overnight ? <p className={cn('mk-wp-hint', styles.timeRowNote)}>Te levantas al día siguiente.</p> : null}
            {timeError ? <p id="mk-wp-rest-time-error" className={cn('mk-wp-error', styles.timeRowNote)} role="alert">{timeError}</p> : null}
          </div>
        </EditorSheet>
      ) : (
        <div className={styles.actions}>
          <Button ref={addRef} onClick={() => open({ id: newId(), days: [], sleep: '', wake: '' })} disabled={blocked}>
            <Plus size={18} aria-hidden />
            {value?.status === 'SKIPPED' ? 'Volver a anotar descanso' : 'Añadir descanso'}
          </Button>
          {value === null ? (
            <Button variant="ghost" onClick={() => onChange({ status: 'SKIPPED' })} disabled={blocked}>
              Prefiero no anotarlo ahora
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
}
