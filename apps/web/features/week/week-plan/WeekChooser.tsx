'use client';

import { addIsoDays } from '@/lib/life/week-agenda';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';

type Props = {
  weekStart: string;
  currentWeekStart: string;
  nextWeekStart: string;
  allowedWeekStarts: string[];
  daysLeftThisWeek: number;
  onChange: (weekStart: string) => void;
};

function formatWeekRange(weekStart: string): string {
  const end = addIsoDays(weekStart, 6);
  const start = new Date(`${weekStart}T12:00:00.000Z`);
  const finish = new Date(`${end}T12:00:00.000Z`);
  const fmt = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${fmt.format(start)} – ${fmt.format(finish)}`;
}

export function WeekChooser({ weekStart, currentWeekStart, nextWeekStart, allowedWeekStarts, daysLeftThisWeek, onChange }: Props) {
  const options = [
    {
      value: currentWeekStart,
      label: 'Esta semana',
      detail: `${formatWeekRange(currentWeekStart)}${daysLeftThisWeek < 7 ? ` · ${daysLeftThisWeek} ${daysLeftThisWeek === 1 ? 'día restante' : 'días restantes'}` : ''}`,
    },
    { value: nextWeekStart, label: 'Próxima semana', detail: formatWeekRange(nextWeekStart) },
  ].filter((row) => allowedWeekStarts.includes(row.value));

  return (
    <ChoiceGroup name="week-start" aria-label="¿Qué semana quieres organizar?" value={weekStart} onValueChange={onChange}>
      {options.map((row) => (
        <ChoiceOption key={row.value} value={row.value} title={row.label} description={row.detail} />
      ))}
    </ChoiceGroup>
  );
}