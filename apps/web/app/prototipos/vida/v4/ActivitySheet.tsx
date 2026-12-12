'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { SelectField, TextField } from '@/components/ui/Field';
import { clockLabel } from './blocks';
import { ClockField, DurationParts } from './ClockField';
import { COMMITMENT_COPY, TRACKING_COPY, TYPE_LABEL } from './catalog';
import { looksLikeRestName, scheduleIsComplete } from './copy';
import styles from './Fundacion.module.css';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type ClockRange, type Schedule } from './model';
import { assignSessionDay, clearSessionClock, freeSessionCount, releaseSession, setSessionClock, spansNextDay } from './schedule-edit';
import { formatMinutes, isTimedAnchor, parseClock, scheduleContribution } from './time';

type Props = {
  activity: Activity | null;
  continueTo?: string | null;
  onClose: () => void;
  onPatch: (patch: Partial<Activity>) => void;
  onSchedule: (schedule: Schedule) => void;
  onRemove: () => void;
  onSaved?: (id: string) => void;
};

type ModeId = 'clock' | 'count' | 'hours' | 'days';

export function ActivitySheet({ activity, continueTo, onClose, onPatch, onSchedule, onRemove, onSaved }: Props) {
  const [renaming, setRenaming] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const weekly = activity ? scheduleContribution(activity) : null;
  const weeklyTotal = weekly ? weekly.reserved + weekly.estimated : 0;
  const commitment = COMMITMENT_COPY.find((item) => item.id === activity?.commitment);
  const complete = activity ? scheduleIsComplete(activity) : false;
  const restHint = activity && looksLikeRestName(activity.name) && activity.role !== 'rest' && activity.type !== 'sleep';
  const suggested = Boolean(activity && !activity.configured && activity.schedule.kind !== 'unset');
  const canSave = Boolean(activity && (activity.incorporation !== 'INCORPORATED' || activity.role === 'metric' || complete));

  useEffect(() => {
    setRenaming(false);
    setMoreOpen(false);
  }, [activity?.id]);

  function finish() {
    if (!activity || !canSave) return;
    if (activity.incorporation === 'INCORPORATED') onPatch({ configured: true });
    setRenaming(false);
    onSaved?.(activity.id);
    if (!continueTo) onClose();
  }

  const description =
    activity?.role === 'rest' && !activity.configured
      ? 'Empecemos por tu descanso'
      : activity
        ? TYPE_LABEL[activity.type]
        : undefined;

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
      title={activity?.name ?? 'Actividad'}
      description={description}
      actions={
        activity ? (
          <Button variant="secondary" className={styles.cta} onClick={finish} disabled={!canSave}>
            {continueTo ? 'Guardar y continuar' : 'Guardar'}
          </Button>
        ) : null
      }
    >
      {activity ? (
        <div className={styles.sheetGrid}>
          {activity.role === 'rest' ? (
            <p className={styles.sheetQuestion}>¿Cómo sueles dormir?</p>
          ) : activity.role !== 'metric' ? (
            <p className={styles.sheetQuestion}>¿Cómo sueles organizar esta actividad?</p>
          ) : (
            <p className={styles.sheetQuestion}>¿Qué dato quieres registrar?</p>
          )}
          {suggested ? (
            <p className={styles.searchHint}>Esto es una sugerencia. Confírmala o cámbiala antes de guardar.</p>
          ) : null}
          {restHint ? (
            <div className={styles.callout}>
              <p>Si este es tu descanso habitual, asígnalo al tipo Descanso. El requisito no se cumple solo por el nombre.</p>
              <Button variant="secondary" onClick={() => onPatch({ type: 'sleep', role: 'rest', reviewGroup: 'rest_care' })}>
                Registrar como descanso
              </Button>
            </div>
          ) : null}
          <ScheduleFields
            schedule={activity.schedule}
            activityId={activity.id}
            role={activity.role}
            catalogKey={activity.catalogKey}
            onSchedule={onSchedule}
          />
          {activity.role !== 'metric' ? (
            <>
              <p className={styles.fieldLabel}>¿Qué importancia tiene esta actividad para ti?</p>
              <ChoiceGroup
                value={activity.commitment}
                onValueChange={(value) => onPatch({ commitment: value as Activity['commitment'] })}
                aria-label="Importancia"
              >
                {COMMITMENT_COPY.map((item) => (
                  <ChoiceOption key={item.id} value={item.id} title={item.title} description={item.text} />
                ))}
              </ChoiceGroup>
              {commitment ? <p className={styles.hint}>{commitment.text}</p> : null}
              <p className={styles.fieldLabel}>¿Quieres registrar si realizas esta actividad?</p>
              <ChoiceGroup
                value={activity.tracking}
                onValueChange={(value) => onPatch({ tracking: value as Activity['tracking'] })}
                aria-label="Seguimiento"
              >
                {TRACKING_COPY.map((item) => (
                  <ChoiceOption key={item.id} value={item.id} title={item.title} description={item.text} />
                ))}
              </ChoiceGroup>
            </>
          ) : null}
          {weeklyTotal > 0 ? (
            <div className={styles.sheetTotal}>
              <span>Resumen de tu semana</span>
              <strong>{summaryPhrase(activity, weeklyTotal, weekly)}</strong>
            </div>
          ) : null}
          {!complete ? <p className={styles.incomplete}>Faltan datos para guardar esta configuración.</p> : null}
          <button type="button" className={styles.rename} onClick={() => setMoreOpen((open) => !open)}>
            {moreOpen ? 'Ocultar opciones' : 'Opciones adicionales'}
          </button>
          {moreOpen ? (
            <>
              {activity.role !== 'metric' ? (
                <SelectField
                  label="Ámbito diagnóstico, opcional"
                  value={activity.territory ?? ''}
                  onChange={(event) =>
                    onPatch({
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
                value={activity.type}
                onChange={(event) => {
                  const type = event.target.value as Activity['type'];
                  onPatch({
                    type,
                    role: type === 'sleep' ? 'rest' : activity.role === 'metric' ? 'metric' : 'life',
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
                <TextField label="Nombre" value={activity.name} onChange={(event) => onPatch({ name: event.target.value })} />
              ) : (
                <button type="button" className={styles.rename} onClick={() => setRenaming(true)}>
                  Cambiar nombre
                </button>
              )}
              {activity.incorporation === 'ASPIRATIONAL' ? (
                <Button variant="secondary" onClick={() => onPatch({ incorporation: 'INCORPORATED' })}>
                  Incorporar a mi semana
                </Button>
              ) : (
                <button
                  type="button"
                  className={styles.rename}
                  onClick={() => onPatch({ incorporation: 'ASPIRATIONAL', schedule: { kind: 'unset' }, configured: false })}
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

function emptyClock(id: string, start = '09:00', end = '18:00', spansNextDay = false, days: number[] = []): Schedule {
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

function modeOf(schedule: Schedule, role: Activity['role']): ModeId | 'unset' | 'metric' {
  if (role === 'metric' || schedule.kind === 'metric') return 'metric';
  if (schedule.kind === 'unset') return 'unset';
  if (schedule.kind === 'clock') return 'clock';
  if (schedule.kind === 'weekly_count') return 'count';
  if (schedule.kind === 'duration') return 'days';
  return 'hours';
}

function ScheduleFields({
  schedule,
  activityId,
  role,
  catalogKey,
  onSchedule,
}: {
  schedule: Schedule;
  activityId: string;
  role: Activity['role'];
  catalogKey: string | null;
  onSchedule: (schedule: Schedule) => void;
}) {
  if (role === 'metric') {
    if (schedule.kind !== 'metric') {
      return <p className={styles.muted}>Este indicador no ocupa un bloque en el calendario. Elige un objetivo para seguirlo.</p>;
    }
    return <MetricFields schedule={schedule} catalogKey={catalogKey} onSchedule={onSchedule} />;
  }

  const mode = modeOf(schedule, role);

  function applyMode(next: ModeId) {
    if (next === 'clock') {
      onSchedule(
        role === 'rest'
          ? emptyClock(activityId, '23:00', '07:00', true, [1, 2, 3, 4, 5, 6, 7])
          : emptyClock(activityId),
      );
      return;
    }
    if (next === 'days') {
      onSchedule({ kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: role === 'rest' ? 450 : 30 });
      return;
    }
    if (next === 'count') {
      onSchedule({ kind: 'weekly_count', times: 3, minutesEach: 60, daysAllowed: [1, 2, 3, 4, 5], moment: 'afternoon', anchors: [] });
      return;
    }
    onSchedule(role === 'rest' ? { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 450 } : { kind: 'weekly_hours', minutes: 480 });
  }

  return (
    <div className={styles.sheetGrid}>
      {role === 'rest' ? (
        <ChoiceGroup value={mode === 'unset' ? null : mode === 'clock' ? 'clock' : 'days'} onValueChange={(value) => applyMode(value as ModeId)} aria-label="Cómo sueles dormir">
          <ChoiceOption value="clock" title="Tengo un horario parecido cada día" description="Indica desde y hasta, incluso si cruza medianoche." />
          <ChoiceOption value="days" title="Mi horario cambia, pero conozco aproximadamente cuánto duermo" description="Horas y minutos por día, sin una hora fija." />
        </ChoiceGroup>
      ) : (
        <ChoiceGroup value={mode === 'unset' ? null : mode} onValueChange={(value) => applyMode(value as ModeId)} aria-label="Cómo organizas esta actividad">
          <ChoiceOption value="clock" title="Tengo días y horarios habituales" description="Por ejemplo, lunes a viernes de 09:00 a 17:00." />
          <ChoiceOption value="count" title="La hago varias veces por semana" description="Número de sesiones y duración de cada una." />
          <ChoiceOption value="hours" title="Le dedico cierta cantidad de tiempo" description="Un total semanal, sin hora fija." />
          <ChoiceOption value="days" title="Sé qué días la hago, pero no tengo hora fija" description="Duración cada día elegido." />
        </ChoiceGroup>
      )}
      {schedule.kind === 'clock' ? (
        <>
          {schedule.ranges.map((range) => (
            <ClockRangeEditor
              key={range.id}
              range={range}
              onChange={(next) => onSchedule({ ...schedule, ranges: schedule.ranges.map((item) => (item.id === range.id ? next : item)) })}
              onRemove={
                schedule.ranges.length > 1
                  ? () => onSchedule({ ...schedule, ranges: schedule.ranges.filter((item) => item.id !== range.id) })
                  : undefined
              }
            />
          ))}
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
        <TextField
          label="Horas por semana, sin distribución concreta"
          inputMode="decimal"
          value={String(schedule.minutes / 60)}
          onChange={(event) => onSchedule({ ...schedule, minutes: Math.round(Number(event.target.value || 0) * 60) })}
        />
      ) : null}
      {schedule.kind === 'weekly_count' ? (
        <CountFields schedule={schedule} activityId={activityId} onSchedule={onSchedule} />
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

function CountFields({
  schedule,
  activityId,
  onSchedule,
}: {
  schedule: Extract<Schedule, { kind: 'weekly_count' }>;
  activityId: string;
  onSchedule: (schedule: Schedule) => void;
}) {
  const free = freeSessionCount(schedule);
  return (
    <>
      <p className={styles.fieldLabel}>¿Cuántas veces por semana?</p>
      <TextField
        label="Sesiones por semana"
        inputMode="numeric"
        value={String(schedule.times)}
        onChange={(event) => onSchedule({ ...schedule, times: Number(event.target.value) || 0 })}
      />
      <p className={styles.fieldLabel}>¿Cuánto dura cada sesión?</p>
      <DurationParts
        label="Duración de cada sesión"
        minutes={schedule.minutesEach}
        onChange={(minutesEach) => onSchedule({ ...schedule, minutesEach })}
        maxHours={8}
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
              <button
                type="button"
                className={styles.rename}
                onClick={() => onSchedule(setSessionClock(schedule, anchor.id, '18:00', '19:00'))}
              >
                Poner hora
              </button>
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
  onChange,
  onRemove,
}: {
  range: ClockRange;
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
        <ClockField label="Desde" value={range.start} onChange={(start) => onChange({ ...range, start, spansNextDay: spansNextDay(start, range.end) })} />
        <ClockField label="Hasta" value={range.end} onChange={setEnd} />
      </div>
      {range.spansNextDay ? (
        <p className={styles.okLine}>Hasta las {range.end} del día siguiente. {formatMinutes(duration)} de actividad, contados una sola vez.</p>
      ) : duration > 0 ? (
        <p className={styles.muted}>{formatMinutes(duration)} cada día elegido.</p>
      ) : null}
      <p className={styles.fieldLabel}>Días habituales</p>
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

function DayPresets({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const all = days.length === 7;
  const weekdays = days.length === 5 && days.every((day) => day <= 5);
  const weekend = days.length === 2 && days.includes(6) && days.includes(7);
  return (
    <div className={styles.presets} role="group" aria-label="Ayudas de días">
      <button type="button" className={all ? styles.modeOn : styles.mode} onClick={() => onChange([1, 2, 3, 4, 5, 6, 7])}>
        Todos los días
      </button>
      <button type="button" className={weekdays ? styles.modeOn : styles.mode} onClick={() => onChange([1, 2, 3, 4, 5])}>
        Lunes a viernes
      </button>
      <button type="button" className={weekend ? styles.modeOn : styles.mode} onClick={() => onChange([6, 7])}>
        Fin de semana
      </button>
    </div>
  );
}

function DayPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  return (
    <div className={styles.weekdays} role="group" aria-label="Días">
      {WEEKDAYS.map((day) => {
        const on = days.includes(day);
        return (
          <button
            key={day}
            type="button"
            className={on ? styles.dayOn : styles.day}
            aria-pressed={on}
            onClick={() => onChange(on ? days.filter((item) => item !== day) : [...days, day].sort())}
          >
            {DAY_SHORT[day]}
          </button>
        );
      })}
    </div>
  );
}
