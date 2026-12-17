'use client';

import { cn } from '@/lib/utils/cn';
import type { ActionRef, NewAction, WeekObstacle } from '@/lib/week-plan-api';
import { Button } from '@/components/ui/Button';
import { SelectField, TextAreaField } from '@/components/ui/Field';
import { newLocalId } from './week-plan-ui';
import styles from './WeekPlan.module.css';

type Props = {
  obstacles: WeekObstacle[];
  actionOptions: { ref: ActionRef; label: string }[];
  onChange: (next: WeekObstacle[]) => void;
};

export function ObstacleEditor({ obstacles, actionOptions, onChange }: Props) {
  const rows = obstacles.length ? obstacles : [];

  const add = () => {
    if (rows.length >= 3) return;
    onChange([
      ...rows,
      { id: newLocalId('ob'), obstacle: '', alternative: null, appliesTo: null },
    ]);
  };

  const update = (id: string, patch: Partial<WeekObstacle>) => {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const remove = (id: string) => {
    onChange(rows.filter((row) => row.id !== id));
  };

  return (
    <section className={cn('mk-wp-section', styles.section)} aria-labelledby="mk-wp-obstacles">
      <h3 id="mk-wp-obstacles" className="mk-wp-section__title">Obstáculo</h3>
      <p className="mk-wp-hint">La alternativa queda como referencia y no cuenta como cumplir la acción.</p>
      {rows.map((row) => (
        <div key={row.id} className="mk-wp-editor">
          <TextAreaField
            label="¿Qué podría impedírtelo?"
            id={`ob-${row.id}`}
            maxLength={300}
            rows={2}
            value={row.obstacle}
            onChange={(e) => update(row.id, { obstacle: e.target.value })}
          />
          <TextAreaField
            label="¿Qué harías ese día en su lugar?"
            id={`alt-${row.id}`}
            maxLength={300}
            rows={2}
            value={row.alternative ?? ''}
            onChange={(e) => update(row.id, { alternative: e.target.value || null })}
          />
          {actionOptions.length > 0 ? (
            <SelectField
              label="¿A qué acción se refiere?"
              id={`applies-${row.id}`}
              value={
                row.appliesTo
                  ? row.appliesTo.kind === 'NEW'
                    ? `new:${row.appliesTo.key}`
                    : `ex:${row.appliesTo.actionId}`
                  : ''
              }
              onChange={(e) => {
                const v = e.target.value;
                if (!v) update(row.id, { appliesTo: null });
                else if (v.startsWith('new:')) update(row.id, { appliesTo: { kind: 'NEW', key: v.slice(4) } });
                else update(row.id, { appliesTo: { kind: 'EXISTING', actionId: v.slice(3) } });
              }}
            >
              <option value="">Opcional</option>
              {actionOptions.map((opt) => (
                <option
                  key={opt.ref.kind === 'NEW' ? opt.ref.key : opt.ref.actionId}
                  value={opt.ref.kind === 'NEW' ? `new:${opt.ref.key}` : `ex:${opt.ref.actionId}`}
                >
                  {opt.label}
                </option>
              ))}
            </SelectField>
          ) : null}
          <Button variant="ghost" className={styles.alignStart} onClick={() => remove(row.id)}>
            Quitar obstáculo
          </Button>
        </div>
      ))}
      {rows.length < 3 ? (
        <Button className={styles.alignStart} onClick={add}>
          Agregar un obstáculo
        </Button>
      ) : null}
    </section>
  );
}

export function buildActionOptions(
  newActions: NewAction[],
  referenceTitles: Map<string, string>,
): { ref: import('@/lib/week-plan-api').ActionRef; label: string }[] {
  const out: { ref: ActionRef; label: string }[] = [];
  for (const row of newActions) {
    if (row.title.trim()) out.push({ ref: { kind: 'NEW', key: row.key }, label: row.title });
  }
  for (const [actionId, title] of referenceTitles) {
    out.push({ ref: { kind: 'EXISTING', actionId }, label: title });
  }
  return out;
}
