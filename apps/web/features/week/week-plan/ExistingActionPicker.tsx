'use client';

import { cn } from '@/lib/utils/cn';
import { formatActionFrequency } from '@/lib/week-plan-api';
import type { ActionReference, AvailableAction, DraftReferenceView, Placement } from '@/lib/week-plan-api';
import { PlacementEditor } from './PlacementEditor';
import { Button } from '@/components/ui/Button';
import { groupAvailableByPlan, referenceRow } from './week-plan-ui';
import styles from './WeekPlan.module.css';

type Props = {
  available: AvailableAction[];
  references: ActionReference[];
  draftReferences: DraftReferenceView[];
  expandedId: string | null;
  onExpand: (actionId: string | null) => void;
  onChange: (next: ActionReference[]) => void;
  onRemoveReference: (actionId: string) => void;
  onAcknowledge?: (actionId: string) => void;
};

function statusMessage(status: DraftReferenceView['status']): string | null {
  if (status === 'PAUSED') return 'Esta acción ya no está disponible esta semana porque su plan está en pausa.';
  if (status === 'ENDED') return 'Esta acción ya no está disponible esta semana porque terminó.';
  if (status === 'NOT_IN_WEEK') return 'Esta acción ya no está disponible esta semana porque no está programada.';
  if (status === 'NOT_FOUND') return 'Esta acción ya no está disponible esta semana.';
  if (status === 'CHANGED') return 'Esta acción cambió en su plan. Revisa dónde la ubicas.';
  return null;
}

export function ExistingActionPicker({
  available,
  references,
  draftReferences,
  expandedId,
  onExpand,
  onChange,
  onRemoveReference,
  onAcknowledge,
}: Props) {
  if (available.length === 0) return null;

  const byPlan = groupAvailableByPlan(available);
  const refById = new Map(references.map((r) => [r.actionId, r]));

  const openPlacement = (action: AvailableAction) => {
    const existing = refById.get(action.actionId);
    if (existing) {
      onExpand(action.actionId);
      return;
    }
    onChange([
      ...references,
      { actionId: action.actionId, placements: [], contractDigest: '' },
    ]);
    onExpand(action.actionId);
  };

  const savePlacements = (actionId: string, placements: Placement[]) => {
    const next = references.map((row) =>
      row.actionId === actionId ? { ...row, placements } : row,
    );
    onChange(next);
  };

  return (
    <section className={cn('mk-wp-section', styles.section)} aria-labelledby="mk-wp-existing-actions">
      <h3 id="mk-wp-existing-actions" className="mk-wp-section__title">Tus acciones de esta semana</h3>
      {[...byPlan.entries()].map(([planId, rows]) => (
        <div key={planId} className="mk-wp-plan-group">
          <p className="mk-wp-plan-group__title">{`De tu plan «${rows[0]?.planTitle ?? 'Plan'}»`}</p>
          <ul className={styles.list}>
            {rows.map((action) => {
              const sameTitle = rows.filter((row) => row.title === action.title).length > 1;
              const ref = refById.get(action.actionId);
              const status = referenceRow(draftReferences, action.actionId)?.status ?? (ref ? 'AVAILABLE' : 'AVAILABLE');
              const banner = status !== 'AVAILABLE' ? statusMessage(status) : null;
              const isOpen = expandedId === action.actionId;
              const fixedDays = action.schedule.kind === 'FIXED' ? action.schedule.days : null;
              const max =
                action.schedule.kind === 'FLEXIBLE'
                  ? action.schedule.occasions
                  : fixedDays
                    ? fixedDays.length
                    : 7;

              return (
                <li key={action.actionId}>
                  <div className="mk-wp-list__row mk-wp-list__row--static">
                    <span className="mk-wp-list__main">{action.title}</span>
                    <span className="mk-wp-list__meta">
                      {formatActionFrequency(action)}
                      {sameTitle && action.doneWhen ? `. ${action.doneWhen}` : ''}
                    </span>
                    {banner ? <p className="mk-wp-banner mk-wp-banner--inline" role="status">{banner}</p> : null}
                    <div className={styles.actions}>
                      {status === 'AVAILABLE' || status === 'CHANGED' ? (
                        <Button onClick={() => openPlacement(action)}>
                          Ubicar
                        </Button>
                      ) : null}
                      {ref && status !== 'AVAILABLE' && status !== 'CHANGED' ? (
                        <Button onClick={() => onRemoveReference(action.actionId)}>
                          Quitar de mi semana
                        </Button>
                      ) : null}
                      {status === 'CHANGED' && ref ? (
                        <>
                          <Button onClick={() => onAcknowledge?.(action.actionId)}>
                            Mantener estas ubicaciones
                          </Button>
                          <Button onClick={() => onExpand(action.actionId)}>
                            Ubicar de nuevo
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                  {isOpen && ref && (status === 'AVAILABLE' || status === 'CHANGED') ? (
                    <div className="mk-wp-editor">
                      <PlacementEditor
                        placements={ref.placements}
                        onChange={(placements) => savePlacements(action.actionId, placements)}
                        fixedDays={fixedDays}
                        maxPlacements={max ?? (fixedDays ? fixedDays.length : 7)}
                      />
                      <Button variant="ghost" className={styles.alignStart} onClick={() => onExpand(null)}>
                        Listo
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
