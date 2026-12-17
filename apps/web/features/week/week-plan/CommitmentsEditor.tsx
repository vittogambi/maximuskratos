'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { daysSummary } from '@/lib/life/week-agenda';
import { commitmentConflicts, formatSpan, resolveClockRange } from '@/lib/dates/temporal-range';
import type { Commitment, CommitmentKind, CommitmentTime, DayMoment } from '@/lib/week-plan-api';
import { AppIcon } from '@/components/app-icon';
import type { AppIconName } from '@/components/icons/registry';
import { Button } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { CheckboxField } from '@/components/ui/Checkbox';
import { TextField } from '@/components/ui/Field';
import { DayPicker } from './DayPicker';
import { EditorSheet } from './EditorSheet';
import { TimeField } from './TimeField';
import { useEditorFocus } from './use-editor-focus';
import styles from './WeekPlan.module.css';

const KINDS: { value: CommitmentKind; label: string; defaultLabel: string; icon: AppIconName }[] = [
  { value: 'WORK', label: 'Trabajo', defaultLabel: 'Trabajo', icon: 'briefcase' },
  { value: 'STUDY', label: 'Estudios', defaultLabel: 'Estudios', icon: 'book-open' },
  { value: 'COMMUTE', label: 'Traslados', defaultLabel: 'Traslados', icon: 'map' },
  { value: 'CARE', label: 'Cuidados', defaultLabel: 'Cuidados', icon: 'heart' },
  { value: 'OTHER', label: 'Otro', defaultLabel: 'Otro', icon: 'circle' },
];

const DEFAULT_LABELS = new Set(KINDS.map((k) => k.defaultLabel));

const MOMENTS: { value: DayMoment; label: string }[] = [
  { value: 'MORNING', label: 'Mañana' },
  { value: 'AFTERNOON', label: 'Tarde' },
  { value: 'EVENING', label: 'Noche' },
];

const TIME_KINDS: { value: CommitmentTime['kind']; label: string }[] = [
  { value: 'AT', label: 'Con horario' },
  { value: 'MOMENT', label: 'Momento del día' },
  { value: 'VARIES', label: 'Sin horario' },
];

const DAY_NAMES = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

type Props = {
  value: Commitment[] | null;
  onChange: (next: Commitment[] | null) => void;
  fieldError?: string | null;
  locked?: boolean;
  onEditingChange?: (open: boolean) => void;
};

function newId() {
  return `c-${Math.random().toString(36).slice(2, 10)}`;
}

function timeSummary(time: CommitmentTime): string {
  if (time.kind === 'AT') {
    if (!time.start || !time.end) return 'Horario por completar';
    const range = resolveClockRange(time.start, time.end, time.spansNextDay);
    if (!range) return 'Horario por completar';
    return range.overnight ? `${time.start} a ${time.end}, hasta el día siguiente` : `${time.start} a ${time.end}`;
  }
  if (time.kind === 'MOMENT') {
    if (time.moment === 'MORNING') return 'Por la mañana, sin hora exacta';
    if (time.moment === 'AFTERNOON') return 'Por la tarde, sin hora exacta';
    return 'Por la noche, sin hora exacta';
  }
  return 'Sin hora fija';
}

export function CommitmentsEditor({ value, onChange, fieldError, locked = false, onEditingChange }: Props) {
  const list = value ?? [];
  const [editing, setEditing] = useState<Commitment | null>(null);
  const { headingRef, rememberTrigger, restoreFocus } = useEditorFocus(Boolean(editing));
  const addRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    onEditingChange?.(Boolean(editing));
  }, [editing, onEditingChange]);

  const open = (row: Commitment) => {
    rememberTrigger();
    setEditing(row);
  };

  const close = () => {
    setEditing(null);
    restoreFocus(() => addRef.current);
  };

  const startNew = () => {
    open({
      id: newId(),
      kind: 'WORK',
      label: 'Trabajo',
      days: [1, 2, 3, 4, 5],
      time: { kind: 'VARIES' },
    });
  };

  const saveEditing = (row: Commitment) => {
    if (row.days.length === 0) return;
    const exists = list.find((c) => c.id === row.id);
    const next = exists ? list.map((c) => (c.id === row.id ? row : c)) : [...list, row];
    onChange(next);
    close();
  };

  const remove = (id: string) => {
    const next = list.filter((c) => c.id !== id);
    onChange(next.length ? next : []);
    close();
  };

  const setNone = () => {
    onChange([]);
    setEditing(null);
  };

  const blocked = locked && !editing;

  return (
    <section className="mk-wp-group" aria-labelledby="mk-wp-commitments-title">
      <h2 id="mk-wp-commitments-title" className="mk-wp-section__title">Compromisos</h2>
          <p className="mk-wp-section__intro">
            Anota lo que ya ocupa la semana: trabajo, estudios, traslados, cuidados u otro compromiso.
          </p>

      {value === null && !editing ? <p className="mk-wp-empty">Aún no has añadido compromisos.</p> : null}
      {list.length === 0 && value !== null && !editing ? (
        <p className="mk-wp-empty">No tienes compromisos anotados esta semana.</p>
      ) : null}

      {list.length ? (
        <ul className={styles.list}>
          {list.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={cn(cardClassName({ tone: 'raised', interactive: true }), styles.rowButton)}
                onClick={() => open(row)}
                disabled={Boolean(editing) || blocked}
                aria-label={`Editar ${row.label}`}
              >
                <span className={styles.rowText}>
                  <span className={styles.rowMain}>{row.label}, {daysSummary(row.days)}</span>
                  <span className={styles.rowMeta}>{timeSummary(row.time)}</span>
                </span>
                <AppIcon name="chevron-right" size={18} className={styles.rowChevron} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {editing ? (
        <CommitmentForm
          headingRef={headingRef}
          initial={editing}
          others={list.filter((row) => row.id !== editing.id)}
          isNew={!list.some((row) => row.id === editing.id)}
          onCancel={close}
          onSave={saveEditing}
          onRemove={list.some((row) => row.id === editing.id) ? () => remove(editing.id) : undefined}
        />
      ) : (
        <div className={styles.actions}>
          <Button ref={addRef} onClick={startNew} disabled={blocked}>
            <Plus size={18} aria-hidden />
            Añadir compromiso
          </Button>
          {value === null ? (
            <Button variant="ghost" onClick={setNone} disabled={blocked}>
              No tengo horarios fijos esta semana
            </Button>
          ) : null}
        </div>
      )}

      {fieldError ? <p className="mk-wp-error" role="alert">{fieldError}</p> : null}
    </section>
  );
}

type FormProps = {
  headingRef: RefObject<HTMLHeadingElement | null>;
  initial: Commitment;
  others: Commitment[];
  isNew: boolean;
  onCancel: () => void;
  onSave: (row: Commitment) => void;
  onRemove?: () => void;
};

function CommitmentForm({ headingRef, initial, others, isNew, onCancel, onSave, onRemove }: FormProps) {
  const [kind, setKind] = useState<CommitmentKind>(initial.kind);
  const [label, setLabel] = useState(initial.label);
  const [days, setDays] = useState<number[]>(initial.days);
  const [timeKind, setTimeKind] = useState<CommitmentTime['kind']>(initial.time.kind);
  const [range, setRange] = useState({
    start: initial.time.kind === 'AT' ? initial.time.start : '',
    end: initial.time.kind === 'AT' ? initial.time.end : '',
  });
  const [spansNextDay, setSpansNextDay] = useState(
    initial.time.kind === 'AT' && initial.time.spansNextDay === true,
  );
  const [moment, setMoment] = useState<DayMoment>(initial.time.kind === 'MOMENT' ? initial.time.moment : 'MORNING');
  const [dayError, setDayError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [ackConflicts, setAckConflicts] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const pickKind = (next: CommitmentKind) => {
    setKind(next);
    const meta = KINDS.find((k) => k.value === next);
    if (meta && (!label.trim() || DEFAULT_LABELS.has(label.trim()))) setLabel(meta.defaultLabel);
  };

  const bothClocks = Boolean(range.start && range.end);
  const resolved = timeKind === 'AT' && bothClocks ? resolveClockRange(range.start, range.end, spansNextDay) : null;
  const draftRow: Commitment = {
    id: initial.id,
    kind,
    label: label.trim() || KINDS.find((k) => k.value === kind)?.defaultLabel || 'Otro',
    days,
    time: timeKind === 'AT'
      ? { kind: 'AT', start: range.start, end: range.end, ...(spansNextDay ? { spansNextDay: true } : {}) }
      : timeKind === 'MOMENT'
        ? { kind: 'MOMENT', moment }
        : { kind: 'VARIES' },
  };
  const conflicts = timeKind === 'AT' && resolved ? commitmentConflicts(draftRow, others) : [];
  const conflictKey = conflicts.map((row) => `${row.otherId}:${row.day}:${row.kind}`).join('|');
  useEffect(() => {
    setAckConflicts(false);
  }, [conflictKey]);

  const submit = () => {
    setSubmitted(true);
    const dayMissing = days.length === 0;
    const timeMissing = timeKind === 'AT' && (!range.start || !range.end);
    const timeInvalid = timeKind === 'AT' && bothClocks && !resolved;
    setDayError(dayMissing ? 'Selecciona al menos un día.' : null);
    if (timeMissing) setTimeError('Indica desde y hasta.');
    else if (timeKind === 'AT' && range.start && range.end && range.start === range.end) {
      setTimeError('Elige una hora de fin distinta de la hora de inicio.');
    } else if (timeInvalid && spansNextDay) {
      setTimeError('Si termina al día siguiente, el término tiene que ser anterior al inicio.');
    } else if (timeInvalid) {
      setTimeError('El término es anterior al inicio. Confirma que termina al día siguiente, o corrige la hora.');
    } else setTimeError(null);
    if (dayMissing || timeMissing || timeInvalid) return;
    if (conflicts.length > 0 && !ackConflicts) {
      setTimeError('Hay un cruce con otro bloque. Confírmalo para guardarlo igual.');
      return;
    }
    onSave(draftRow);
  };

  const showInvalid = Boolean(timeError) && (submitted || bothClocks);
  const exact = conflicts.filter((row) => row.kind === 'exact');
  const partial = conflicts.filter((row) => row.kind !== 'exact');

  return (
    <EditorSheet
      title={isNew ? 'Nuevo compromiso' : 'Editar compromiso'}
      titleId="mk-wp-commitment-editor-title"
      headingRef={headingRef}
      onClose={onCancel}
      primaryLabel="Guardar compromiso"
      onPrimary={submit}
      removeLabel="Quitar compromiso"
      onRemove={onRemove}
    >
      <Chips label="Tipo" value={kind} options={KINDS} onChange={pickKind} />

      <TextField label="Nombre" type="text" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} autoComplete="off" enterKeyHint="done" />

      <DayPicker id="mk-wp-commitment-days" legend="Días" days={days} onChange={(next) => { setDays(next); if (next.length) setDayError(null); }} error={dayError} presets />

      <Chips label="Horario" value={timeKind} options={TIME_KINDS} onChange={setTimeKind} />

      {timeKind === 'AT' ? (
        <div className={styles.timeRow}>
          <TimeField
            label="Desde"
            value={range.start}
            invalid={showInvalid && !range.start}
            describedBy={timeError ? 'mk-wp-commitment-time-error' : undefined}
            onChange={(start) => { setRange((r) => ({ ...r, start })); setTimeError(null); }}
          />
          <TimeField
            label="Hasta"
            value={range.end}
            invalid={showInvalid && Boolean(range.end) && !resolved}
            describedBy={timeError ? 'mk-wp-commitment-time-error' : undefined}
            onChange={(end) => { setRange((r) => ({ ...r, end })); setTimeError(null); }}
          />
          <div className={styles.timeRowNote}>
            <CheckboxField
              label="Termina al día siguiente"
              checked={spansNextDay}
              onCheckedChange={(checked) => { setSpansNextDay(checked); setTimeError(null); }}
            />
          </div>
          {resolved ? <p className={cn('mk-wp-hint', styles.timeRowNote)}>{`Duración: ${formatSpan(resolved.durationMin)}.`}</p> : null}
          {exact.length ? (
            <p className={cn('mk-wp-error', styles.timeRowNote)} role="status">
              {`Este horario repite el mismo tramo que ${exact.map((row) => row.otherLabel).join(', ')}.`}
            </p>
          ) : null}
          {partial.length ? (
            <p className={cn('mk-wp-hint', styles.timeRowNote)} role="status">
              {`Se cruza con ${[...new Set(partial.map((row) => `${row.otherLabel} (${DAY_NAMES[row.day]})`))].join(', ')}.`}
            </p>
          ) : null}
          {conflicts.length ? (
            <div className={styles.timeRowNote}>
              <CheckboxField
                label="Guardar aunque se cruza"
                checked={ackConflicts}
                onCheckedChange={setAckConflicts}
              />
            </div>
          ) : null}
          {timeError ? <p id="mk-wp-commitment-time-error" className={cn('mk-wp-error', styles.timeRowNote)} role="alert">{timeError}</p> : null}
        </div>
      ) : null}

      {timeKind === 'MOMENT' ? (
        <Chips label="Momento del día" value={moment} options={MOMENTS} onChange={setMoment} />
      ) : null}
    </EditorSheet>
  );
}

/** Compact single choice inside the editor sheet. */
function Chips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: AppIconName }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className={styles.chips} role="radiogroup" aria-label={label}>
      {options.map((row) => (
        <Button
          key={row.value}
          className={styles.chip}
          role="radio"
          aria-checked={value === row.value}
          onClick={() => onChange(row.value)}
        >
          {row.icon ? <AppIcon name={row.icon} size={16} /> : null}
          {row.label}
        </Button>
      ))}
    </div>
  );
}
