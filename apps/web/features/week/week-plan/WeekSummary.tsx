'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatFocusArea, type WeekPlanPayload } from '@/lib/week-plan-api';
import { Button } from '@/components/ui/Button';
import styles from './WeekPlan.module.css';

type Props = {
  payload: WeekPlanPayload;
  referenceTitles: Map<string, string>;
};

export function WeekSummary({ payload, referenceTitles }: Props) {
  const [open, setOpen] = useState(false);
  const focus = payload.focus?.area ? formatFocusArea(payload.focus.area) : null;
  const actionLines = [
    ...payload.newActions.filter((a) => a.title.trim()).map((a) => a.title),
    ...payload.references.map((r) => referenceTitles.get(r.actionId) ?? 'Acción del plan'),
  ];

  return (
    <section aria-labelledby="mk-wp-summary-title">
      <Button
        block
        className={styles.disclosure}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        id="mk-wp-summary-title"
      >
        Lo que elegiste
        <ChevronDown size={18} className={styles.disclosureChevron} aria-hidden />
      </Button>
      {open ? (
        <div className={styles.summaryBody}>
          {focus ? <p>{`Prioridad: ${focus}`}</p> : null}
          {payload.focus?.note ? <p>{payload.focus.note}</p> : null}
          {payload.result?.outcome ? <p>{`Resultado: ${payload.result.outcome}`}</p> : null}
          {actionLines.length > 0 ? (
            <ul>
              {actionLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className={styles.hint}>Aún no agregas acciones.</p>
          )}
          {payload.obstacles.filter((o) => o.obstacle.trim()).length > 0 ? (
            <p>{`${payload.obstacles.length} obstáculo${payload.obstacles.length === 1 ? '' : 's'} anotado${payload.obstacles.length === 1 ? '' : 's'}`}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
