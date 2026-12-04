'use client';

import { cn } from '@/lib/cn';
import type { FocusArea, WeekPlanPayload } from '@/lib/week-plan-api';
import { formatFocusArea } from '@/lib/week-plan-api';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField, TextField } from '@/components/ui/Field';
import styles from './WeekPlan.module.css';

const UNSURE = 'UNSURE';

const AREAS: { value: FocusArea | null; label: string }[] = [
  { value: 'REST_BODY', label: formatFocusArea('REST_BODY') },
  { value: 'TASKS', label: formatFocusArea('TASKS') },
  { value: 'RELATIONSHIPS', label: formatFocusArea('RELATIONSHIPS') },
  { value: 'MONEY', label: formatFocusArea('MONEY') },
  { value: 'PERSONAL_SPACE', label: formatFocusArea('PERSONAL_SPACE') },
  { value: null, label: 'Todavía no lo sé' },
];

type Props = {
  focus: WeekPlanPayload['focus'];
  result: WeekPlanPayload['result'];
  onFocusChange: (next: WeekPlanPayload['focus']) => void;
  onResultChange: (next: WeekPlanPayload['result']) => void;
};

export function FocusStep({ focus, result, onFocusChange, onResultChange }: Props) {
  const area = focus?.area ?? null;
  const note = focus?.note ?? '';
  const outcome = result?.outcome ?? '';
  const recognition = result?.recognition ?? '';
  const unsure = result?.recognitionUnsure ?? false;

  return (
    <div className="mk-wp-focus">
      <section className={cn('mk-wp-section', styles.section)} aria-labelledby="mk-wp-focus-area">
        <h3 id="mk-wp-focus-area" className="mk-wp-section__title">Prioridad</h3>
        <p id="mk-wp-focus-question" className="mk-wp-section__intro">¿Qué parte de tu vida necesita más orden esta semana?</p>
        <ChoiceGroup
          name="focus-area"
          aria-labelledby="mk-wp-focus-question"
          value={area ?? UNSURE}
          onValueChange={(next) => onFocusChange({ area: next === UNSURE ? null : (next as FocusArea), note: note || null })}
        >
          {AREAS.map((row) => (
            <ChoiceOption key={row.label} value={row.value ?? UNSURE} title={row.label} />
          ))}
        </ChoiceGroup>
        <TextField
          label="¿Qué en concreto?"
          id="focus-note"
          type="text"
          maxLength={200}
          value={note}
          onChange={(e) => onFocusChange({ area, note: e.target.value || null })}
        />
      </section>

      <section className={cn('mk-wp-section', styles.section)} aria-labelledby="mk-wp-result">
        <h3 id="mk-wp-result" className="mk-wp-section__title">Resultado pequeño</h3>
        <TextAreaField
          label="¿Qué resultado pequeño te haría decir que esta semana avanzaste?"
          hint="Puedes volver a esto antes de confirmar."
          id="result-outcome"
          maxLength={300}
          rows={3}
          value={outcome}
          onChange={(e) =>
            onResultChange({
              outcome: e.target.value || null,
              recognition: unsure ? null : recognition || null,
              recognitionUnsure: unsure,
            })
          }
        />
        <TextAreaField
          label="¿Cómo lo notarías?"
          id="result-recognition"
          maxLength={300}
          rows={2}
          value={recognition}
          disabled={unsure}
          onChange={(e) =>
            onResultChange({
              outcome: outcome || null,
              recognition: e.target.value || null,
              recognitionUnsure: unsure,
            })
          }
        />
        <CheckboxField
          label="Todavía no sé cómo lo notaría"
          checked={unsure}
          onCheckedChange={(checked) =>
            onResultChange({
              outcome: outcome || null,
              recognition: checked ? null : recognition || null,
              recognitionUnsure: checked,
            })
          }
        />
      </section>
    </div>
  );
}
