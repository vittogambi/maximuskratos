'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { SelectField, TextField } from '@/components/ui/Field';
import { ACTIVITY_TERRITORY_LINK_OPTIONS } from '@/lib/territory-ui-copy';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { COMMITMENT_COPY, TYPE_LABEL } from '@/lib/life/catalog';
import { DAY_LABEL, type ActivityType } from '@/lib/life/model';
import { formatMinutes } from '@/lib/life/time';
import type { ScheduleDoc, TemplateActivity } from '@/lib/life/life-types';
import { scheduleDraftConflicts, titleForActivityId } from '@/lib/life/schedule-conflicts';
import { ScheduleRulesEditor } from '@/features/week/editor/ScheduleRulesEditor';
import { scheduleWeeklyMinutes, validateSchedule } from '@/features/week/editor/schedule-rules';
import styles from './LineSheet.module.css';

export type Draft = {
  title: string;
  commitment: string;
  tracking: string;
  incorporation: 'INCORPORATED' | 'ASPIRATIONAL';
  schedule: ScheduleDoc;
  territory: string | null;
};

export function LineSheet({
  activity,
  busy,
  error,
  onClose,
  onSave,
  onArchive,
  onIncorporate,
  variant = 'full',
  peerActivities,
  draftOverride = null,
  onConflictReview,
}: {
  activity: TemplateActivity | null;
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (draft: Draft) => void;
  onArchive: () => void;
  onIncorporate: () => void;
  fromCalendar?: boolean;
  variant?: 'full' | 'organize';
  peerActivities?: TemplateActivity[];
  draftOverride?: Draft | null;
  onConflictReview?: (draft: Draft) => void;
}) {
  const policy = activity?.policy ?? null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingRule, setEditingRule] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const loadedId = useRef<string | null>(null);
  const isOrganize = variant === 'organize';

  useEffect(() => {
    if (!activity || !policy) {
      setDraft(null);
      loadedId.current = null;
      setEditingRule(false);
      setLocalError(null);
      return;
    }
    if (draftOverride) return;
    if (loadedId.current === activity.id) return;
    loadedId.current = activity.id;
    setDraft({
      title: policy.title,
      commitment: policy.commitment,
      tracking: policy.tracking,
      incorporation: policy.incorporation,
      schedule: structuredClone(policy.schedule),
      territory: policy.territory ?? null,
    });
    setEditingRule(false);
    setLocalError(null);
  }, [activity, policy, draftOverride]);

  useEffect(() => {
    if (!draftOverride || !policy) return;
    setDraft(structuredClone(draftOverride));
  }, [draftOverride, policy]);

  const clockConflicts = useMemo(() => {
    if (!draft || !activity || !peerActivities?.length) return [];
    return scheduleDraftConflicts(peerActivities, activity.id, draft);
  }, [draft, activity, peerActivities]);

  const weekly = draft ? scheduleWeeklyMinutes(draft.schedule.lines) : null;
  const scheduleIssue = draft && draft.incorporation === 'INCORPORATED' ? validateSchedule(draft.schedule) : null;
  const typeSubtitle = policy ? (TYPE_LABEL[policy.typeKey as ActivityType] ?? policy.typeKey) : undefined;
  const totalLabel =
    draft?.incorporation !== 'INCORPORATED'
      ? null
      : scheduleIssue || clockConflicts.length > 0
        ? 'Revisar'
        : weekly === null
          ? 'Sin indicar'
          : formatMinutes(weekly);

  function save() {
    if (!draft || busy) return;
    if (editingRule) {
      setLocalError('Termina o cancela el horario abierto.');
      return;
    }
    if (!draft.title.trim()) {
      setLocalError('Escribe un nombre.');
      return;
    }
    if (draft.incorporation === 'INCORPORATED') {
      const issue = validateSchedule(draft.schedule);
      if (issue) {
        setLocalError(issue);
        return;
      }
    }
    setLocalError(null);
    onSave(draft);
  }

  return (
    <BottomSheet
      open={activity !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={draft?.title.trim() || (isOrganize ? 'Organizar actividad' : 'Actividad')}
      description={typeSubtitle}
      layout="wide"
      elevation={isOrganize ? 'raised' : 'default'}
      actions={
        draft ? (
          <div className={styles.footer}>
            {totalLabel ? (
              <div className={styles.total} data-testid={isOrganize ? 'linesheet-organize-total' : 'linesheet-derived-total'}>
                <span>Total semanal</span>
                <strong>{totalLabel}</strong>
              </div>
            ) : null}
            <Button variant="primary" size="lg" block loading={busy} disabled={busy} onClick={save}>
              {isOrganize ? 'Guardar cambios' : draft.incorporation === 'INCORPORATED' ? 'Guardar cambios' : 'Guardar deseo'}
            </Button>
          </div>
        ) : null
      }
    >
      {draft && policy ? (
        <div className={styles.body}>
          {error || localError ? (
            <p role="alert" className={styles.alert}>
              {localError ?? error}
            </p>
          ) : null}

          {clockConflicts.length > 0 && activity ? (
            <div className={styles.conflict} role="status" data-testid="organize-conflict-panel">
              <p>
                {clockConflicts
                  .slice(0, 2)
                  .map((pair) => {
                    const otherId = pair.a === activity.id ? pair.b : pair.a;
                    return `${titleForActivityId(peerActivities ?? [], otherId)}, ${DAY_LABEL[pair.day]}`;
                  })
                  .join('. ')}
              </p>
              {onConflictReview ? (
                <Button variant="secondary" onClick={() => onConflictReview(draft)}>
                  Revisar coincidencia
                </Button>
              ) : null}
            </div>
          ) : null}

          {!isOrganize ? (
            <TextField
              label="Nombre"
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          ) : null}

          {!isOrganize ? (
            <div className={styles.block}>
              <p className={styles.label}>Compromiso</p>
              <div className={styles.choiceGrid} role="radiogroup" aria-label="Compromiso">
                {COMMITMENT_COPY.map((item) => {
                  const active = draft.commitment === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={active ? styles.choiceOn : styles.choice}
                      onClick={() => setDraft({ ...draft, commitment: item.id })}
                    >
                      {item.title}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {!isOrganize ? (
            <SegmentedControl
              label="Seguimiento"
              value={draft.tracking}
              onChange={(trackingId) => setDraft({ ...draft, tracking: trackingId })}
              options={[
                { value: 'NONE', label: 'Ninguno' },
                { value: 'OPTIONAL', label: 'Opcional' },
                { value: 'REQUIRED', label: 'Requerido' },
              ]}
            />
          ) : null}

          {draft.incorporation === 'INCORPORATED' ? (
            <ScheduleRulesEditor
              schedule={draft.schedule}
              onChange={(schedule) => setDraft({ ...draft, schedule })}
              onEditingChange={setEditingRule}
            />
          ) : (
            <p className={styles.note}>Un deseo no ocupa horas en la semana.</p>
          )}

          {!isOrganize && policy.typeKey !== 'metric' ? (
            <details className={styles.more}>
              <summary className={styles.moreSummary}>Más opciones</summary>
              <SelectField
                label="Vincular a un ámbito"
                value={draft.territory ?? ''}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    territory: event.target.value ? event.target.value : null,
                  })
                }
              >
                {ACTIVITY_TERRITORY_LINK_OPTIONS.map((option) => (
                  <option key={option.value || 'none'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectField>
            </details>
          ) : null}

          {!isOrganize && draft.incorporation === 'ASPIRATIONAL' ? (
            <Button variant="secondary" block loading={busy} onClick={onIncorporate}>
              Incorporar a mi semana
            </Button>
          ) : null}

          {!isOrganize ? (
            <Button variant="ghost" block loading={busy} onClick={onArchive}>
              Archivar actividad
            </Button>
          ) : null}
        </div>
      ) : null}
    </BottomSheet>
  );
}
