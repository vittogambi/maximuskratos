'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { SelectField, TextField } from '@/components/ui/Field';
import { ClockField, DurationParts } from './ClockField';
import { COMMITMENT_COPY, TRACKING_COPY, TYPE_LABEL } from './catalog';
import styles from './Fundacion.module.css';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type ClockRange, type Schedule } from './model';
import { assignSessionDay, clearSessionClock, freeSessionCount, releaseSession, setSessionClock, spansNextDay } from './schedule-edit';
import { formatMinutes, isTimedAnchor, parseClock, scheduleContribution } from './time';

type Props = {
  activity: Activity | null;
  onClose: () => void;
  onPatch: (patch: Partial<Activity>) => void;
  onSchedule: (schedule: Schedule) => void;
  onRemove: () => void;
};

export function ActivitySheet({ activity, onClose, onPatch, onSchedule, onRemove }: Props) {
  const [renaming, setRenaming] = useState(false);
  const weekly = activity ? scheduleContribution(activity) : null;
  const weeklyTotal = weekly ? weekly.reserved + weekly.estimated : 0;
  const commitment = COMMITMENT_COPY.find((item) => item.id === activity?.commitment);
  const tracking = TRACKING_COPY.find((item) => item.id === activity?.tracking);

  function finish() {
    onPatch({ configured: true });
    setRenaming(false);
    onClose();
  }

  return (
    <BottomSheet
      open={activity !== null}
      onOpenChange={(open) => {
        if (!open) {
          setRenaming(false);
          onClose();
        }
      }}
      title={activity?.name ?? 'Actividad'}
      description={activity ? TYPE_LABEL[activity.type] : undefined}
      actions={
        activity ? (
          <Button variant="secondary" className={styles.cta} onClick={finish}>
            Listo
          </Button>
        ) : null
      }
    >
      {activity ? (
        <div className={styles.sheetGrid}>
          {activity.role === 'rest' ? <p className={styles.sheetQuestion}>¿Cuánto descanso necesitas?</p> : null}
          <ScheduleFields schedule={activity.schedule} activityId={activity.id} role={activity.role} catalogKey={activity.catalogKey} onSchedule={onSchedule} />
          <SelectField
            label="Compromiso"
            value={activity.commitment}
            onChange={(event) => onPatch({ commitment: event.target.value as Activity['commitment'] })}
          >
            {COMMITMENT_COPY.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </SelectField>
          {commitment ? <p className={styles.hint}>{commitment.text}</p> : null}
          <SelectField
            label="Seguimiento"
            value={activity.tracking}
            onChange={(event) => onPatch({ tracking: event.target.value as Activity['tracking'] })}
          >
            {TRACKING_COPY.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </SelectField>
          {tracking ? <p className={styles.hint}>{tracking.text}</p> : null}
          {activity.role !== 'metric' ? (
            <SelectField
              label="Ámbito diagnóstico"
              value={activity.territory ?? ''}
              onChange={(event) =>
                onPatch({
                  territory: (event.target.value || null) as Activity['territory'],
                })
              }
            >
              <option value="">Sin ámbito</option>
              <option value="MENTALIDAD">Mentalidad</option>
              <option value="FINANZAS">Finanzas</option>
              <option value="RELACIONES">Relaciones</option>
              <option value="SALUD_FISICA">Salud física</option>
            </SelectField>
          ) : null}
          {weeklyTotal > 0 ? (
            <div className={styles.sheetTotal}>
              <span>Tiempo semanal derivado</span>
              <strong>{formatMinutes(weeklyTotal)}</strong>
              {weekly && weekly.reserved > 0 && weekly.estimated > 0 ? (
                <small>
                  {formatMinutes(weekly.reserved)} reservadas, {formatMinutes(weekly.estimated)} estimadas
                </small>
              ) : null}
            </div>
          ) : null}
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
            <button type="button" className={styles.rename} onClick={() => onPatch({ incorporation: 'ASPIRATIONAL', schedule: { kind: 'unset' }, configured: false })}>
              Dejarla como deseo
            </button>
          )}
          <Button variant="ghost" onClick={onRemove}>
            Quitar de la semana
          </Button>
        </div>
      ) : null}
    </BottomSheet>
  );
}

function defaultClock(id: string, start = '09:00', end = '18:00', spansNextDay = false, days = [1, 2, 3, 4, 5]): Schedule {
  return { kind: 'clock', ranges: [{ id: `${id}-r`, days, start, end, spansNextDay }] };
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

  const kind = schedule.kind === 'unset' ? 'unset' : schedule.kind === 'clock' ? 'clock' : schedule.kind === 'weekly_count' ? 'count' : 'flex';

  return (
    <div className={styles.sheetGrid}>
      <div className={styles.modes} role="tablist" aria-label="Cómo se programa">
        <button
          type="button"
          className={kind === 'clock' ? styles.modeOn : styles.mode}
          onClick={() => onSchedule(role === 'rest' ? defaultClock(activityId, '23:00', '07:00', true, [1, 2, 3, 4, 5, 6, 7]) : defaultClock(activityId))}
        >
          Horarios recurrentes
        </button>
        <button
          type="button"
          className={kind === 'flex' ? styles.modeOn : styles.mode}
          onClick={() =>
            onSchedule(
              role === 'rest'
                ? { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 450 }
                : { kind: 'weekly_hours', minutes: 480 },
            )
          }
        >
          Horas o duración
        </button>
        {role !== 'rest' ? (
          <button
            type="button"
            className={kind === 'count' ? styles.modeOn : styles.mode}
            onClick={() =>
              onSchedule({ kind: 'weekly_count', times: 3, minutesEach: 60, daysAllowed: [1, 2, 3, 4, 5], moment: 'afternoon', anchors: [] })
            }
          >
            Sesiones semanales
          </button>
        ) : null}
      </div>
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
                ranges: [
                  ...schedule.ranges,
                  { id: `${activityId}-${schedule.ranges.length + 1}`, days: [1], start: '18:00', end: '18:40', spansNextDay: false },
                ],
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
            Ventana de {schedule.windowStart} a {schedule.windowEnd}, {schedule.durationMin} min.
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
      <TextField
        label="Sesiones por semana"
        inputMode="numeric"
        value={String(schedule.times)}
        onChange={(event) => onSchedule({ ...schedule, times: Number(event.target.value) || 0 })}
      />
      <DurationParts
        label="Duración de cada sesión"
        minutes={schedule.minutesEach}
        onChange={(minutesEach) => onSchedule({ ...schedule, minutesEach })}
        maxHours={8}
      />
      <p className={styles.fieldLabel}>Días posibles</p>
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
      <p className={styles.fieldLabel}>Días habituales</p>
      <DayPicker days={range.days} onChange={(days) => onChange({ ...range, days })} />
      {range.spansNextDay ? (
        <p className={styles.muted}>Termina al día siguiente. {formatMinutes(duration)} de actividad, contados una sola vez.</p>
      ) : duration > 0 ? (
        <p className={styles.muted}>{formatMinutes(duration)} cada día elegido.</p>
      ) : null}
      {onRemove ? (
        <button type="button" className={styles.rename} onClick={onRemove}>
          Quitar este intervalo
        </button>
      ) : null}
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
