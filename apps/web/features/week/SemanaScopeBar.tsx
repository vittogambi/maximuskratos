'use client';

import { ScopeTabBar, scopeTabClassName } from '@/components/ui/ScopeTabBar';
import scopeStyles from '@/features/week/SemanaScopeBar.module.css';

export function SemanaScopeBar({
  surface,
  onSelectDated,
  onSelectHabitual,
  datedLabel = 'Calendario',
  embedded = false,
}: {
  surface: 'dated' | 'habitual';
  onSelectDated: () => void;
  onSelectHabitual: () => void;
  datedLabel?: string;
  embedded?: boolean;
}) {
  return (
    <ScopeTabBar
      label="Vista de Semana"
      className={`${scopeStyles.shell} ${embedded ? scopeStyles.embedded : ''}`}
      data-testid="semana-scope-bar"
      data-semana-chrome=""
    >
      <button
        type="button"
        role="tab"
        id="semana-tab-dated"
        aria-selected={surface === 'dated'}
        aria-controls="semana-panel-dated"
        className={scopeTabClassName(surface === 'dated')}
        onClick={onSelectDated}
      >
        {datedLabel}
      </button>
      <button
        type="button"
        role="tab"
        id="semana-tab-habitual"
        aria-selected={surface === 'habitual'}
        aria-controls="semana-panel-habitual"
        className={scopeTabClassName(surface === 'habitual')}
        onClick={onSelectHabitual}
      >
        Rutina habitual
      </button>
    </ScopeTabBar>
  );
}