'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AppIcon } from '@/components/app-icon';
import { Button } from '@/components/ui/Button';
import styles from './TaskRow.module.css';
import { territoryDisplayLabel, territoryIcon } from '@/lib/territory-ui-copy';

const LABELS = {
  DONE: 'Hecha',
  SKIPPED: 'Omitida',
  NOT_APPLICABLE: 'No aplica',
  PENDING: 'Sin registrar',
} as const;

type Status = keyof typeof LABELS;

export function statusLabel(status: string | null | undefined): string {
  if (status === 'DONE') return 'Hecha';
  if (status === 'SKIPPED') return 'Omitida';
  if (status === 'NOT_APPLICABLE') return 'No aplica';
  if (status === 'PENDING') return 'Sin registrar';
  return 'Sin registrar';
}

export function TaskRow({
  title,
  detail,
  cue,
  minimum,
  context,
  pillar,
  territory,
  status,
  disabled,
  disabledReason,
  busy,
  error,
  note,
  emphasis = 'quiet',
  onSaveNote,
  onStatus,
}: {
  title: string;
  detail?: string;
  cue?: string;
  minimum?: string;
  context?: string;
  pillar?: string | null;
  territory?: string | null;
  status: string | null;
  disabled?: boolean;
  disabledReason?: string;
  busy?: boolean;
  error?: string | null;
  note?: string | null;
  emphasis?: 'primary' | 'quiet';
  onSaveNote?: (text: string) => Promise<boolean>;
  onStatus: (status: Status) => void;
}) {
  const territoryKey = territory ?? null;
  const territoryLabel = territoryKey ? territoryDisplayLabel(territoryKey) : (context ?? pillar ?? null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const detailId = useId();

  const done = status === 'DONE';
  const stateCopy = busy ? 'Guardando…' : statusLabel(status);
  const tone = done ? 'success' : status === 'SKIPPED' ? 'neutral' : status === 'NOT_APPLICABLE' ? 'muted' : 'muted';
  const primaryShell = emphasis === 'primary';
  const settled = !primaryShell && done;
  const showTerritory = primaryShell && Boolean(territoryLabel);

  function openNoteEditor() {
    setNoteDraft(note ?? '');
    setNoteOpen(true);
  }

  async function submitNote() {
    if (!onSaveNote) return;
    setNoteSaving(true);
    try {
      const ok = await onSaveNote(noteDraft);
      if (ok) setNoteOpen(false);
    } finally {
      setNoteSaving(false);
    }
  }

  const showRegister = !disabled && !done;

  const chipClass = territoryKey
    ? `mk-week-task__chip mk-week-task__chip--${territoryKey.toLowerCase()}`
    : 'mk-week-task__chip';

  return (
    <article
      className={[
        'mk-week-task',
        styles.row,
        primaryShell ? 'mk-week-task--primary' : settled ? 'mk-week-task--settled' : 'mk-week-task--quiet',
      ].join(' ')}
      aria-busy={busy ? true : undefined}
    >
      <div className={styles.cluster}>
        {showTerritory ? (
          <p className={chipClass}>
            {territoryKey ? <AppIcon name={territoryIcon(territoryKey) as 'brain'} size={14} aria-hidden /> : null}
            <span>{territoryLabel}</span>
          </p>
        ) : null}
        <h2 className={`mk-week-task__title ${styles.title}`}>{title}</h2>
        <p className={`mk-mx__state mk-week-task__status ${styles.status}`} data-tone={tone}>{stateCopy}</p>
        {error ? (
          <p className="mk-week-task__error" role="alert">
            {error}
          </p>
        ) : null}
        {!noteOpen && note?.trim() ? (
          <p className="mk-week-task__note-text">
            <span className="mk-week-task__meta-label">Nota: </span>
            {note}
          </p>
        ) : null}
        {disabled ? (
          <p className="mk-week-task__note">{disabledReason}</p>
        ) : null}
        {showRegister ? (
          <Button
            variant={primaryShell ? 'primary' : 'secondary'}
            tone={primaryShell ? 'default' : 'inherit'}
            size="lg"
            block
            className={styles.cta}
            loading={busy}
            loadingLabel="Guardando…"
            onClick={() => onStatus('DONE')}
          >
            <Check size={18} aria-hidden="true" />
            Marcar como hecha
          </Button>
        ) : null}
        {primaryShell && showRegister ? (
          <p className={styles.hint}>Marcar como hecha anota que realizaste esta ocasión. No confirma el resultado del plan.</p>
        ) : null}
      </div>

      {!disabled && (detail || minimum || onSaveNote) ? (
        <Button
          tone="inherit"
          block
          className={styles.disclosure}
          aria-expanded={detailOpen}
          aria-controls={detailId}
          disabled={busy || noteSaving}
          onClick={() => setDetailOpen((open) => !open)}
        >
          <span className={styles.disclosureLabel}>{detailOpen ? 'Cerrar detalle' : 'Ver criterio'}</span>
          <ChevronDown size={18} aria-hidden="true" className={detailOpen ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron} />
        </Button>
      ) : null}

      {detailOpen && !disabled ? (
        <div id={detailId} className={styles.detail}>
          {detail ? (
            <div className={styles.block}>
              <p className={styles.label}>Cómo sabrás que la has completado</p>
              <p className={styles.copy}>{detail}</p>
            </div>
          ) : null}
          {cue ? <p className={`${styles.block} ${styles.copy}`}>{cue}</p> : null}
          {minimum ? (
            <div className={`${styles.block} ${styles.minimum}`}>
              <p className={styles.label}>Si el día se complica</p>
              <p className={styles.copy}>{minimum}</p>
            </div>
          ) : null}
          <div className={styles.states} role="group" aria-label="Otros estados">
            {(['PENDING', 'SKIPPED', 'NOT_APPLICABLE'] as const).map((item) => (
              <Button
                key={item}
                tone="inherit"
                block
                aria-pressed={status === item || (item === 'PENDING' && status == null)}
                disabled={busy}
                onClick={() => onStatus(item)}
              >
                {LABELS[item]}
              </Button>
            ))}
          </div>
          {onSaveNote && !noteOpen ? (
            <Button tone="inherit" block disabled={busy || noteSaving} onClick={openNoteEditor}>
              {note?.trim() ? 'Editar nota' : 'Añadir nota'}
            </Button>
          ) : null}
        </div>
      ) : null}

      {onSaveNote && !disabled && noteOpen ? (
        <form
          className="mk-week-task__note-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitNote();
          }}
        >
          <label className="mk-week-task__note-label" htmlFor={`note-${detailId}`}>
            Nota de esta ocasión
          </label>
          <textarea
            id={`note-${detailId}`}
            className="mk-week-task__note-input"
            rows={3}
            value={noteDraft}
            onChange={(event) => setNoteDraft(event.target.value)}
            disabled={noteSaving}
          />
          <div className="mk-week-task__note-actions">
            <Button type="submit" variant="primary" block loading={noteSaving} loadingLabel="Guardando…" disabled={busy}>
              Guardar nota
            </Button>
            <Button tone="inherit" variant="ghost" block disabled={noteSaving} onClick={() => setNoteOpen(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : null}
    </article>
  );
}
