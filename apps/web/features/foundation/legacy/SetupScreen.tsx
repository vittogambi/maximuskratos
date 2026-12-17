'use client';

import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Button } from '@/components/ui/Button';
import { ClockField, DayPicker, DayPresets, DurationParts } from '@/components/time/ClockField';
import { openingShape } from '@/lib/life/agenda';
import { activityLineSummary, catalogProposal, isPendingConfig, programmingKind } from '@/lib/life/copy';
import styles from '@/components/time/Fundacion.module.css';
import type { Activity, Schedule } from '@/lib/life/model';
import { activityFieldError, inspectCountTimes, inspectSchedule, parseHoursInput } from '@/lib/life/schedule-contract';
import { spansNextDay } from '@/lib/life/schedule-edit';
import { setupHint, setupReady } from '@/lib/life/progression';
import { formatMinutes, scheduleContribution } from '@/lib/life/time';
import { TypeMark } from '@/components/time/TypeMark';

export function SetupScreen({
  activities,
  expandedId,
  onExpand,
  onEdit,
  onIncorporate,
  onWish,
  onRemove,
  onAddRest,
  onAcceptProposal,
  onSchedule,
}: {
  activities: Activity[];
  expandedId: string | null;
  onExpand: (id: string | null) => void;
  onEdit: (id: string) => void;
  onIncorporate: (id: string) => void;
  onWish?: (id: string) => void;
  onRemove?: (id: string) => void;
  onAddRest?: () => void;
  onAcceptProposal: (id: string, schedule: Schedule) => void;
  onSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
}) {
  const temporal = activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric' && activity.schedule.kind !== 'metric',
  );
  const configured = temporal.filter((activity) => !isPendingConfig(activity));
  const pending = temporal.filter(isPendingConfig);
  const rest = activities.find((activity) => activity.role === 'rest' && activity.incorporation === 'INCORPORATED');
  const metrics = activities.filter((activity) => programmingKind(activity) === 'metric');
  const wishes = activities.filter((activity) => programmingKind(activity) === 'wish');
  const empty = temporal.length === 0;
  const preview = timePreview(temporal);
  const openId = expandedId ?? pending[0]?.id ?? null;
  const [hiddenProposal, setHiddenProposal] = useState<Record<string, boolean>>({});

  return (
    <section>
      <h1 className={styles.titleCompact}>¿Cuándo haces estas actividades?</h1>
      <p className={styles.leadTight}>Si tu horario cambia, basta con una duración aproximada.</p>
      <p className={styles.progressNote} data-setup-count="1">
        {empty ? setupHint(activities) : `${configured.length} de ${temporal.length} ${temporal.length === 1 ? 'actividad lista' : 'actividades listas'}.`}
      </p>
      {preview ? <p className={styles.okLine}>{preview}</p> : null}
      {empty ? (
        <div className={styles.recovery} role="status">
          <p>Los indicadores y los deseos no alcanzan para organizar tu semana.</p>
          {onAddRest ? (
            <Button variant="secondary" onClick={onAddRest}>
              Identificar mi rutina
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className={styles.setupList}>
        {temporal.map((activity) => {
          const open = openId === activity.id;
          const proposal = catalogProposal(activity);
          const showProposal = Boolean(proposal) && !hiddenProposal[activity.id];
          return (
            <article key={activity.id} className={open ? styles.setupRowOpen : styles.setupRow} data-activity={activity.catalogKey ?? activity.id}>
              <div className={styles.setupHead}>
                <button type="button" className={styles.compactRow} onClick={() => onExpand(open ? null : activity.id)}>
                  <span className={styles.activityName}>
                    <TypeMark type={activity.type} catalogKey={activity.catalogKey} />
                    {activity.name}
                  </span>
                  <span className={styles.activityMeta}>
                    {isPendingConfig(activity) ? 'Por configurar' : activityLineSummary(activity)}
                    <ChevronDown size={18} className={open ? styles.chevOpen : styles.chev} aria-hidden="true" />
                  </span>
                </button>
                {onWish || onRemove ? (
                  <ActionMenu
                    label={`Opciones de ${activity.name}`}
                    items={[
                      ...(onWish
                        ? [{ label: 'Dejar como deseo', onSelect: () => onWish(activity.id) }]
                        : []),
                      ...(onRemove
                        ? [{ label: 'Quitar', onSelect: () => onRemove(activity.id), destructive: true }]
                        : []),
                    ]}
                  />
                ) : null}
              </div>
              {open ? (
                <div className={styles.setupBody}>
                  {showProposal && proposal ? (
                    <div className={styles.proposalCard}>
                      <p>
                        <strong>{proposal.headline}</strong>
                        {proposal.constraint ? <span className={styles.hint}> {proposal.constraint}</span> : null}
                      </p>
                      <div className={styles.dockActions}>
                        <Button variant="secondary" onClick={() => onAcceptProposal(activity.id, proposal.schedule)}>
                          Usar propuesta
                        </Button>
                        <Button variant="ghost" onClick={() => setHiddenProposal((current) => ({ ...current, [activity.id]: true }))}>
                          Cambiar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <InlineSchedule
                      activity={activity}
                      onSchedule={onSchedule}
                      onOpenSheet={() => onEdit(activity.id)}
                    />
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {metrics.length > 0 ? (
        <div>
          <h2 className={styles.sectionTitle}>Datos que también quiero registrar</h2>
          <p className={styles.hint}>Estos indicadores no ocupan tiempo en el calendario. Puedes continuar sin fijar un objetivo.</p>
          <div className={styles.panel}>
            {metrics.map((activity) => (
              <button key={activity.id} type="button" className={styles.compactRow} onClick={() => onEdit(activity.id)}>
                <span className={styles.activityName}>
                  <TypeMark type={activity.type} catalogKey={activity.catalogKey} />
                  {activity.name}
                </span>
                <span className={styles.activityMeta}>{activityLineSummary(activity)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {wishes.length > 0 ? (
        <div>
          <h2 className={styles.sectionTitle}>Deseos</h2>
          <div className={styles.panel}>
            {wishes.map((activity) => (
              <div key={activity.id} className={styles.wishRow}>
                <div className={styles.wishHead}>
                  <span className={styles.activityName}>
                    <TypeMark type={activity.type} catalogKey={activity.catalogKey} />
                    {activity.name}
                  </span>
                  <Button variant="ghost" onClick={() => onIncorporate(activity.id)}>
                    Incorporar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {rest && isPendingConfig(rest) && !setupReady(activities) ? (
        <p className={styles.hint}>Puedes terminar el sueño aquí si no lo cerraste en el paso anterior.</p>
      ) : null}
    </section>
  );
}

function InlineSchedule({
  activity,
  onSchedule,
  onOpenSheet,
}: {
  activity: Activity;
  onSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
  onOpenSheet: () => void;
}) {
  const shape = openingShape(activity);
  if (activity.schedule.kind === 'clock' || (activity.schedule.kind === 'unset' && shape === 'clock')) {
    return <ClockInline activity={activity} onSchedule={onSchedule} onOpenSheet={onOpenSheet} />;
  }
  if (activity.schedule.kind === 'weekly_count' || (activity.schedule.kind === 'unset' && shape === 'count')) {
    return <CountInline activity={activity} onSchedule={onSchedule} onOpenSheet={onOpenSheet} />;
  }
  if (activity.schedule.kind === 'duration' || (activity.schedule.kind === 'unset' && shape === 'days')) {
    return <DurationInline activity={activity} onSchedule={onSchedule} />;
  }
  if (activity.schedule.kind === 'weekly_hours' || shape === 'hours') {
    return <HoursInline activity={activity} onSchedule={onSchedule} />;
  }
  return (
    <div className={styles.setupBody}>
      <p className={styles.hint}>Abre el editor para días, tramos y horarios.</p>
      <Button variant="secondary" onClick={onOpenSheet}>
        Abrir editor
        <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}

function ClockInline({
  activity,
  onSchedule,
  onOpenSheet,
}: {
  activity: Activity;
  onSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
  onOpenSheet: () => void;
}) {
  const current = activity.schedule.kind === 'clock' ? activity.schedule.ranges[0] : null;
  const [days, setDays] = useState<number[]>(current?.days ?? []);
  const [start, setStart] = useState(current?.start ?? '');
  const [end, setEnd] = useState(current?.end ?? '');
  const draft: Schedule = {
    kind: 'clock',
    ranges: [{ id: current?.id ?? `${activity.id}-r`, days, start, end, spansNextDay: spansNextDay(start, end) }],
  };
  const valid = inspectSchedule(draft).status === 'valid';
  return (
    <div className={styles.sleepEditor}>
      <p className={styles.fieldLabel}>¿Qué días y en qué horario?</p>
      <DayPicker days={days} onChange={setDays} />
      <div className={styles.clockRow}>
        <ClockField label="Desde" value={start} onChange={setStart} />
        <ClockField label="Hasta" value={end} onChange={setEnd} />
      </div>
      <div className={styles.dockActions}>
        <Button variant="secondary" disabled={!valid} onClick={() => onSchedule(activity.id, draft, true)}>
          Guardar horario
        </Button>
        <Button variant="ghost" onClick={() => onSchedule(activity.id, { kind: 'unquantified' }, true)}>
          Organizar más adelante
        </Button>
        <Button variant="ghost" onClick={onOpenSheet}>
          Más opciones
        </Button>
      </div>
    </div>
  );
}

function CountInline({
  activity,
  onSchedule,
  onOpenSheet,
}: {
  activity: Activity;
  onSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
  onOpenSheet: () => void;
}) {
  const base =
    activity.schedule.kind === 'weekly_count'
      ? activity.schedule
      : { kind: 'weekly_count' as const, times: 0, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] };
  const [timesText, setTimesText] = useState(base.times > 0 ? String(base.times) : '');
  const [minutesEach, setMinutesEach] = useState(base.minutesEach);
  const [daysAllowed, setDaysAllowed] = useState(base.daysAllowed);
  const times = inspectCountTimes(timesText);
  const draft: Schedule = {
    ...base,
    kind: 'weekly_count',
    times: times.value ?? 0,
    minutesEach,
    daysAllowed,
  };
  const valid = inspectSchedule(draft).status === 'valid';
  const total = (times.value ?? 0) * minutesEach;
  return (
    <div className={styles.sleepEditor}>
      <div className={styles.stepperRow}>
        <span className={styles.clockLabel}>Sesiones por semana</span>
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles.stepperBtn}
            aria-label="Quitar una sesión"
            onClick={() => {
              const next = Math.max(1, (times.value ?? 1) - 1);
              setTimesText(String(next));
            }}
          >
            −
          </button>
          <input
            className={styles.stepperInput}
            aria-label="Sesiones por semana"
            inputMode="numeric"
            value={timesText}
            onChange={(event) => setTimesText(event.target.value)}
          />
          <button
            type="button"
            className={styles.stepperBtn}
            aria-label="Añadir una sesión"
            onClick={() => {
              const next = Math.min(21, (times.value ?? 0) + 1);
              setTimesText(String(next));
            }}
          >
            +
          </button>
        </div>
      </div>
      {times.status === 'invalid' && times.issue ? (
        <p className={styles.incomplete} role="alert">
          {activityFieldError(activity, times.issue)}
        </p>
      ) : null}
      <DurationParts label="Duración de cada sesión" minutes={minutesEach} onChange={setMinutesEach} maxHours={24} />
      {total > 0 ? <p className={styles.muted}>Total semanal: {formatMinutes(total)}.</p> : null}
      <DayPicker days={daysAllowed} onChange={setDaysAllowed} />
      <div className={styles.dockActions}>
        <Button variant="secondary" disabled={!valid} onClick={() => onSchedule(activity.id, draft, valid)}>
          Guardar actividad
        </Button>
        <Button variant="ghost" onClick={onOpenSheet}>
          Elegir días y horarios
        </Button>
      </div>
    </div>
  );
}

function DurationInline({
  activity,
  onSchedule,
}: {
  activity: Activity;
  onSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
}) {
  const schedule = activity.schedule.kind === 'duration' ? activity.schedule : { kind: 'duration' as const, days: [1, 2, 3, 4, 5, 6, 7], minutes: 0 };
  const [minutes, setMinutes] = useState(schedule.minutes);
  const [days, setDays] = useState(schedule.days);
  const draft: Schedule = { kind: 'duration', days, minutes };
  const valid = inspectSchedule(draft).status === 'valid';
  return (
    <div className={styles.sleepEditor}>
      <DurationParts
        label={activity.role === 'rest' ? 'Descanso cada día' : 'Duración cada día elegido'}
        minutes={minutes}
        onChange={setMinutes}
      />
      <DayPresets days={days} onChange={setDays} />
      <DayPicker days={days} onChange={setDays} />
      <p className={styles.muted}>
        {minutes > 0 && days.length === 7
          ? `${formatMinutes(minutes)} cada día. ${formatMinutes(minutes * days.length)} en la semana.`
          : minutes > 0
            ? `${formatMinutes(minutes)} los días elegidos, no ${formatMinutes(minutes)} en toda la semana.`
            : 'Indica una duración y los días.'}
      </p>
      <Button variant="secondary" disabled={!valid} onClick={() => onSchedule(activity.id, draft, valid)}>
        Guardar
      </Button>
    </div>
  );
}

function HoursInline({
  activity,
  onSchedule,
}: {
  activity: Activity;
  onSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
}) {
  const minutes = activity.schedule.kind === 'weekly_hours' ? activity.schedule.minutes : 0;
  const [hours, setHours] = useState(minutes > 0 ? String(minutes / 60) : '');
  const parsed = parseHoursInput(hours);
  const nextMinutes = parsed.kind === 'minutes' ? parsed.minutes : 0;
  const draft: Schedule = { kind: 'weekly_hours', minutes: nextMinutes };
  const valid = inspectSchedule(draft).status === 'valid';
  return (
    <div className={styles.sleepEditor}>
      <label className={styles.clockLabel} htmlFor={`${activity.id}-hours`}>
        Horas en toda la semana
      </label>
      <input
        id={`${activity.id}-hours`}
        className={styles.stepperInput}
        inputMode="decimal"
        value={hours}
        onChange={(event) => setHours(event.target.value)}
      />
      <Button variant="secondary" disabled={!valid} onClick={() => onSchedule(activity.id, draft, valid)}>
        Guardar
      </Button>
    </div>
  );
}

function timePreview(activities: Activity[]): string | null {
  let reserved = 0;
  let estimated = 0;
  for (const activity of activities) {
    if (isPendingConfig(activity)) continue;
    const part = scheduleContribution(activity);
    reserved += part.reserved;
    estimated += part.estimated;
  }
  if (reserved <= 0 && estimated <= 0) return null;
  if (reserved > 0 && estimated > 0) {
    return `${formatMinutes(reserved)} con horario y ${formatMinutes(estimated)} sin horario fijo`;
  }
  if (reserved > 0) return `${formatMinutes(reserved)} con horario`;
  return `${formatMinutes(estimated)} sin horario fijo`;
}
