'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { SelectField, TextField } from '@/components/ui/Field';
import { clockLabel } from '@/lib/life/blocks';
import { ClockField, DayPicker, DayPresets, DurationParts } from '@/components/life/ClockField';
import { COMMITMENT_COPY, TRACKING_COPY, TYPE_LABEL } from '@/lib/life/catalog';
import { looksLikeRestName, openingQuestion } from '@/lib/life/copy';
import { openingShape } from '@/lib/life/agenda';
import styles from '@/components/life/Fundacion.module.css';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type ClockRange, type Schedule } from '@/lib/life/model';
import { activityFieldError, inspectCountTimes, inspectSchedule, parseHoursInput, parseIntegerInput, type FieldIssue } from '@/lib/life/schedule-contract';
import { assignSessionDay, clearSessionClock, freeSessionCount, releaseSession, setSessionClock, spansNextDay } from '@/lib/life/schedule-edit';
import { formatMinutes, isTimedAnchor, parseClock, scheduleContribution } from '@/lib/life/time';

type Props = {
  activity: Activity | null;
  continueTo?: string | null;
  persistError?: string | null;
  onClose: () => void;
  onCommit: (activity: Activity) => Promise<boolean>;
  onRemove: () => void;
  onSaved?: (id: string) => void;
};

type ModeId = 'clock' | 'count' | 'hours' | 'days' | 'unquantified';

export function ActivitySheet({ activity, continueTo, persistError, onClose, onCommit, onRemove, onSaved }: Props) {
  const [draft, setDraft] = useState<Activity | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [fieldIssue, setFieldIssue] = useState<FieldIssue | null>(null);
  const [busy, setBusy] = useState(false);
  const [timesText, setTimesText] = useState('');
  const inspected = draft ? inspectSchedule(draft.schedule) : null;
  const weekly = draft ? contributionPreview(draft) : null;
  const weeklyTotal = weekly ? weekly.reserved + weekly.estimated : 0;
  const commitment = COMMITMENT_COPY.find((item) => item.id === draft?.commitment);
  const complete = inspected?.status === 'valid';
  const restHint = draft && looksLikeRestName(draft.name) && draft.role !== 'rest' && draft.type !== 'sleep';
  const suggested = Boolean(draft && !draft.configured && draft.schedule.kind !== 'unset');
  const timesInspect = draft?.schedule.kind === 'weekly_count' ? inspectCountTimes(timesText) : null;
  const invalid = inspected?.status === 'invalid' || timesInspect?.status === 'invalid';
  const canSave = Boolean(draft && !invalid && !busy);

  useEffect(() => {
    const next = activity ? structuredClone(activity) : null;
    if (next && next.schedule.kind === 'unset' && next.role !== 'metric') {
      const shape = openingShape(next);
      if (shape === 'clock') next.schedule = { kind: 'clock', ranges: [{ id: `${next.id}-r`, days: [], start: '', end: '', spansNextDay: false }] };
      if (shape === 'count') next.schedule = { kind: 'weekly_count', times: 0, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] };
      if (shape === 'days') next.schedule = { kind: 'duration', days: [], minutes: 0 };
      if (shape === 'hours') next.schedule = { kind: 'weekly_hours', minutes: 0 };
    }
    setDraft(next);
    setRenaming(false);
    setMoreOpen(false);
    setFieldIssue(null);
    setBusy(false);
    setTimesText(next?.schedule.kind === 'weekly_count' && next.schedule.times > 0 ? String(next.schedule.times) : '');
  }, [activity?.id]);

  function patchDraft(patch: Partial<Activity>) {
    setDraft((current) => (current ? { ...current, ...patch, id: current.id } : current));
    setFieldIssue(null);
  }

  function scheduleDraft(schedule: Schedule) {
    setDraft((current) => (current ? { ...current, schedule } : current));
    setFieldIssue(null);
  }

  async function finish() {
    if (!draft || invalid || busy) return;
    if (draft.schedule.kind === 'weekly_count') {
      const times = inspectCountTimes(timesText);
      if (times.status === 'invalid' && times.issue) {
        setFieldIssue(times.issue);
        return;
      }
    }
    const status = inspectSchedule(draft.schedule).status;
    if (status === 'invalid') {
      setFieldIssue(inspectSchedule(draft.schedule).issues[0] ?? null);
      return;
    }
    const next: Activity = {
      ...draft,
      configured: draft.incorporation === 'INCORPORATED' && (draft.role === 'metric' || status === 'valid'),
    };
    setBusy(true);
    const ok = await onCommit(next);
    setBusy(false);
    if (!ok) return;
    setRenaming(false);
    onSaved?.(next.id);
    if (!continueTo) onClose();
  }

  const description =
    draft?.catalogKey === 'recover'
      ? 'Tiempo de recuperación, distinto de tu sueño nocturno'
      : draft?.role === 'rest' && !draft.configured
        ? 'Empecemos por tu descanso'
        : draft
          ? TYPE_LABEL[draft.type]
          : undefined;
  const issue = fieldIssue ?? inspected?.issues[0] ?? null;

  return (
    <BottomSheet
      open={activity !== null}
      size="full"
      onOpenChange={(open) => {
        if (!open) {
          setRenaming(false);
          setMoreOpen(false);
          onClose();
        }
      }}
      title={draft?.name ?? 'Actividad'}
      description={description}
      actions={
        draft ? (
          <Button variant="secondary" className={styles.cta} onClick={() => void finish()} disabled={!canSave}>
            {busy ? 'Guardando' : draft.schedule.kind === 'clock' ? (draft.schedule.ranges.length > 1 ? 'Guardar horarios' : 'Guardar horario') : 'Guardar actividad'}
          </Button>
        ) : null
      }
    >
      {draft ? (
        <div className={styles.sheetGrid}>
          <p className={styles.sheetQuestion}>{openingQuestion(draft)}</p>
          {suggested ? (
            <p className={styles.searchHint}>Esto es una sugerencia. Confírmala o cámbiala antes de guardar.</p>
          ) : null}
          {restHint ? (
            <div className={styles.callout}>
              <p>Si este es tu descanso habitual, asígnalo al tipo Descanso. El requisito no se cumple solo por el nombre.</p>
              <Button variant="secondary" onClick={() => patchDraft({ type: 'sleep', role: 'rest', reviewGroup: 'rest_care' })}>
                Registrar como descanso
              </Button>
            </div>
          ) : null}
          <ScheduleFields
            schedule={draft.schedule}
            activityId={draft.id}
            role={draft.role}
            catalogKey={draft.catalogKey}
            issue={issue}
            timesText={timesText}
            activityName={draft.name}
            onTimesText={setTimesText}
            onSchedule={scheduleDraft}
          />
          {issue && issue.field !== 'times' ? (
            <p className={styles.incomplete} role="alert" data-field-error={issue.field} id={`${draft.id}-field-error`}>
              {activityFieldError(draft, issue)}
            </p>
          ) : null}
          {persistError ? (
            <p className={styles.incomplete} role="alert">
              {persistError}
            </p>
          ) : null}
          {weeklyTotal > 0 ? (
            <div className={styles.sheetTotal}>
              <span>Resumen de tu semana</span>
              <strong>{summaryPhrase(draft, weeklyTotal, weekly)}</strong>
            </div>
          ) : null}
          {!complete && !invalid ? <p className={styles.incomplete}>Faltan datos para guardar esta configuración.</p> : null}
          <button type="button" className={styles.rename} onClick={() => setMoreOpen((open) => !open)}>
            {moreOpen ? 'Ocultar opciones' : 'Más opciones'}
          </button>
          {moreOpen ? (
            <>
              {draft.role !== 'metric' ? (
                <>
                  <p className={styles.fieldLabel}>Importancia para ti</p>
                  <ChoiceGroup
                    value={draft.commitment}
                    onValueChange={(value) => patchDraft({ commitment: value as Activity['commitment'] })}
                    aria-label="Importancia"
                  >
                    {COMMITMENT_COPY.map((item) => (
                      <ChoiceOption key={item.id} value={item.id} title={item.title} description={item.text} />
                    ))}
                  </ChoiceGroup>
                  {commitment ? <p className={styles.hint}>{commitment.text}</p> : null}
                  <p className={styles.fieldLabel}>Seguimiento</p>
                  <ChoiceGroup
                    value={draft.tracking}
                    onValueChange={(value) => patchDraft({ tracking: value as Activity['tracking'] })}
                    aria-label="Seguimiento"
                  >
                    {TRACKING_COPY.map((item) => (
                      <ChoiceOption key={item.id} value={item.id} title={item.title} description={item.text} />
                    ))}
                  </ChoiceGroup>
                </>
              ) : null}
              {draft.role !== 'metric' ? (
                <SelectField
                  label="Ámbito diagnóstico, opcional"
                  value={draft.territory ?? ''}
                  onChange={(event) =>
                    patchDraft({
                      territory: (event.target.value || null) as Activity['territory'],
                    })
                  }
                >
                  <option value="">Sin asignar</option>
                  <option value="MENTALIDAD">Mentalidad</option>
                  <option value="FINANZAS">Finanzas</option>
                  <option value="RELACIONES">Relaciones</option>
                  <option value="SALUD_FISICA">Salud física</option>
                </SelectField>
              ) : null}
              <SelectField
                label="Clasificación"
                value={draft.type}
                onChange={(event) => {
                  const type = event.target.value as Activity['type'];
                  patchDraft({
                    type,
                    role: type === 'sleep' ? 'rest' : draft.role === 'metric' ? 'metric' : 'life',
                    reviewGroup:
                      type === 'sleep'
                        ? 'rest_care'
                        : type === 'work' || type === 'learning' || type === 'money'
                          ? 'work_study'
                          : type === 'food' || type === 'home'
                            ? 'food_home'
                            : type === 'social' || type === 'care'
                              ? 'relations'
                              : type === 'sport' || type === 'leisure'
                                ? 'sport_personal'
                                : 'transit_other',
                  });
                }}
              >
                {Object.entries(TYPE_LABEL).map(([type, label]) => (
                  <option key={type} value={type}>
                    {label}
                  </option>
                ))}
              </SelectField>
              {renaming ? (
                <TextField label="Nombre" value={draft.name} onChange={(event) => patchDraft({ name: event.target.value })} />
              ) : (
                <button type="button" className={styles.rename} onClick={() => setRenaming(true)}>
                  Cambiar nombre
                </button>
              )}
              {draft.incorporation === 'ASPIRATIONAL' ? (
                <Button variant="secondary" onClick={() => patchDraft({ incorporation: 'INCORPORATED' })}>
                  Incorporar a mi semana
                </Button>
              ) : (
                <button
                  type="button"
                  className={styles.rename}
                  onClick={() => patchDraft({ incorporation: 'ASPIRATIONAL', schedule: { kind: 'unset' }, configured: false })}
                >
                  Dejarla como deseo
                </button>
              )}
              <Button variant="ghost" onClick={onRemove}>
                Quitar de la semana
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
    </BottomSheet>
  );
}

function summaryPhrase(
  activity: Activity,
  total: number,
  weekly: { reserved: number; estimated: number } | null,
): string {
  const schedule = activity.schedule;
  if (schedule.kind === 'weekly_count') {
    const sessions = schedule.times === 1 ? '1 sesión' : `${schedule.times} sesiones`;
    return `${sessions} de ${formatMinutes(schedule.minutesEach)} durante la semana. Total: ${formatMinutes(total)}.`;
  }
  if (schedule.kind === 'clock' && weekly) {
    return `${formatMinutes(weekly.reserved)} con horario. Total: ${formatMinutes(total)}.`;
  }
  return `Total semanal derivado: ${formatMinutes(total)}.`;
}

function contributionPreview(activity: Activity): { reserved: number; estimated: number } {
  const fake = { ...activity, configured: true };
  const inspected = inspectSchedule(fake.schedule);
  if (inspected.status === 'invalid') {
    if (fake.schedule.kind === 'weekly_count') {
      return { reserved: 0, estimated: Math.max(0, fake.schedule.times) * Math.max(0, fake.schedule.minutesEach) };
    }
  }
  return scheduleContribution(fake);
}

function emptyClock(id: string, start = '', end = '', spansNextDay = false, days: number[] = []): Schedule {
  return { kind: 'clock', ranges: [{ id: `${id}-r`, days, start, end, spansNextDay }] };
}

function nextClockRange(previous: ClockRange | undefined, id: string): ClockRange {
  const start = previous?.end || '';
  const startMin = parseClock(start);
  const end = startMin == null ? '' : clockLabel(Math.min(startMin + 60, 23 * 60 + 55));
  return {
    id,
    days: [...(previous?.days ?? [])],
    start,
    end,
    spansNextDay: false,
  };
}

function modeOf(schedule: Schedule, role: Activity['role']): ModeId | 'unset' | 'metric' | 'window' {
  if (role === 'metric' || schedule.kind === 'metric') return 'metric';
  if (schedule.kind === 'unset') return 'unset';
  if (schedule.kind === 'unquantified') return 'unquantified';
  if (schedule.kind === 'clock') return 'clock';
  if (schedule.kind === 'weekly_count') return 'count';
  if (schedule.kind === 'duration') return 'days';
  if (schedule.kind === 'window') return 'window';
  return 'hours';
}

function ScheduleFields({
  schedule,
  activityId,
  role,
  catalogKey,
  issue,
  timesText,
  activityName,
  onTimesText,
  onSchedule,
}: {
  schedule: Schedule;
  activityId: string;
  role: Activity['role'];
  catalogKey: string | null;
  issue: FieldIssue | null;
  timesText: string;
  activityName: string;
  onTimesText: (value: string) => void;
  onSchedule: (schedule: Schedule) => void;
}) {
  if (role === 'metric') {
    if (schedule.kind !== 'metric') {
      return <p className={styles.muted}>Este indicador no ocupa un bloque en el calendario. Elige un objetivo para seguirlo.</p>;
    }
    return <MetricFields schedule={schedule} catalogKey={catalogKey} onSchedule={onSchedule} />;
  }

  const mode = modeOf(schedule, role);
  const stash = useRef<Partial<Record<ModeId, Schedule>>>({});

  function applyMode(next: ModeId) {
    if (mode === next) return;
    if (mode === 'clock' || mode === 'count' || mode === 'hours' || mode === 'days') stash.current[mode] = schedule;
    const saved = stash.current[next];
    if (saved) {
      onSchedule(saved);
      return;
    }
    if (next === 'unquantified') {
      onSchedule({ kind: 'unquantified' });
      return;
    }
    if (next === 'clock') {
      onSchedule(emptyClock(activityId, '', '', false, []));
      return;
    }
    if (next === 'days') {
      onSchedule({ kind: 'duration', days: role === 'rest' ? [1, 2, 3, 4, 5, 6, 7] : [], minutes: 0 });
      return;
    }
    if (next === 'count') {
      onSchedule({ kind: 'weekly_count', times: 0, minutesEach: 0, daysAllowed: [], moment: null, anchors: [] });
      return;
    }
    onSchedule({ kind: 'weekly_hours', minutes: 0 });
  }

  const modeLabel =
    mode === 'unquantified'
      ? 'Sin horario ni duración'
      : mode === 'clock'
        ? 'Días y horario'
        : mode === 'count'
          ? 'Varias veces por semana'
          : mode === 'hours'
            ? 'Tiempo semanal'
            : mode === 'days'
              ? 'Días sin hora fija'
              : 'Sin definir';

  return (
    <div className={styles.sheetGrid}>
      {role === 'rest' ? (
        <ChoiceGroup
          value={mode === 'clock' ? 'clock' : mode === 'days' ? 'days' : mode === 'unquantified' ? 'unquantified' : null}
          onValueChange={(value) => applyMode(value as ModeId)}
          aria-label="Cómo sueles dormir"
        >
          <ChoiceOption value="clock" title="Tengo un horario parecido cada día" description="Indica desde y hasta, incluso si cruza medianoche." />
          <ChoiceOption value="days" title="Mi horario cambia, pero conozco aproximadamente cuánto duermo" description="Horas y minutos por día, sin una hora fija." />
          <ChoiceOption value="unquantified" title="Mi descanso varía (sin duración indicada)" description="Queda reconocido en tu punto de partida. Puedes organizarlo cuando quieras." />
        </ChoiceGroup>
      ) : mode === 'window' ? null : (
        <details className={styles.details}>
          <summary>Cambiar forma de organizar. Ahora: {modeLabel}</summary>
          <ChoiceGroup value={mode === 'unset' ? null : mode} onValueChange={(value) => applyMode(value as ModeId)} aria-label="Cómo organizas esta actividad">
            <ChoiceOption value="clock" title="Días y horario" description="Elige los días y la hora de inicio y de fin." />
            <ChoiceOption value="count" title="Varias veces por semana" description="Cuántas sesiones y cuánto dura cada una." />
            <ChoiceOption value="hours" title="Tiempo semanal" description="Un total de la semana, sin día ni hora." />
            <ChoiceOption value="days" title="Días sin hora fija" description="Una duración en los días que elijas." />
            <ChoiceOption value="unquantified" title="Sin horario ni duración por ahora" description="Queda reconocida sin contar minutos ni fijar un horario." />
          </ChoiceGroup>
        </details>
      )}
      {schedule.kind === 'unquantified' ? (
        <p className={styles.muted}>
          Está bien dejarlo así. No se inventan minutos ni se suma al análisis de horas; podrás organizarlo cuando quieras.
        </p>
      ) : null}
      {schedule.kind === 'clock' ? (
        <>
          {schedule.ranges.map((range) => (
            <ClockRangeEditor
              key={range.id}
              range={range}
              rest={role === 'rest'}
              onChange={(next) => onSchedule({ ...schedule, ranges: schedule.ranges.map((item) => (item.id === range.id ? next : item)) })}
              onRemove={
                schedule.ranges.length > 1
                  ? () => onSchedule({ ...schedule, ranges: schedule.ranges.filter((item) => item.id !== range.id) })
                  : undefined
              }
            />
          ))}
          {role === 'rest' && schedule.ranges.length === 1 ? (
            <button
              type="button"
              className={styles.rename}
              onClick={() => {
                const first = schedule.ranges[0];
                const weekdayDays = first.days.filter((day) => day <= 5);
                const weekendDays = first.days.filter((day) => day >= 6);
                const weekdays = weekdayDays.length ? weekdayDays : [1, 2, 3, 4, 5];
                const weekend = weekendDays.length ? weekendDays : [6, 7];
                onSchedule({
                  ...schedule,
                  ranges: [
                    { ...first, days: weekdays },
                    { id: `${activityId}-weekend`, days: weekend, start: '', end: '', spansNextDay: false },
                  ],
                });
              }}
            >
              Otro horario el fin de semana
            </button>
          ) : null}
          {role !== 'rest' || schedule.ranges.length > 1 ? (
            <button
              type="button"
              className={styles.rename}
              onClick={() =>
                onSchedule({
                  ...schedule,
                  ranges: [...schedule.ranges, nextClockRange(schedule.ranges.at(-1), `${activityId}-${schedule.ranges.length + 1}`)],
                })
              }
            >
              Añadir otro intervalo
            </button>
          ) : null}
        </>
      ) : null}
      {schedule.kind === 'duration' ? (
        <>
          <DurationParts
            label={role === 'rest' ? 'Descanso cada día' : 'Duración cada día elegido'}
            minutes={schedule.minutes}
            onChange={(minutes) => onSchedule({ ...schedule, minutes })}
          />
          <p className={styles.fieldLabel}>Días</p>
          <DayPresets days={schedule.days} onChange={(days) => onSchedule({ ...schedule, days })} />
          <DayPicker days={schedule.days} onChange={(days) => onSchedule({ ...schedule, days })} />
          <p className={styles.muted}>Total semanal derivado: {formatMinutes(schedule.minutes * schedule.days.length)}.</p>
        </>
      ) : null}
      {schedule.kind === 'weekly_hours' ? (
        <HoursField
          minutes={schedule.minutes}
          error={issue?.field === 'minutes' ? issue.message : undefined}
          onMinutes={(minutes) => onSchedule({ ...schedule, minutes })}
        />
      ) : null}
      {schedule.kind === 'weekly_count' ? (
        <CountFields
          schedule={schedule}
          activityId={activityId}
          timesText={timesText}
          timesError={issue?.field === 'times' ? activityFieldError({ name: activityName } as Activity, issue) : undefined}
          onTimesText={onTimesText}
          onSchedule={onSchedule}
        />
      ) : null}
      {schedule.kind === 'window' ? (
        <>
          <p className={styles.muted}>
            Puedo hacerlo entre las {schedule.windowStart} y las {schedule.windowEnd}. Eso es la ventana disponible, no el tiempo ocupado.
          </p>
          <DayPicker days={schedule.days} onChange={(days) => onSchedule({ ...schedule, days })} />
        </>
      ) : null}
    </div>
  );
}

function HoursField({
  minutes,
  error,
  onMinutes,
}: {
  minutes: number;
  error?: string;
  onMinutes: (minutes: number) => void;
}) {
  const [raw, setRaw] = useState(minutes > 0 ? String(minutes / 60) : '');
  useEffect(() => {
    setRaw(minutes > 0 ? String(minutes / 60) : '');
  }, [minutes]);
  return (
    <TextField
      label="Horas por semana, sin distribución concreta"
      inputMode="decimal"
      value={raw}
      error={error}
      onChange={(event) => {
        const next = event.target.value;
        setRaw(next);
        const parsed = parseHoursInput(next);
        if (parsed.kind === 'empty') onMinutes(0);
        if (parsed.kind === 'minutes') onMinutes(parsed.minutes);
      }}
    />
  );
}

function CountFields({
  schedule,
  activityId,
  timesText,
  timesError,
  onTimesText,
  onSchedule,
}: {
  schedule: Extract<Schedule, { kind: 'weekly_count' }>;
  activityId: string;
  timesText: string;
  timesError?: string;
  onTimesText: (value: string) => void;
  onSchedule: (schedule: Schedule) => void;
}) {
  const free = freeSessionCount(schedule);
  return (
    <>
      <TextField
        label="¿Cuántas veces por semana?"
        inputMode="numeric"
        autoComplete="off"
        value={timesText}
        error={timesError}
        aria-invalid={Boolean(timesError)}
        onChange={(event) => {
          const raw = event.target.value;
          onTimesText(raw);
          const parsed = parseIntegerInput(raw);
          if (parsed.kind === 'empty') {
            onSchedule({ ...schedule, times: 0 });
            return;
          }
          if (parsed.kind === 'number') {
            onSchedule({ ...schedule, times: parsed.value });
          }
        }}
      />
      <DurationParts
        label="Duración de cada sesión"
        minutes={schedule.minutesEach}
        onChange={(minutesEach) => onSchedule({ ...schedule, minutesEach })}
        maxHours={24}
      />
      <p className={styles.fieldLabel}>¿Qué días podrías hacerlo?</p>
      <p className={styles.hint}>Estos son días posibles, no días ya asignados.</p>
      <DayPicker days={schedule.daysAllowed} onChange={(daysAllowed) => onSchedule({ ...schedule, daysAllowed })} />
      <SelectField
        label="Preferencia de horario"
        value={schedule.moment ?? ''}
        onChange={(event) => {
          const value = event.target.value;
          const moment = value === 'morning' || value === 'afternoon' || value === 'evening' ? value : null;
          onSchedule({ ...schedule, moment });
        }}
      >
        <option value="">Sin preferencia</option>
        <option value="morning">Mañana</option>
        <option value="afternoon">Tarde</option>
        <option value="evening">Noche</option>
      </SelectField>
      <p className={styles.muted}>
        {free === 0 ? 'Todas las sesiones tienen un día.' : free === 1 ? 'Queda 1 sesión sin día.' : `Quedan ${free} sesiones sin día.`} Total
        derivado: {formatMinutes(schedule.times * schedule.minutesEach)}.
      </p>
      {schedule.anchors.map((anchor) => (
        <div key={anchor.id} className={styles.sessionRow}>
          <p>
            {DAY_LABEL[anchor.day]}
            {isTimedAnchor(anchor) ? `, ${anchor.start} a ${anchor.end}` : ', sin hora todavía'}
          </p>
          <div className={styles.sessionActions}>
            {isTimedAnchor(anchor) ? (
              <button type="button" className={styles.rename} onClick={() => onSchedule(clearSessionClock(schedule, anchor.id))}>
                Quitar hora
              </button>
            ) : (
              <div className={styles.clockRow}>
                <ClockField
                  label="Desde"
                  value={anchor.start}
                  onChange={(start) => onSchedule(setSessionClock(schedule, anchor.id, start, anchor.end))}
                />
                <ClockField
                  label="Hasta"
                  value={anchor.end}
                  onChange={(end) => onSchedule(setSessionClock(schedule, anchor.id, anchor.start, end))}
                />
              </div>
            )}
            <button type="button" className={styles.rename} onClick={() => onSchedule(releaseSession(schedule, anchor.id))}>
              Dejar flexible
            </button>
          </div>
        </div>
      ))}
      {free > 0 ? (
        <div className={styles.weekdays} role="group" aria-label="Asignar una sesión a un día">
          {schedule.daysAllowed.map((day) => (
            <button key={day} type="button" className={styles.day} onClick={() => onSchedule(assignSessionDay(schedule, activityId, day))}>
              {DAY_SHORT[day]}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

function MetricFields({
  schedule,
  catalogKey,
  onSchedule,
}: {
  schedule: Extract<Schedule, { kind: 'metric' }>;
  catalogKey: string | null;
  onSchedule: (schedule: Schedule) => void;
}) {
  const unit = metricUnit(schedule.unit, catalogKey);
  const period = 'cada día';
  return (
    <div className={styles.sheetGrid}>
      <p className={styles.muted}>Este indicador no ocupa un bloque en el calendario. No cuenta como actividad de tiempo.</p>
      <p className={styles.activityMeta}>
        Unidad: {unit.label}. Periodicidad: {period}.
      </p>
      {unit.kind === 'duration' ? (
        <DurationParts
          label="Objetivo diario"
          minutes={schedule.targetValue ?? 0}
          onChange={(minutes) => onSchedule({ ...schedule, targetValue: minutes, targetOp: schedule.targetOp ?? 'at_least' })}
        />
      ) : (
        <TextField
          label={`Objetivo, ${unit.label} ${period}`}
          inputMode="decimal"
          value={unit.fromStored(schedule.targetValue)}
          onChange={(event) => onSchedule({ ...schedule, targetValue: unit.toStored(event.target.value) })}
        />
      )}
      <div className={styles.modes}>
        <button
          type="button"
          className={schedule.targetOp === 'at_least' ? styles.modeOn : styles.mode}
          onClick={() => onSchedule({ ...schedule, targetOp: 'at_least' })}
        >
          Alcanzar un mínimo
        </button>
        <button
          type="button"
          className={schedule.targetOp === 'at_most' ? styles.modeOn : styles.mode}
          onClick={() => onSchedule({ ...schedule, targetOp: 'at_most' })}
        >
          No superar un máximo
        </button>
      </div>
    </div>
  );
}

function metricUnit(unit: string, catalogKey: string | null) {
  if (unit === 'ml' || catalogKey === 'water') {
    return {
      kind: 'liters' as const,
      label: 'litros',
      fromStored: (value: number | null) => (value == null ? '' : String(value / 1000)),
      toStored: (raw: string) => (raw === '' ? null : Math.round(Number(raw) * 1000)),
    };
  }
  if (unit === 'min' || catalogKey === 'sleep-log') {
    return {
      kind: 'duration' as const,
      label: 'horas y minutos',
      fromStored: (value: number | null) => String(value ?? 0),
      toStored: (raw: string) => (raw === '' ? null : Number(raw)),
    };
  }
  return {
    kind: 'count' as const,
    label: unit || 'unidades',
    fromStored: (value: number | null) => (value == null ? '' : String(value)),
    toStored: (raw: string) => (raw === '' ? null : Number(raw)),
  };
}

function ClockRangeEditor({
  range,
  rest = false,
  onChange,
  onRemove,
}: {
  range: ClockRange;
  rest?: boolean;
  onChange: (range: ClockRange) => void;
  onRemove?: () => void;
}) {
  function setEnd(end: string) {
    onChange({ ...range, end, spansNextDay: spansNextDay(range.start, end) });
  }
  const startMin = parseClock(range.start);
  const endMin = parseClock(range.end);
  const duration =
    startMin !== null && endMin !== null
      ? range.spansNextDay
        ? 1440 - startMin + endMin
        : Math.max(0, endMin - startMin)
      : 0;
  return (
    <div className={styles.sheetGrid}>
      <div className={styles.clockRow}>
        <ClockField
          label={rest ? 'Me acuesto' : 'Desde'}
          value={range.start}
          onChange={(start) => onChange({ ...range, start, spansNextDay: spansNextDay(start, range.end) })}
        />
        <ClockField label={rest ? 'Me levanto' : 'Hasta'} value={range.end} onChange={setEnd} />
      </div>
      {range.spansNextDay ? (
        <p className={styles.okLine}>
          {rest
            ? `${formatMinutes(duration)}, hasta el día siguiente`
            : `Hasta las ${range.end} del día siguiente. ${formatMinutes(duration)} de actividad, contados una sola vez.`}
        </p>
      ) : duration > 0 ? (
        <p className={styles.muted}>{formatMinutes(duration)} cada día elegido.</p>
      ) : null}
      <p className={styles.fieldLabel}>{rest ? 'Noches de inicio' : 'Días habituales'}</p>
      <DayPresets days={range.days} onChange={(days) => onChange({ ...range, days })} />
      <DayPicker days={range.days} onChange={(days) => onChange({ ...range, days })} />
      {onRemove ? (
        <button type="button" className={styles.rename} onClick={onRemove}>
          Quitar este intervalo
        </button>
      ) : null}
    </div>
  );
}
