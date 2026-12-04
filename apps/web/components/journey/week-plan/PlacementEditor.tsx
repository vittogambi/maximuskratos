'use client';

import { cn } from '@/lib/cn';
import { MOMENT_LABEL } from '@/lib/week-agenda';
import type { DayMoment, Placement, PlacementTime } from '@/lib/week-plan-api';
import { Button } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { newLocalId } from './week-plan-ui';
import { TimeField } from './TimeField';
import styles from './WeekPlan.module.css';

const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MOMENTS: DayMoment[] = ['MORNING', 'AFTERNOON', 'EVENING'];

type Props = {
  placements: Placement[];
  onChange: (next: Placement[]) => void;
  fixedDays?: number[] | null;
  maxPlacements?: number;
  allowMoment?: boolean;
};

function timeChoice(time: PlacementTime): string {
  if (time.kind === 'MOMENT') return time.moment;
  return time.kind;
}

export function PlacementEditor({ placements, onChange, fixedDays, maxPlacements, allowMoment = true }: Props) {
  const cap = maxPlacements ?? 7;
  const dayChoices = fixedDays?.length ? fixedDays : [1, 2, 3, 4, 5, 6, 7];

  const add = () => {
    if (placements.length >= cap) return;
    const day = dayChoices[0] ?? 1;
    onChange([
      ...placements,
      { id: newLocalId('pl'), day, time: { kind: 'AT', start: '09:00' } },
    ]);
  };

  const update = (id: string, patch: Partial<Placement>) => {
    onChange(placements.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const updateTime = (id: string, time: PlacementTime) => {
    onChange(placements.map((row) => (row.id === id ? { ...row, time } : row)));
  };

  const pickTime = (id: string, choice: string) => {
    if (choice === 'AT') updateTime(id, { kind: 'AT', start: '09:00' });
    else if (choice === 'ANY') updateTime(id, { kind: 'ANY' });
    else updateTime(id, { kind: 'MOMENT', moment: choice as DayMoment });
  };

  const remove = (id: string) => {
    onChange(placements.filter((row) => row.id !== id));
  };

  return (
    <div className={styles.stack}>
      <p className="mk-wp-hint">Días y hora. Son ubicaciones, no ocasiones.</p>
      {placements.length ? (
        <ul className={styles.list}>
          {placements.map((row) => (
            <li key={row.id} className={cn(cardClassName({ tone: 'raised', padded: true }), styles.placementRow)}>
              <div className={styles.days} role="group" aria-label="Día">
                {dayChoices.map((d) => (
                  <Button
                    key={d}
                    className={styles.day}
                    aria-pressed={row.day === d}
                    onClick={() => update(row.id, { day: d })}
                  >
                    {DAY_SHORT[d - 1]}
                  </Button>
                ))}
              </div>
              <ChoiceGroup
                name={`time-${row.id}`}
                aria-label="Horario"
                value={timeChoice(row.time)}
                onValueChange={(next) => pickTime(row.id, next)}
              >
                <ChoiceOption value="AT" title="Hora" />
                {allowMoment ? (
                  <>
                    {MOMENTS.map((moment) => (
                      <ChoiceOption key={moment} value={moment} title={MOMENT_LABEL[moment]} />
                    ))}
                    <ChoiceOption value="ANY" title="Cuando pueda" />
                  </>
                ) : null}
              </ChoiceGroup>
              {row.time.kind === 'AT' ? (
                <TimeField
                  label="Hora de inicio"
                  value={row.time.start}
                  onChange={(start) => updateTime(row.id, { kind: 'AT', start: start.slice(0, 5) })}
                />
              ) : null}
              <Button variant="ghost" className={styles.alignStart} onClick={() => remove(row.id)}>
                Quitar ubicación
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {placements.length < cap ? (
        <Button className={styles.alignStart} onClick={add}>
          Agregar ubicación
        </Button>
      ) : null}
      {fixedDays?.length ? (
        <p className="mk-wp-hint">Esta acción es de día fijo. Solo eliges la hora.</p>
      ) : null}
    </div>
  );
}
