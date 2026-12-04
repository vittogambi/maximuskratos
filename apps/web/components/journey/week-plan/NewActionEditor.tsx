'use client';

import { addIsoDays } from '@/lib/week-agenda';
import {
  findSimilarAvailableAction,
  type AvailableAction,
  type NewAction,
  type NewActionFrequency,
} from '@/lib/week-plan-api';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextField } from '@/components/ui/Field';
import { PlacementEditor } from './PlacementEditor';
import { newLocalId } from './week-plan-ui';
import styles from './WeekPlan.module.css';

type Props = {
  action: NewAction | null;
  available: AvailableAction[];
  daysLeftInWeek: number;
  onChange: (next: NewAction | null) => void;
  onOpenExisting?: (actionId: string) => void;
};

type FrequencyChoice = 'WEEKLY' | 'ONCE' | 'UNKNOWN';

function maxPlacementsForFrequency(frequency: NewActionFrequency): number {
  if (frequency?.kind === 'WEEKLY') return frequency.occasionsPerWeek;
  if (frequency?.kind === 'ONCE') return 1;
  return 7;
}

export function NewActionEditor({ action, available, daysLeftInWeek, onChange, onOpenExisting }: Props) {
  if (!action) {
    return (
      <Button
        onClick={() =>
          onChange({
            key: newLocalId('na'),
            title: '',
            doneWhen: null,
            frequency: null,
            minutesPerOccasion: null,
            placements: [],
          })
        }
      >
        Agregar una acción nueva
      </Button>
    );
  }

  const similar = action.title.trim() ? findSimilarAvailableAction(action.title, available) : null;
  const weeklyN = action.frequency?.kind === 'WEEKLY' ? action.frequency.occasionsPerWeek : null;
  const freqWarning =
    weeklyN && weeklyN > daysLeftInWeek
      ? `Quedan ${daysLeftInWeek} días de esta semana y esta acción cuenta ${weeklyN} veces. Su frecuencia no cambia aquí.`
      : null;
  const dupDays =
    action.placements.length > 1
      ? new Set(action.placements.map((p) => p.day)).size < action.placements.length
      : false;
  const frequency: FrequencyChoice = action.frequency?.kind ?? 'UNKNOWN';

  const pickFrequency = (next: FrequencyChoice) => {
    if (next === 'WEEKLY') onChange({ ...action, frequency: { kind: 'WEEKLY', occasionsPerWeek: 3 } });
    else if (next === 'ONCE') onChange({ ...action, frequency: { kind: 'ONCE' } });
    else onChange({ ...action, frequency: null });
  };

  return (
    <div className="mk-wp-editor mk-wp-new-action">
      <TextField
        label="¿Qué vas a hacer?"
        id="new-action-title"
        type="text"
        maxLength={180}
        value={action.title}
        onChange={(e) => onChange({ ...action, title: e.target.value })}
      />
      {similar ? (
        <div className="mk-wp-banner" role="status">
          <p>{`Se parece a «${similar.title}», de tu plan «${similar.planTitle}». Si es la misma, ubícala en vez de escribirla de nuevo.`}</p>
          <div className={styles.actions}>
            <Button onClick={() => onOpenExisting?.(similar.actionId)}>
              {`Ubicar «${similar.title}»`}
            </Button>
            <Button variant="ghost" onClick={() => onChange({ ...action, title: action.title })}>
              Es otra acción
            </Button>
          </div>
        </div>
      ) : null}
      <div className={styles.group}>
        <TextField
          label="¿Cuándo cuenta como hecha?"
          id="new-action-done"
          type="text"
          value={action.doneWhen ?? ''}
          onChange={(e) => onChange({ ...action, doneWhen: e.target.value || null })}
        />
        {!action.doneWhen?.trim() ? <p className="mk-wp-hint">Lo puedes completar antes de confirmar.</p> : null}
      </div>
      <div className={styles.group}>
        <p id="new-action-freq" className={styles.legend}>Frecuencia</p>
        <ChoiceGroup
          name="freq"
          aria-labelledby="new-action-freq"
          value={frequency}
          onValueChange={(next) => pickFrequency(next as FrequencyChoice)}
        >
          <ChoiceOption value="WEEKLY" title="Cada semana, varias veces" />
          <ChoiceOption value="ONCE" title="Una vez esta semana" />
          <ChoiceOption value="UNKNOWN" title="Todavía no lo sé" />
        </ChoiceGroup>
      </div>
      {action.frequency?.kind === 'WEEKLY' ? (
        <TextField
          label="Veces por semana"
          id="new-action-times"
          type="number"
          inputMode="numeric"
          min={1}
          max={21}
          value={action.frequency.occasionsPerWeek}
          onChange={(e) =>
            onChange({
              ...action,
              frequency: { kind: 'WEEKLY', occasionsPerWeek: Number(e.target.value) || 1 },
            })
          }
        />
      ) : null}
      <div className={styles.group}>
        <TextField
          label="Cuánto dura (minutos)"
          id="new-action-minutes"
          inputMode="numeric"
          type="number"
          min={1}
          max={600}
          value={action.minutesPerOccasion ?? ''}
          onChange={(e) =>
            onChange({
              ...action,
              minutesPerOccasion: e.target.value ? Number(e.target.value) : null,
            })
          }
        />
        {!action.minutesPerOccasion ? <p className="mk-wp-hint">Sin duración en la agenda.</p> : null}
      </div>
      {freqWarning ? <p className="mk-wp-hint" role="status">{freqWarning}</p> : null}
      {dupDays ? <p className="mk-wp-hint" role="status">Semana registra esta acción una vez por día.</p> : null}
      <PlacementEditor
        placements={action.placements}
        onChange={(placements) => onChange({ ...action, placements })}
        maxPlacements={maxPlacementsForFrequency(action.frequency)}
      />
      <div className={styles.actions}>
        <Button variant="ghost" onClick={() => onChange(null)}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

export function countDaysLeftInWeek(today: string, weekStart: string): number {
  const end = addIsoDays(weekStart, 6);
  let d = today < weekStart ? weekStart : today;
  let n = 0;
  while (d <= end) {
    n += 1;
    d = addIsoDays(d, 1);
  }
  return n;
}
