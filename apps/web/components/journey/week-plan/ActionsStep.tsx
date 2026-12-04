'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import type {
  AvailableAction,
  DraftReferenceView,
  NewAction,
  WeekPlanPayload,
} from '@/lib/week-plan-api';
import { ExistingActionPicker } from './ExistingActionPicker';
import { SavedReferenceAlerts } from './SavedReferenceAlerts';
import { NewActionEditor, countDaysLeftInWeek } from './NewActionEditor';
import { ObstacleEditor, buildActionOptions } from './ObstacleEditor';
import { SpacesEditor } from './SpacesEditor';
import { Button } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { newLocalId, totalPlacedMinutes } from './week-plan-ui';
import styles from './WeekPlan.module.css';

type Props = {
  payload: WeekPlanPayload;
  available: AvailableAction[];
  draftReferences: DraftReferenceView[];
  today: string;
  weekStart: string;
  onChange: (patch: Partial<WeekPlanPayload>) => void;
  onEditorOpen?: (open: boolean) => void;
  acknowledgeChanged: string[];
  onAcknowledge: (actionIds: string[]) => void;
  adjustMode?: boolean;
};

export function ActionsStep({
  payload,
  available,
  draftReferences,
  today,
  weekStart,
  onChange,
  onEditorOpen,
  acknowledgeChanged,
  onAcknowledge,
  adjustMode = false,
}: Props) {
  const [expandedRef, setExpandedRef] = useState<string | null>(null);
  const [editingNewKey, setEditingNewKey] = useState<string | null>(null);

  const referenceTitles = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of available) map.set(row.actionId, row.title);
    for (const row of draftReferences) {
      if (row.title) map.set(row.actionId, row.title);
    }
    return map;
  }, [available, draftReferences]);

  const editingNew = editingNewKey ? payload.newActions.find((a) => a.key === editingNewKey) ?? null : null;

  const daysLeft = countDaysLeftInWeek(today, weekStart);
  const placedMinutes = totalPlacedMinutes(payload, available);
  const actionCount = payload.newActions.length + payload.references.length;
  const demanding = placedMinutes > 300 || actionCount > 3;

  const notifyEditor = (refId: string | null, newKey: string | null) => {
    onEditorOpen?.(Boolean(refId) || Boolean(newKey));
  };

  const saveNewList = (list: NewAction[]) => onChange({ newActions: list });

  const openNewEditor = () => {
    const key = newLocalId('na');
    saveNewList([
      ...payload.newActions,
      { key, title: '', doneWhen: null, frequency: null, minutesPerOccasion: null, placements: [] },
    ]);
    setEditingNewKey(key);
    notifyEditor(expandedRef, key);
  };

  const listWithoutEditor =
    editingNewKey && payload.newActions.length > 1
      ? payload.newActions.filter((a) => a.key !== editingNewKey)
      : payload.newActions.filter((a) => a.title.trim() && a.key !== editingNewKey);

  return (
    <div className="mk-wp-actions-step">
      <SavedReferenceAlerts
        references={payload.references}
        available={available}
        draftReferences={draftReferences}
        onRemoveReference={(actionId) => {
          onChange({ references: payload.references.filter((r) => r.actionId !== actionId) });
          if (expandedRef === actionId) {
            setExpandedRef(null);
            notifyEditor(null, editingNewKey);
          }
        }}
        onAcknowledge={(actionId) => {
          if (!acknowledgeChanged.includes(actionId)) {
            onAcknowledge([...acknowledgeChanged, actionId]);
          }
        }}
      />
      <ExistingActionPicker
        available={available}
        references={payload.references}
        draftReferences={draftReferences}
        expandedId={expandedRef}
        onExpand={(id) => {
          setExpandedRef(id);
          notifyEditor(id, editingNewKey);
        }}
        onChange={(references) => onChange({ references })}
        onRemoveReference={(actionId) => {
          onChange({ references: payload.references.filter((r) => r.actionId !== actionId) });
          if (expandedRef === actionId) {
            setExpandedRef(null);
            notifyEditor(null, editingNewKey);
          }
        }}
        onAcknowledge={(actionId) => {
          if (!acknowledgeChanged.includes(actionId)) {
            onAcknowledge([...acknowledgeChanged, actionId]);
          }
        }}
      />

      {adjustMode ? (
        <p className="mk-wp-hint">Aquí solo ajustas dónde van las acciones que ya están en tu plan.</p>
      ) : (
        <p className="mk-wp-hint">Empieza con una o dos. Puedes sumar después.</p>
      )}
      {!adjustMode && demanding ? <p className="mk-wp-hint" role="status">Es exigente. Puedes empezar con menos.</p> : null}

      {adjustMode && payload.newActions.length > 0 ? (
        <ul className={styles.list} aria-label="Acciones de la semana en tu plan">
          {payload.newActions.map((row) => (
            <li key={row.key} className="mk-wp-list__row">
              <span className="mk-wp-list__main">{row.title}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {!adjustMode && !editingNew && listWithoutEditor.length > 0 ? (
        <ul className={styles.list}>
          {listWithoutEditor.map((row) => (
            <li key={row.key}>
              <button
                type="button"
                className={cn(cardClassName({ interactive: true }), styles.rowButton)}
                onClick={() => {
                  setEditingNewKey(row.key);
                  notifyEditor(expandedRef, row.key);
                }}
              >
                <span className={styles.rowMain}>{row.title}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {!adjustMode && editingNew ? (
        <NewActionEditor
          action={editingNew}
          available={available}
          daysLeftInWeek={daysLeft}
          onChange={(next) => {
            if (!next) {
              saveNewList(payload.newActions.filter((a) => a.key !== editingNewKey));
              setEditingNewKey(null);
              notifyEditor(expandedRef, null);
              return;
            }
            saveNewList(payload.newActions.map((a) => (a.key === next.key ? next : a)));
          }}
          onOpenExisting={(actionId) => {
            setEditingNewKey(null);
            setExpandedRef(actionId);
            notifyEditor(actionId, null);
          }}
        />
      ) : !adjustMode ? (
        <div className={styles.actions}>
          <Button onClick={openNewEditor}>
            Agregar una acción nueva
          </Button>
        </div>
      ) : null}

      <SpacesEditor
        spaces={payload.spaces}
        newActions={payload.newActions}
        referenceTitles={referenceTitles}
        onChange={(spaces) => onChange({ spaces })}
      />

      <ObstacleEditor
        obstacles={payload.obstacles}
        actionOptions={buildActionOptions(payload.newActions, referenceTitles)}
        onChange={(obstacles) => onChange({ obstacles })}
      />
    </div>
  );
}
