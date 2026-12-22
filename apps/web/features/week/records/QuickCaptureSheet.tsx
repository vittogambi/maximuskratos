'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Contrast, Minus, Target } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError, saveRecord } from '@/lib/journey-api';
import { saveLifeActivityLog, type LifeActivityLogDto } from '@/lib/life/life-records-api';
import type { ActivityType } from '@/lib/life/model';
import { creationOccurrenceKey, expectedRevisionOf, occurrenceKeyOf } from '@/features/week/records/record-identity';
import type { ActionRecordStatus } from '@/features/week/records/ActionRecordSheet';
import styles from './QuickCaptureSheet.module.css';

export type QuickActivityOption = {
  id: string;
  name: string;
  type?: ActivityType;
};

export type QuickPlanOption = {
  id: string;
  title: string;
};

export type QuickPlanOccurrence = {
  occurrenceKey: string;
  label: string;
  currentStatus?: ActionRecordStatus;
  currentRevision?: number | null;
  currentNote?: string | null;
};

export type QuickPlanActionOption = {
  actionId: string;
  planId: string;
  title: string;
  planTitle: string;
  doneWhen?: string | null;
  flexible?: boolean;
};

export type QuickPlanActionSaved = {
  actionId: string;
  title: string;
  day: string;
  occurrenceKey: string;
  status: 'DONE' | 'PARTIAL' | 'SKIPPED';
  previousStatus: ActionRecordStatus;
  note: string | null;
  actualMinutes: number | null;
  revision: number | null;
};

type Props = {
  open: boolean;
  initialActivity?: QuickActivityOption | null;
  initialPlanActionId?: string | null;
  todayIso: string;
  selectedDate?: string;
  activities?: QuickActivityOption[];
  planActions?: QuickPlanActionOption[];
  resolvePlanActionOccurrences?: (actionId: string, day: string) => QuickPlanOccurrence[];
  plans?: QuickPlanOption[];
  onClose: () => void;
  onLogged: (log: LifeActivityLogDto) => void;
  onPlanActionSaved?: (saved: QuickPlanActionSaved) => void;
  onConflict?: () => void;
};

function recordErrorCopy(code: string | null, status: number): string {
  if (code === 'STALE_RECORD') return 'Este registro cambió en otra pestaña o dispositivo. Actualizamos tu jornada.';
  if (code === 'ACTION_NOT_STARTED') return 'Esa acción todavía no empieza en esa fecha.';
  if (code === 'ACTION_ENDED') return 'Esa acción ya no está vigente para ese día.';
  if (code === 'NOT_AN_OCCASION') return 'Esta acción no estaba prevista para ese día.';
  if (code === 'FLEX_WEEK_CAP') return 'Ya completaste los registros previstos para esta semana.';
  if (code === 'FUTURE_EXECUTION_DATE') return 'Podrás registrar lo ocurrido cuando llegue este día.';
  if (status === 403) return 'Esta semana ya está cerrada. Puedes consultar sus registros.';
  return 'No pudimos guardar el registro. Inténtalo de nuevo.';
}

function statusShortLabel(status?: ActionRecordStatus): string {
  if (status === 'DONE') return 'Realizada';
  if (status === 'PARTIAL') return 'Parcial';
  if (status === 'SKIPPED') return 'No realizada';
  if (status === 'NOT_APPLICABLE') return 'No correspondía';
  return 'Sin registro';
}

export function QuickCaptureSheet({
  open,
  initialActivity = null,
  initialPlanActionId = null,
  todayIso,
  selectedDate,
  activities = [],
  planActions = [],
  resolvePlanActionOccurrences,
  plans = [],
  onClose,
  onLogged,
  onPlanActionSaved,
  onConflict,
}: Props) {
  const effectiveDefaultDay = selectedDate && selectedDate <= todayIso ? selectedDate : todayIso;
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [selectedPlanActionId, setSelectedPlanActionId] = useState<string | null>(null);
  const [selectedOccurrenceKey, setSelectedOccurrenceKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(effectiveDefaultDay);
  const [status, setStatus] = useState<'DONE' | 'PARTIAL' | 'SKIPPED'>('DONE');
  const [minutesText, setMinutesText] = useState('');
  const [linkedPlanId, setLinkedPlanId] = useState('');
  const [note, setNote] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [changingChoice, setChangingChoice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const activePlanAction = useMemo(
    () => (selectedPlanActionId ? planActions.find((a) => a.actionId === selectedPlanActionId) ?? null : null),
    [selectedPlanActionId, planActions],
  );

  const resolvedOccurrences = useMemo<QuickPlanOccurrence[]>(() => {
    if (!activePlanAction) return [];
    if (resolvePlanActionOccurrences) {
      return resolvePlanActionOccurrences(activePlanAction.actionId, day);
    }
    return [{ occurrenceKey: 'default', label: 'Sesión del día', currentRevision: null }];
  }, [activePlanAction, day, resolvePlanActionOccurrences]);

  const needsExplicitOccurrenceChoice = Boolean(activePlanAction && resolvedOccurrences.length > 1);

  const chosenOccurrence = useMemo<QuickPlanOccurrence | null>(() => {
    if (!activePlanAction) return null;
    if (resolvedOccurrences.length === 1) return resolvedOccurrences[0] ?? null;
    if (resolvedOccurrences.length > 1) {
      return resolvedOccurrences.find((occ) => occ.occurrenceKey === selectedOccurrenceKey) ?? null;
    }
    return {
      occurrenceKey: creationOccurrenceKey(day, []),
      label: 'Sesión del día',
      currentRevision: null,
    };
  }, [activePlanAction, resolvedOccurrences, selectedOccurrenceKey, day]);

  useEffect(() => {
    if (!open) return;
    submitLockRef.current = false;
    setDay(effectiveDefaultDay);
    setStatus('DONE');
    setMinutesText('');
    setLinkedPlanId('');
    setNote('');
    setDetailsOpen(false);
    setChangingChoice(false);
    setError(null);
    setBusy(false);

    if (initialPlanActionId) {
      const action = planActions.find((a) => a.actionId === initialPlanActionId) ?? null;
      setSelectedPlanActionId(action ? action.actionId : null);
      setSelectedActivityId(null);
      setSelectedOccurrenceKey(null);
      setTitle(action ? action.title : '');
    } else if (initialActivity) {
      setSelectedActivityId(initialActivity.id);
      setSelectedPlanActionId(null);
      setSelectedOccurrenceKey(null);
      setTitle(initialActivity.name);
    } else {
      setSelectedActivityId(null);
      setSelectedPlanActionId(null);
      setSelectedOccurrenceKey(null);
      setTitle('');
    }
  }, [open, initialActivity, initialPlanActionId, effectiveDefaultDay, planActions]);

  // When switching day or action, clear stale occurrence selection if no longer present
  useEffect(() => {
    if (!activePlanAction) {
      setSelectedOccurrenceKey(null);
      return;
    }
    if (resolvedOccurrences.length === 1) {
      const only = resolvedOccurrences[0]!;
      setSelectedOccurrenceKey(only.occurrenceKey);
      if (only.currentNote && !note) setNote(only.currentNote);
    } else if (
      selectedOccurrenceKey &&
      !resolvedOccurrences.some((occ) => occ.occurrenceKey === selectedOccurrenceKey)
    ) {
      setSelectedOccurrenceKey(null);
    }
  }, [activePlanAction, resolvedOccurrences, selectedOccurrenceKey, note]);

  function pickHabitual(act: QuickActivityOption) {
    setError(null);
    if (selectedActivityId === act.id) {
      setSelectedActivityId(null);
      setTitle('');
      return;
    }
    setSelectedPlanActionId(null);
    setSelectedOccurrenceKey(null);
    setSelectedActivityId(act.id);
    setTitle(act.name);
  }

  function pickPlanAction(action: QuickPlanActionOption) {
    setError(null);
    if (selectedPlanActionId === action.actionId) {
      setSelectedPlanActionId(null);
      setSelectedOccurrenceKey(null);
      setTitle('');
      return;
    }
    setSelectedActivityId(null);
    setSelectedPlanActionId(action.actionId);
    setSelectedOccurrenceKey(null);
    setTitle(action.title);
  }

  async function handleSaveLog() {
    const token = getAccessToken();
    if (!token || busy || submitLockRef.current) return;
    if (day > todayIso) {
      setError('Podrás registrar lo ocurrido cuando llegue este día.');
      return;
    }

    const parsedMinutes = minutesText.trim() ? Number(minutesText.trim()) : null;
    if (
      parsedMinutes !== null &&
      (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 1440)
    ) {
      setError('Si indicas duración, usa un número de minutos entre 1 y 1440.');
      return;
    }

    if (activePlanAction) {
      if (needsExplicitOccurrenceChoice && !chosenOccurrence) {
        setError('Elige a cuál de las sesiones del día corresponde este registro.');
        return;
      }
      const occ = chosenOccurrence ?? {
        occurrenceKey: creationOccurrenceKey(day, []),
        label: 'Sesión del día',
        currentRevision: null,
      };
      const occKey = occurrenceKeyOf(occ);
      const expectedRevision = expectedRevisionOf({ revision: occ.currentRevision });
      const previousStatus: ActionRecordStatus = occ.currentStatus ?? 'PENDING';

      submitLockRef.current = true;
      setBusy(true);
      setError(null);
      try {
        const saved = await saveRecord(token, {
          actionId: activePlanAction.actionId,
          day,
          occurrenceKey: occKey === 'default' ? undefined : occKey,
          status,
          note: note.trim() ? note.trim() : undefined,
          actualMinutes: parsedMinutes,
          expectedRevision,
        });
        onPlanActionSaved?.({
          actionId: activePlanAction.actionId,
          title: activePlanAction.title,
          day,
          occurrenceKey: occKey,
          status,
          previousStatus,
          note: note.trim() || null,
          actualMinutes: parsedMinutes,
          revision: typeof saved?.revision === 'number' ? saved.revision : null,
        });
        onClose();
      } catch (err) {
        if (err instanceof JourneyApiError) {
          setError(recordErrorCopy(err.code, err.status));
          if (err.status === 409) onConflict?.();
        } else {
          setError('No pudimos guardar el registro. Inténtalo de nuevo.');
        }
      } finally {
        submitLockRef.current = false;
        setBusy(false);
      }
      return;
    }

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Indica qué actividad quieres registrar.');
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    setError(null);
    const res = await saveLifeActivityLog(token, {
      day,
      source: selectedActivityId ? 'HABITUAL' : 'SPONTANEOUS',
      lifeActivityId: selectedActivityId,
      title: cleanTitle,
      status,
      actualMinutes: parsedMinutes,
      note: note.trim() || null,
      linkedPlanId: linkedPlanId || null,
    });
    submitLockRef.current = false;
    setBusy(false);
    if (!res.ok || !res.log) {
      setError(res.message ?? 'No pudimos guardar el registro. Inténtalo de nuevo.');
      return;
    }
    onLogged(res.log);
    onClose();
  }

  const canSubmit = activePlanAction
    ? !needsExplicitOccurrenceChoice || Boolean(chosenOccurrence)
    : title.trim().length > 0;

  const knownActivity = Boolean(initialActivity && selectedActivityId === initialActivity.id && !changingChoice);
  const knownPlanAction = Boolean(initialPlanActionId && selectedPlanActionId === initialPlanActionId && !changingChoice);
  const hidePicker = (knownActivity || knownPlanAction) && !changingChoice;
  const knownLabel = activePlanAction?.title ?? (selectedActivityId ? title : '');

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
      title="Registrar actividad"
      description={
        hidePicker && knownLabel
          ? knownLabel
          : activePlanAction
            ? `Acción de tu plan «${activePlanAction.planTitle}».`
            : 'Elige una actividad habitual, una acción de tu plan o escribe una nueva.'
      }
      actions={
        <div className={styles.footer}>
          <Button
            variant="primary"
            size="lg"
            block
            loading={busy}
            loadingLabel="Guardando registro…"
            disabled={!canSubmit}
            onClick={() => void handleSaveLog()}
          >
            Guardar registro
          </Button>
          <Button variant="ghost" block disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
        </div>
      }
    >
      <div className={styles.body}>
        {hidePicker && knownLabel ? (
          <div className={styles.selectedPlanBox}>
            <div className={styles.selectedPlanHead}>
              <strong>{knownLabel}</strong>
              <button
                type="button"
                className={styles.clearSelectionBtn}
                onClick={() => setChangingChoice(true)}
              >
                Cambiar
              </button>
            </div>
            {activePlanAction?.doneWhen ? (
              <p className={styles.planCriterion}>
                <strong>Criterio:</strong> {activePlanAction.doneWhen}
              </p>
            ) : null}
          </div>
        ) : null}

        {!hidePicker && planActions.length > 0 ? (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Acciones de tus planes</span>
            <div className={styles.chipRow} role="group" aria-label="Acciones de tus planes">
              {planActions.slice(0, 6).map((action) => {
                const active = selectedPlanActionId === action.actionId;
                return (
                  <button
                    key={action.actionId}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.chip} ${styles.chipPlan} ${active ? styles.chipPlanActive : ''}`}
                    onClick={() => pickPlanAction(action)}
                  >
                    <Target size={14} aria-hidden="true" />
                    <span>{action.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {!hidePicker && activities.length > 0 ? (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>De tu rutina habitual</span>
            <div className={styles.chipRow} role="group" aria-label="Actividades de tu rutina habitual">
              {activities.slice(0, 8).map((act) => {
                const active = selectedActivityId === act.id;
                const accent = act.type ? typeColor(act.type) : undefined;
                return (
                  <button
                    key={act.id}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                    onClick={() => pickHabitual(act)}
                  >
                    {act.type ? (
                      <span style={{ color: active ? 'var(--mk-gold)' : accent, display: 'inline-flex' }} aria-hidden="true">
                        <TypeMark type={act.type} size={14} />
                      </span>
                    ) : null}
                    <span>{act.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {!hidePicker && !activePlanAction ? (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>¿Qué actividad quieres registrar?</span>
            <input
              type="text"
              className={styles.input}
              maxLength={140}
              placeholder="Ej. Salir a caminar, leer 20 minutos…"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (selectedActivityId) setSelectedActivityId(null);
              }}
            />
          </label>
        ) : !hidePicker && activePlanAction ? (
          <div className={styles.selectedPlanBox}>
            <div className={styles.selectedPlanHead}>
              <strong>{activePlanAction.title}</strong>
              <button
                type="button"
                className={styles.clearSelectionBtn}
                onClick={() => {
                  setSelectedPlanActionId(null);
                  setSelectedOccurrenceKey(null);
                  setTitle('');
                  setChangingChoice(true);
                }}
              >
                Cambiar
              </button>
            </div>
            {activePlanAction.doneWhen ? (
              <p className={styles.planCriterion}>
                <strong>Criterio:</strong> {activePlanAction.doneWhen}
              </p>
            ) : null}
            {activePlanAction.flexible ? (
              <p className={styles.planSub}>Acción flexible: el registro se guardará en la fecha elegida.</p>
            ) : null}
          </div>
        ) : null}

        {needsExplicitOccurrenceChoice ? (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Elige la sesión de este día</span>
            <div className={styles.occurrenceList} role="radiogroup" aria-label="Sesiones previstas en esta fecha">
              {resolvedOccurrences.map((occ) => {
                const picked = selectedOccurrenceKey === occ.occurrenceKey;
                return (
                  <button
                    key={occ.occurrenceKey}
                    type="button"
                    role="radio"
                    aria-checked={picked}
                    className={`${styles.occurrenceBtn} ${picked ? styles.occurrenceBtnActive : ''}`}
                    onClick={() => {
                      setSelectedOccurrenceKey(occ.occurrenceKey);
                      setError(null);
                    }}
                  >
                    <strong>{occ.label}</strong>
                    <span>{statusShortLabel(occ.currentStatus)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className={styles.field}>
          <span className={styles.fieldLabel}>¿Cómo resultó?</span>
          <div className={styles.statusRow} role="radiogroup" aria-label="Estado del registro">
            <button
              type="button"
              role="radio"
              aria-checked={status === 'DONE'}
              className={`${styles.statusBtn} ${status === 'DONE' ? styles.statusBtnDone : ''}`}
              onClick={() => setStatus('DONE')}
            >
              <Check size={15} aria-hidden="true" />
              <span>Realizada</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={status === 'PARTIAL'}
              className={`${styles.statusBtn} ${status === 'PARTIAL' ? styles.statusBtnPartial : ''}`}
              onClick={() => setStatus('PARTIAL')}
            >
              <Contrast size={15} aria-hidden="true" />
              <span>Parcial</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={status === 'SKIPPED'}
              className={`${styles.statusBtn} ${status === 'SKIPPED' ? styles.statusBtnSkipped : ''}`}
              onClick={() => setStatus('SKIPPED')}
            >
              <Minus size={15} aria-hidden="true" />
              <span>No realizada</span>
            </button>
          </div>
        </div>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            {day < todayIso ? 'Fecha, día anterior' : 'Fecha'}
          </span>
          <input
            type="date"
            max={todayIso}
            className={styles.input}
            value={day}
            onChange={(event) => {
              setDay(event.target.value);
              setError(null);
            }}
          />
        </label>

        <button
          type="button"
          className={styles.detailsToggle}
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((openDetails) => !openDetails)}
        >
          {detailsOpen ? 'Ocultar duración y nota' : 'Añadir duración o nota'}
        </button>

        {detailsOpen ? (
          <div className={styles.detailsBlock}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Duración en minutos (opcional)</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                className={styles.input}
                placeholder="Ej. 30"
                value={minutesText}
                onChange={(event) => setMinutesText(event.target.value)}
              />
            </label>

            {!activePlanAction && plans.length > 0 ? (
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Relacionar con un plan (opcional)</span>
                <select
                  className={styles.select}
                  value={linkedPlanId}
                  onChange={(event) => setLinkedPlanId(event.target.value)}
                >
                  <option value="">Ninguno</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Nota (opcional)</span>
              <textarea
                className={styles.textarea}
                rows={2}
                maxLength={activePlanAction ? 400 : 1500}
                placeholder="Añade contexto si te sirve recordarlo."
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          </div>
        ) : null}

        <p className={styles.helper}>
          {activePlanAction
            ? 'Se guarda en el seguimiento de tu plan para la fecha indicada.'
            : 'Se guarda en tu historial sin cambiar tu rutina.'}
        </p>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
