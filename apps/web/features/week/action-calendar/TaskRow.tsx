'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import styles from './TaskRow.module.css';
import { territoryDisplayLabel } from '@/lib/territory-ui-copy';

const LABELS = {
  DONE: 'Hecha',
  SKIPPED: 'Omitida',
  NOT_APPLICABLE: 'No aplica',
  PENDING: 'Pendiente',
} as const;

type Status = keyof typeof LABELS;

export function statusLabel(status: string | null | undefined): string {
  if (status === 'DONE') return 'Hecha';
  if (status === 'SKIPPED') return 'Omitida';
  if (status === 'NOT_APPLICABLE') return 'No aplica';
  if (status === 'PENDING') return 'Pendiente';
  return 'Pendiente';
}

export function TaskRow({
  title,
  detail,
  when,
  cue,
  minimum,
  context,
  planHref,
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
  when?: string;
  cue?: string;
  minimum?: string;
  context?: string;
  planHref?: string;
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
  const [criterionOpen, setCriterionOpen] = useState(false);
  const [easierOpen, setEasierOpen] = useState(false);
  const [statesOpen, setStatesOpen] = useState(false);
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
  const planLine = context && context.trim().toLowerCase() !== title.trim().toLowerCase() ? context.trim() : null;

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
            {territoryKey ? (
              <span style={{ color: territoryIdentity(territoryKey).color, display: 'inline-flex' }} aria-hidden="true">
                <MkIcon concept={territoryIdentity(territoryKey).concept} size={14} />
              </span>
            ) : null}
            <span>{territoryLabel}</span>
          </p>
        ) : null}
        <h2 className={`mk-week-task__title ${styles.title}`}>{title}</h2>
        {planLine ? <p className={styles.plan}>{planLine}</p> : null}
        {when ? <p className={styles.when}>{when}</p> : null}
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
      </div>

      {!disabled && (detail || cue) ? (
        <Button
          tone="inherit"
          variant="ghost"
          block
          className={styles.disclosure}
          aria-expanded={criterionOpen}
          aria-controls={detailId}
          disabled={busy || noteSaving}
          onClick={() => setCriterionOpen((open) => !open)}
        >
          <span className={styles.disclosureLabel}>Cómo darla por hecha</span>
          <ChevronDown size={18} aria-hidden="true" className={criterionOpen ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron} />
        </Button>
      ) : null}
      {criterionOpen && !disabled && (detail || cue) ? (
        <div id={detailId} className={styles.detail}>
          {detail ? <p className={styles.copy}>{detail}</p> : null}
          {cue ? <p className={styles.copy}>{cue}</p> : null}
        </div>
      ) : null}

      {!disabled && minimum ? (
        <Button
          tone="inherit"
          variant="ghost"
          block
          className={styles.disclosure}
          aria-expanded={easierOpen}
          disabled={busy || noteSaving}
          onClick={() => setEasierOpen((open) => !open)}
        >
          <span className={styles.disclosureLabel}>Versión más sencilla</span>
          <ChevronDown size={18} aria-hidden="true" className={easierOpen ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron} />
        </Button>
      ) : null}
      {easierOpen && !disabled && minimum ? (
        <div className={`${styles.detail} ${styles.minimum}`}>
          <p className={styles.copy}>{minimum}</p>
        </div>
      ) : null}

      {!disabled ? (
        <Button
          tone="inherit"
          variant="ghost"
          block
          className={styles.disclosure}
          aria-expanded={statesOpen}
          disabled={busy || noteSaving}
          onClick={() => setStatesOpen((open) => !open)}
        >
          <span className={styles.disclosureLabel}>Si no fue así</span>
          <ChevronDown size={18} aria-hidden="true" className={statesOpen ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron} />
        </Button>
      ) : null}
      {statesOpen && !disabled ? (
        <div className={styles.states} role="group" aria-label="Si no fue así">
          {(['PENDING', 'SKIPPED', 'NOT_APPLICABLE'] as const).map((item) => (
            <Button
              key={item}
              tone="inherit"
              variant="ghost"
              block
              aria-pressed={status === item || (item === 'PENDING' && status == null)}
              disabled={busy}
              onClick={() => onStatus(item)}
            >
              {item === 'PENDING' ? 'Volver a pendiente' : LABELS[item]}
            </Button>
          ))}
        </div>
      ) : null}

      {onSaveNote && !disabled && !noteOpen ? (
        <Button tone="inherit" variant="ghost" block disabled={busy || noteSaving} onClick={openNoteEditor}>
          {note?.trim() ? 'Editar nota' : 'Añadir nota'}
        </Button>
      ) : null}

      {planHref ? (
        <ButtonLink tone="inherit" variant="ghost" href={planHref} className={styles.disclosure}>
          Ver el plan
        </ButtonLink>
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
            Nota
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
