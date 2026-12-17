'use client';

import type { DesignView } from '@/lib/intervention-api';
import { weeksLabel } from '@/lib/plan-design';

type Props = {
  design: DesignView;
  showResult?: boolean;
  omitChange?: boolean;
};

export function DesignStepContext({ design, showResult = false, omitChange = false }: Props) {
  const { change, result } = design;
  const hasExtra = Boolean(change.why) || (showResult && result.saved);
  if (omitChange && !hasExtra) return null;
  return (
    <details className="mk-dp-context mk-dp-context--fold">
      <summary className="mk-dp-context__summary">{omitChange ? 'Detalles adicionales' : 'Lo que ya elegiste'}</summary>
      <div className="mk-dp-context__body">
        {omitChange ? null : (
          <>
            <p className="mk-dp-context__title">Tu cambio</p>
            <p>{change.text}</p>
          </>
        )}
        {change.why ? <p className="mk-m-muted">{change.why}</p> : null}
        {showResult && result.saved ? (
          <>
            <p className="mk-dp-context__title">
              {result.mode === 'EXPLORATION' ? 'Exploración' : 'Resultado'}
            </p>
            {result.soughtOutcome ? <p className="mk-m-muted">{result.soughtOutcome}</p> : null}
            {result.criterion ? <p className="mk-m-muted">{result.criterion}</p> : null}
            <p className="mk-m-muted">Revisión en {weeksLabel(result.horizonWeeks)}</p>
          </>
        ) : null}
      </div>
    </details>
  );
}
