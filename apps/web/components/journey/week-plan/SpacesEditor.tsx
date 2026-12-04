'use client';

import { cn } from '@/lib/cn';
import type { ActionRef, NewAction, SpaceAnswer, WeekPlanPayload } from '@/lib/week-plan-api';
import { daysSummary } from '@/lib/week-agenda';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { SelectField, TextField } from '@/components/ui/Field';
import { newLocalId } from './week-plan-ui';
import styles from './WeekPlan.module.css';

type Props = {
  spaces: WeekPlanPayload['spaces'];
  newActions: NewAction[];
  referenceTitles: Map<string, string>;
  onChange: (next: WeekPlanPayload['spaces']) => void;
};

function actionRefOptions(newActions: NewAction[], referenceTitles: Map<string, string>): { ref: ActionRef; label: string }[] {
  const out: { ref: ActionRef; label: string }[] = [];
  for (const row of newActions) {
    if (row.title.trim()) out.push({ ref: { kind: 'NEW', key: row.key }, label: row.title });
  }
  for (const [actionId, title] of referenceTitles) {
    out.push({ ref: { kind: 'EXISTING', actionId }, label: title });
  }
  return out;
}

function SpaceBlock({
  title,
  intro,
  value,
  options,
  onPick,
}: {
  title: string;
  intro: string;
  value: SpaceAnswer | null;
  options: { ref: ActionRef; label: string }[];
  onPick: (next: SpaceAnswer | null) => void;
}) {
  const kind = value?.kind ?? null;

  const pick = (next: string) => {
    if (next === 'COVERED') onPick({ kind: 'COVERED', by: options[0]?.ref ?? { kind: 'NEW', key: '' } });
    else if (next === 'RESERVED') {
      onPick({
        kind: 'RESERVED',
        id: newLocalId('sp'),
        label: title,
        days: [1],
        time: { kind: 'MOMENT', moment: 'EVENING' },
      });
    } else onPick({ kind: 'NOT_NOW' });
  };

  return (
    <section className={cn('mk-wp-section', styles.section)} aria-label={title}>
      <h4 className="mk-wp-section__title">{title}</h4>
      <p className="mk-wp-section__intro">{intro}</p>
      <ChoiceGroup name={title} aria-label={title} value={kind} onValueChange={pick}>
        <ChoiceOption value="COVERED" title="Ya lo cubre una acción" disabled={options.length === 0} />
        <ChoiceOption value="RESERVED" title="Reservar un momento" />
        <ChoiceOption value="NOT_NOW" title="Ahora no" />
      </ChoiceGroup>
      {kind === 'COVERED' && value?.kind === 'COVERED' ? (
        <SelectField
          label="Acción"
          id={`${title}-covered`}
          value={value.by.kind === 'NEW' ? `new:${value.by.key}` : `ex:${value.by.actionId}`}
          onChange={(e) => {
            const v = e.target.value;
            if (v.startsWith('new:')) onPick({ kind: 'COVERED', by: { kind: 'NEW', key: v.slice(4) } });
            else onPick({ kind: 'COVERED', by: { kind: 'EXISTING', actionId: v.slice(3) } });
          }}
        >
          {options.map((row) => (
            <option
              key={row.ref.kind === 'NEW' ? row.ref.key : row.ref.actionId}
              value={row.ref.kind === 'NEW' ? `new:${row.ref.key}` : `ex:${row.ref.actionId}`}
            >
              {row.label}
            </option>
          ))}
        </SelectField>
      ) : null}
      {kind === 'RESERVED' && value?.kind === 'RESERVED' ? (
        <div className={styles.group}>
          <TextField
            label="Nombre"
            id={`${title}-label`}
            type="text"
            value={value.label}
            onChange={(e) => onPick({ ...value, label: e.target.value })}
          />
          <p className="mk-wp-hint">
            {daysSummary(value.days)}. {value.time.kind === 'AT' ? `${value.time.start} a ${value.time.end}` : 'Sin hora exacta.'}
          </p>
        </div>
      ) : null}
    </section>
  );
}

export function SpacesEditor({ spaces, newActions, referenceTitles, onChange }: Props) {
  const options = actionRefOptions(newActions, referenceTitles);
  const base = spaces ?? { relationship: null, personal: null };

  return (
    <div className="mk-wp-spaces">
      <SpaceBlock
        title="Un momento con alguien importante"
        intro="Relaciones que quieres sostener esta semana."
        value={base.relationship}
        options={options}
        onPick={(relationship) => onChange({ ...base, relationship })}
      />
      <SpaceBlock
        title="Un momento para ti"
        intro="Tiempo propio, aunque sea breve."
        value={base.personal}
        options={options}
        onPick={(personal) => onChange({ ...base, personal })}
      />
    </div>
  );
}
