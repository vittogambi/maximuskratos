'use client';

import type { ActionReference, AvailableAction, DraftReferenceView } from '@/lib/week-plan-api';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { referenceRow } from './week-plan-ui';
import styles from './WeekPlan.module.css';

function statusMessage(status: DraftReferenceView['status']): string | null {
  if (status === 'PAUSED') return 'Esta acción ya no está disponible esta semana porque su plan está en pausa.';
  if (status === 'ENDED') return 'Esta acción ya no está disponible esta semana porque terminó.';
  if (status === 'NOT_IN_WEEK') return 'Esta acción ya no está disponible esta semana porque no está programada.';
  if (status === 'NOT_FOUND') return 'Esta acción ya no está disponible esta semana.';
  if (status === 'CHANGED') return 'Esta acción cambió en su plan. Revisa dónde la ubicas.';
  return null;
}

type Props = {
  references: ActionReference[];
  available: AvailableAction[];
  draftReferences: DraftReferenceView[];
  onRemoveReference: (actionId: string) => void;
  onAcknowledge?: (actionId: string) => void;
};

/** Referencias guardadas que ya no aparecen en el catálogo disponible (pausa, fin, etc.). */
export function SavedReferenceAlerts({
  references,
  available,
  draftReferences,
  onRemoveReference,
  onAcknowledge,
}: Props) {
  const availableIds = new Set(available.map((row) => row.actionId));
  const orphans = references.filter((ref) => !availableIds.has(ref.actionId));
  if (orphans.length === 0) return null;

  return (
    <section className={cn('mk-wp-section', styles.section)} aria-labelledby="mk-wp-saved-refs">
      <h3 id="mk-wp-saved-refs" className="mk-wp-section__title">Acciones ubicadas en tu borrador</h3>
      <ul className={styles.list}>
        {orphans.map((ref) => {
          const meta = referenceRow(draftReferences, ref.actionId);
          const status = meta?.status ?? 'NOT_FOUND';
          const title = meta?.title ?? 'Acción de tu plan';
          const banner = statusMessage(status);
          return (
            <li key={ref.actionId}>
              <div className="mk-wp-list__row mk-wp-list__row--static">
                <span className="mk-wp-list__main">{title}</span>
                {banner ? <p className="mk-wp-banner mk-wp-banner--inline" role="status">{banner}</p> : null}
                <div className={styles.actions}>
                  {status === 'CHANGED' ? (
                    <Button onClick={() => onAcknowledge?.(ref.actionId)}>
                      Mantener estas ubicaciones
                    </Button>
                  ) : null}
                  <Button onClick={() => onRemoveReference(ref.actionId)}>
                    Quitar de mi semana
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
