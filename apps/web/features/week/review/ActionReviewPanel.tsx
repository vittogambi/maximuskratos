'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { cn } from '@/lib/utils/cn';
import type { ActionAddition, ActionChange, ActionOp, ContentMark, ReviewActionRow } from '@/lib/intervention-api';
import { actionScheduleLabel, changeLine, opsFor, weekLabel, weekLine, weekOptions } from '@/lib/action-review';
import { MARK_LABELS } from '@/lib/plan-design';
import styles from './ActionReviewPanel.module.css';

type Props = {
  actions: ReviewActionRow[];
  nextWeek: string;
  marks: ContentMark[];
  alternate: { action: string; doneWhen: string } | null;
  changes: Record<string, ActionChange>;
  onChanges: (next: Record<string, ActionChange>) => void;
  additions: ActionAddition[];
  onAdditions: (next: ActionAddition[]) => void;
};

function numberOf(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function Marks({ marks, value, onChange }: { marks: ContentMark[]; value: string[]; onChange: (next: string[]) => void }) {
  if (!marks.length) return null;
  return (
    <fieldset className={styles.marks}>
      <legend className={styles.legend}>¿Incluye algo de esto?</legend>
      {marks.map((mark) => (
        <CheckboxField
          key={mark}
          checked={value.includes(mark)}
          onCheckedChange={(checked) => onChange(checked ? [...value, mark] : value.filter((tag) => tag !== mark))}
          label={MARK_LABELS[mark]}
        />
      ))}
    </fieldset>
  );
}

function ScheduleFields({
  value,
  row,
  nextWeek,
  allowTrigger,
  onChange,
}: {
  value: { kind: 'WEEKLY' | 'ONCE'; occasionsPerWeek: number; weekStart: string; minutes: number };
  row?: ReviewActionRow;
  nextWeek: string;
  allowTrigger?: boolean;
  onChange: (next: { kind: 'WEEKLY' | 'ONCE'; occasionsPerWeek: number; weekStart: string; minutes: number }) => void;
}) {
  return (
    <>
      {allowTrigger ? null : (
        <ChoiceGroup aria-label="Cómo se repite" value={value.kind} onValueChange={(kind) => onChange({ ...value, kind: kind as 'WEEKLY' | 'ONCE' })}>
          <ChoiceOption value="WEEKLY" title="Cada semana" />
          <ChoiceOption value="ONCE" title="Una vez" />
        </ChoiceGroup>
      )}
      <div className={styles.row}>
        {!allowTrigger && value.kind === 'WEEKLY' ? (
          <SelectField label="Veces por semana" value={value.occasionsPerWeek} onChange={(event) => onChange({ ...value, occasionsPerWeek: Number(event.target.value) })}>
            {Array.from({ length: 7 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </SelectField>
        ) : null}
        {!allowTrigger && value.kind === 'ONCE' ? (
          <SelectField label="¿En qué semana?" value={value.weekStart} onChange={(event) => onChange({ ...value, weekStart: event.target.value })}>
            {weekOptions(nextWeek).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </SelectField>
        ) : null}
        <TextField label="Minutos cada vez" inputMode="numeric" value={String(value.minutes)} onChange={(event) => onChange({ ...value, minutes: numberOf(event.target.value, 0) })} />
      </div>
      {row?.kind === 'ONCE' && row.onceWeekStart && value.kind === 'ONCE' && value.weekStart !== row.onceWeekStart ? (
        <p className={styles.muted}>Estaba programada para la {weekLabel(row.onceWeekStart)}. Los registros de esa semana no cambiarán.</p>
      ) : null}
    </>
  );
}

function defaultsFor(row: ReviewActionRow, nextWeek: string) {
  return {
    kind: (row.kind === 'ONCE' ? 'ONCE' : 'WEEKLY') as 'WEEKLY' | 'ONCE',
    occasionsPerWeek: row.occasionsPerWeek ?? 1,
    weekStart: row.onceWeekStart && row.onceWeekStart >= nextWeek ? row.onceWeekStart : nextWeek,
    minutes: row.minutesPerOccasion ?? 15,
  };
}

function ActionCard({
  row,
  nextWeek,
  marks,
  alternate,
  change,
  onChange,
}: {
  row: ReviewActionRow;
  nextWeek: string;
  marks: ContentMark[];
  alternate: Props['alternate'];
  change: ActionChange | undefined;
  onChange: (next: ActionChange | undefined) => void;
}) {
  const [open, setOpen] = useState(row.needsDecision);
  const op: ActionOp = change?.op ?? 'KEEP';
  const base = defaultsFor(row, nextWeek);
  const [schedule, setSchedule] = useState(base);
  const id = `mk-ar-${row.id}`;
  const trigger = row.kind === 'TRIGGER';

  function pick(next: ActionOp) {
    if (next === 'KEEP') return onChange(undefined);
    if (next === 'REDUCE') {
      return onChange({
        actionId: row.id,
        op: next,
        ...(row.kind === 'WEEKLY' && (row.occasionsPerWeek ?? 1) > 1 ? { occasionsPerWeek: (row.occasionsPerWeek ?? 1) - 1 } : { minutesPerOccasion: Math.max(1, Math.floor((row.minutesPerOccasion ?? 10) / 2)) }),
      });
    }
    if (next === 'RESCHEDULE') return onChange({ actionId: row.id, op: next, schedule: { kind: 'ONCE', weekStart: base.weekStart } });
    if (next === 'RETIRE') return onChange({ actionId: row.id, op: next, reason: '' });
    if (next === 'SUBSTITUTE') {
      setSchedule(base);
      return onChange({ actionId: row.id, op: next, title: '', doneWhen: '', minutesPerOccasion: base.minutes, ...(trigger ? {} : { schedule: base.kind === 'ONCE' ? { kind: 'ONCE', weekStart: base.weekStart } : { kind: 'WEEKLY', occasionsPerWeek: base.occasionsPerWeek } }) });
    }
    setSchedule(base);
    return onChange({
      actionId: row.id,
      op: next,
      title: row.title,
      doneWhen: row.doneWhen,
      cue: row.cue,
      minimum: row.minimumVersion,
      ...(row.kind === 'ONCE' ? { schedule: { kind: 'ONCE', weekStart: base.weekStart } } : {}),
    });
  }

  function withSchedule(next: typeof schedule) {
    setSchedule(next);
    if (!change) return;
    onChange({
      ...change,
      minutesPerOccasion: next.minutes,
      ...(trigger ? {} : { schedule: next.kind === 'ONCE' ? { kind: 'ONCE', weekStart: next.weekStart } : { kind: 'WEEKLY', occasionsPerWeek: next.occasionsPerWeek } }),
    });
  }

  return (
    <li className={cn(cardClassName({ padded: true }), styles.action, row.needsDecision && op === 'KEEP' && styles.pending)}>
      <p className={styles.actionTitle}>{row.title}</p>
      <p className={styles.muted}>{actionScheduleLabel(row)}{row.cue ? `. ${row.cue}` : ''}</p>
      {row.needsDecision ? <p className={styles.muted}>{weekLine(row)}</p> : null}
      {row.needsDecision ? <p className={styles.need}>Esta tarea no tiene una semana futura. Decide si la reprogramas, la cambias o la descartas.</p> : null}
      <p className={styles.decision}><strong>Ajuste elegido:</strong> {changeLine(row, change)}</p>
      <Button block aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        {open ? 'Ver resumen' : op === 'KEEP' ? 'Ajustar esta acción' : 'Revisar el ajuste'}
      </Button>
      {open ? (
        <div id={id} className={styles.editor}>
          <p id={`${id}-op`} className={styles.legend}>¿Qué quieres hacer con esta acción?</p>
          <ChoiceGroup name={`${id}-op`} aria-labelledby={`${id}-op`} value={op} onValueChange={(next) => pick(next as ActionOp)}>
            {opsFor(row).map((item) => (
              <ChoiceOption key={item.op} value={item.op} title={item.label} description={item.help} />
            ))}
          </ChoiceGroup>

          {change?.op === 'REDUCE' ? (
            <div className={styles.row}>
              {row.kind === 'WEEKLY' ? (
                <SelectField label="Veces por semana" value={change.occasionsPerWeek ?? row.occasionsPerWeek ?? 1} onChange={(event) => onChange({ ...change, occasionsPerWeek: Number(event.target.value) })}>
                  {Array.from({ length: row.occasionsPerWeek ?? 1 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                </SelectField>
              ) : null}
              <TextField
                label="Minutos cada vez"
                inputMode="numeric"
                value={String(change.minutesPerOccasion ?? row.minutesPerOccasion ?? '')}
                onChange={(event) => onChange({ ...change, minutesPerOccasion: numberOf(event.target.value, 0) })}
              />
            </div>
          ) : null}

          {change?.op === 'RESCHEDULE' && change.schedule?.kind === 'ONCE' ? (
            <SelectField
              label="¿A qué semana pasa?"
              hint="La semana original queda como estaba, esté anotada o no."
              value={change.schedule.weekStart}
              onChange={(event) => onChange({ ...change, schedule: { kind: 'ONCE', weekStart: event.target.value } })}
            >
              {weekOptions(nextWeek).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </SelectField>
          ) : null}

          {change?.op === 'MODIFY' || change?.op === 'SUBSTITUTE' ? (
            <>
              {change.op === 'SUBSTITUTE' && alternate && row.fromTemplate ? (
                <Button variant="ghost" onClick={() => onChange({ ...change, title: alternate.action, doneWhen: alternate.doneWhen })}>
                  Usar la acción que sugiere la revisión
                </Button>
              ) : null}
              <TextAreaField
                label={change.op === 'SUBSTITUTE' ? 'La acción nueva' : 'Qué vas a hacer'}
                rows={2}
                maxLength={180}
                value={change.title ?? ''}
                onChange={(event) => onChange({ ...change, title: event.target.value })}
              />
              <TextAreaField
                label="Cómo sabrás que la has completado"
                rows={2}
                maxLength={500}
                value={change.doneWhen ?? ''}
                onChange={(event) => onChange({ ...change, doneWhen: event.target.value })}
              />
              <ScheduleFields value={schedule} row={row} nextWeek={nextWeek} allowTrigger={trigger} onChange={withSchedule} />
              <TextField label="¿Cuándo y dónde? (opcional)" maxLength={200} value={change.cue ?? ''} onChange={(event) => onChange({ ...change, cue: event.target.value })} />
              <TextField label="Versión mínima para un día difícil (opcional)" maxLength={500} value={change.minimum ?? ''} onChange={(event) => onChange({ ...change, minimum: event.target.value })} />
              {change.op === 'SUBSTITUTE' ? <Marks marks={marks} value={change.contentTags ?? []} onChange={(next) => onChange({ ...change, contentTags: next })} /> : null}
              <p className={styles.muted}>Lo registrado hasta ahora queda en la acción anterior, con su criterio.</p>
            </>
          ) : null}

          {change?.op === 'RETIRE' ? (
            <TextAreaField
              label="¿Por qué ya no corresponde?"
              hint="Queda en el historial del plan. Lo que registraste se conserva."
              rows={2}
              maxLength={300}
              value={change.reason ?? ''}
              onChange={(event) => onChange({ ...change, reason: event.target.value })}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function AdditionEditor({ nextWeek, marks, onAdd, onCancel }: { nextWeek: string; marks: ContentMark[]; onAdd: (row: ActionAddition) => void; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [doneWhen, setDoneWhen] = useState('');
  const [cue, setCue] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [schedule, setSchedule] = useState({ kind: 'WEEKLY' as 'WEEKLY' | 'ONCE', occasionsPerWeek: 1, weekStart: nextWeek, minutes: 15 });
  const ready = title.trim().length >= 3 && doneWhen.trim().length > 0 && schedule.minutes > 0;
  return (
    <div className={cn(cardClassName({ padded: true }), styles.editor)}>
      <TextAreaField label="Qué vas a hacer" rows={2} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} />
      <TextAreaField label="Cómo sabrás que la has completado" rows={2} maxLength={500} value={doneWhen} onChange={(event) => setDoneWhen(event.target.value)} />
      <ScheduleFields value={schedule} nextWeek={nextWeek} onChange={setSchedule} />
      <TextField label="¿Cuándo y dónde? (opcional)" maxLength={200} value={cue} onChange={(event) => setCue(event.target.value)} />
      <Marks marks={marks} value={tags} onChange={setTags} />
      {!ready ? <p className={styles.need}>Describe la acción y cuándo cuenta como hecha.</p> : null}
      <div className={styles.actions}>
        <Button
          variant="primary"
          disabled={!ready}
          onClick={() => onAdd({
            title: title.trim(),
            doneWhen: doneWhen.trim(),
            cue: cue.trim() || null,
            minutesPerOccasion: schedule.minutes,
            schedule: schedule.kind === 'ONCE' ? { kind: 'ONCE', weekStart: schedule.weekStart } : { kind: 'WEEKLY', occasionsPerWeek: schedule.occasionsPerWeek },
            contentTags: tags,
          })}
        >
          Sumar esta acción
        </Button>
        <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
      </div>
    </div>
  );
}

export function ActionReviewPanel({ actions, nextWeek, marks, alternate, changes, onChanges, additions, onAdditions }: Props) {
  const [adding, setAdding] = useState(false);
  const decidable = actions.filter((row) => !(row.kind === 'ONCE' && row.once?.status === 'DONE'));
  const pending = decidable.filter((row) => row.needsDecision && !changes[row.id]);
  const room = actions.length - Object.values(changes).filter((row) => row.op === 'RETIRE').length + additions.length < 6;
  return (
    <section className={styles.panel} aria-label="Tus acciones">
      <h4 className={styles.title}>Tus acciones desde la {weekLabel(nextWeek)}</h4>
      <p className={styles.muted}>Lo que no ajustes se mantiene. Ningún cambio toca lo que ya anotaste.</p>
      {pending.length ? (
        <p className={styles.need} role="status">
          {pending.length === 1
            ? pending[0]!.once?.status === 'NOT_DONE'
              ? 'Una tarea quedó marcada como no realizada.'
              : pending[0]!.once?.status === 'NO_INFORMATION'
                ? 'Una tarea quedó sin anotar en su semana.'
                : 'Una tarea necesita tu decisión.'
            : `Tienes ${pending.length} tareas pendientes de revisar.`}
        </p>
      ) : null}
      <ol className={styles.list}>
        {decidable.map((row) => (
          <ActionCard
            key={row.id}
            row={row}
            nextWeek={nextWeek}
            marks={marks}
            alternate={alternate}
            change={changes[row.id]}
            onChange={(next) => {
              const copy = { ...changes };
              if (next) copy[row.id] = next;
              else delete copy[row.id];
              onChanges(copy);
            }}
          />
        ))}
        {additions.map((row, index) => (
          <li key={`add-${index}`} className={cn(cardClassName({ padded: true }), styles.action, styles.added)}>
            <p className={styles.actionTitle}>{row.title}</p>
            <p className={styles.muted}>
              {row.schedule.kind === 'ONCE' ? `Una vez, en la ${weekLabel(row.schedule.weekStart)}` : `${row.schedule.occasionsPerWeek ?? 1} ${row.schedule.occasionsPerWeek === 1 ? 'vez' : 'veces'} por semana`}, {row.minutesPerOccasion} minutos
            </p>
            <p className={styles.decision}><strong>Ajuste elegido:</strong> se agrega.</p>
            <Button variant="ghost" onClick={() => onAdditions(additions.filter((_, i) => i !== index))}>Quitar</Button>
          </li>
        ))}
      </ol>
      {adding ? (
        <AdditionEditor
          nextWeek={nextWeek}
          marks={marks}
          onAdd={(row) => { onAdditions([...additions, row]); setAdding(false); }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <Button block disabled={!room} onClick={() => setAdding(true)}>Agregar una acción</Button>
      )}
      {!room ? <p className={styles.need}>Un plan admite hasta seis acciones a la vez.</p> : null}
    </section>
  );
}
