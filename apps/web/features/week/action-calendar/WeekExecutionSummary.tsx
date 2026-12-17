'use client';

import type { OccasionSummaryPayload } from '@/lib/journey-api';
import { buildExecutionView } from '@/lib/week-execution-view';
import { WeeklyPulseWidget } from '@/components/widgets';

type Props = {
  data: OccasionSummaryPayload | null;
  status: 'loading' | 'ok' | 'stale' | 'error';
  onRetry: () => void;
};

export function WeekExecutionSummary({ data, status, onRetry }: Props) {
  if (!data && status !== 'loading' && status !== 'error') return null;

  const view = data ? buildExecutionView(data) : null;
  const legendParts = view
    ? view.legend
        .filter((part) => part.key !== 'done')
        .map((part) => `${part.count} ${part.label}`)
    : [];

  return (
    <WeeklyPulseWidget
      period={view?.scopeLine ?? null}
      done={data ? data.done : null}
      totalCounted={data ? data.totalCounted : null}
      legendText={legendParts.length > 0 ? legendParts.join(' · ') : null}
      note={view?.notApplicableNote ?? null}
      status={status}
      onRetry={onRetry}
      ariaLabel="Tu ritmo semanal"
    />
  );
}
