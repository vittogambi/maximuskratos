'use client';

import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { blocksOnDay, clockLabel, conflictRange, type PlacedBlock } from './blocks';
import { ClockField } from './ClockField';
import { clockRangeCopy, hasClock, isFlexibleKnown, isPendingConfig, nextDay, prevDay, scheduleHeadline, weeklyHoursHint } from './copy';
import { routineKind } from './progression';
import styles from './Fundacion.module.css';
import { assignLanes } from './lanes';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type Schedule, type WeekView } from './model';
import { TYPE_LABEL } from './catalog';
import { assignSessionClock, assignSessionDay, clearSessionClock, freeSessionCount, moveClockOnDay, moveSessionDay, releaseSession, removeClockDay, setSessionClock } from './schedule-edit';
import { typeColor, TypeMark } from './TypeMark';
import { formatMinutes, isTimedAnchor, parseClock, WEEK_MINUTES, type ConflictPair, type TimeReport } from './time';

const WEEK_HOURS = [0, 6, 12, 18, 24];
const SPAN_HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24];
const RIBBON_HOURS = [0, 6, 12, 18, 24];

export function WeekBoard({
  view,
  focusDay,
  activities,
  report,
  onView,
  onEdit,
  onOpenConflict,
  onAdd,
  onSchedule,
  sessionEdit = true,
  onUndo,
}: {
  view: WeekView;
  focusDay: number;
  activities: Activity[];
  report: TimeReport;
  onView: (view: WeekView, day?: number) => void;
  onEdit: (id: string) => void;
  onOpenConflict: (pair: ConflictPair) => void;
  onAdd: () => void;
  onSchedule: (id: string, schedule: Schedule) => void;
  sessionEdit?: boolean;
  onUndo?: () => void;
}) {
  const spanDays = surrounding(focusDay);
  const visibleConflicts = report.conflicts.filter((pair) => (view === 'week' ? true : pair.day === focusDay || (view === 'span' && spanDays.includes(pair.day))));
  const firstConflict = visibleConflicts[0] ?? report.conflicts[0] ?? null;
  const overlap = firstConflict ? conflictRange(activities, firstConflict) : null;
  const pending = activities.filter(isPendingConfig);
  const flexibleKnown = activities.filter(isFlexibleKnown);
  const clocked = report.occupiedMinutes > 0;
  const live = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric');
  const kind = routineKind(activities);
  const showCalendar = kind === 'fixed' || kind === 'mixed';
  const [placing, setPlacing] = useState<{ activityId: string; slotId?: string; day: number } | null>(null);
  const [addingDay, setAddingDay] = useState<number | null>(null);
  const openedDay = focusDay;

  return (
    <section data-routine={kind}>
      {kind === 'empty' ? (
        <h1 className={styles.titleCompact}>Todavía no hay una rutina que mostrar</h1>
      ) : kind === 'incomplete' ? (
        <h1 className={styles.titleCompact}>Falta completar algunas actividades</h1>
      ) : kind === 'variable' ? (
        <h1 className={styles.titleCompact}>Tu rutina variable</h1>
      ) : view === 'day' ? (
        <h1 className={styles.titleCompact}>{DAY_LABEL[openedDay]}</h1>
      ) : view === 'span' ? (
        <h1 className={styles.titleCompact}>Tres días</h1>
      ) : (
        <h1 className={styles.titleCompact}>Tu distribución</h1>
      )}
      {showCalendar ? (
      <div className={`${styles.segment} ${styles.views}`} role="tablist" aria-label="Forma de ver la semana">
        <button type="button" className={view === 'day' ? styles.segOn : styles.seg} onClick={() => onView('day')}>
          Día
        </button>
        <button type="button" className={view === 'week' ? styles.segOn : styles.seg} onClick={() => onView('week')}>
          Semana
        </button>
        <button type="button" className={view === 'span' ? styles.segOn : styles.seg} onClick={() => onView('span')}>
          3 días
        </button>
      </div>
      ) : null}
      {onUndo ? (
        <div className={styles.undoBar}>
          <Button variant="ghost" onClick={onUndo}>
            Deshacer
          </Button>
        </div>
      ) : null}
      {showCalendar && view !== 'week' ? (
        <WeekMini report={report} focusDay={openedDay} onFocus={(day) => onView(view, day)} />
      ) : null}
      {firstConflict ? (
        <button type="button" className={styles.banner} onClick={() => onOpenConflict(firstConflict)}>
          <strong>
            El {DAY_LABEL[firstConflict.day].toLowerCase()}, {nameOf(activities, firstConflict.a)} y{' '}
            {nameOf(activities, firstConflict.b)} coinciden
            {overlap ? ` de ${clockLabel(overlap.start)} a ${clockLabel(overlap.end)}` : ''}
          </strong>
          <span>Toca para cambiar uno o declarar que pueden ocurrir a la vez.</span>
        </button>
      ) : null}
      {kind === 'empty' ? (
        <div className={styles.recovery} role="status">
          <p>Sin actividades de tiempo no hay una rutina variable ni un calendario que revisar.</p>
          <Button variant="secondary" onClick={onAdd}>
            Identificar mi rutina
          </Button>
        </div>
      ) : null}
      {kind === 'incomplete' ? (
        <div className={styles.recovery} role="status">
          <p>Las actividades pendientes no se muestran como flexibles. Configúralas, retíralas o déjalas como deseo.</p>
        </div>
      ) : null}
      {kind === 'variable' ? <VariableRoutine activities={live.filter((activity) => !isPendingConfig(activity))} report={report} onEdit={onEdit} /> : null}
      {view === 'week' && showCalendar ? (
        <WeekGrid
          activities={activities}
          report={report}
          focusDay={focusDay}
          onFocus={(day) => onView('week', day)}
          onEdit={onEdit}
        />
      ) : null}
      {view === 'span' && showCalendar ? (
        <EditGrid
          days={spanDays}
          activities={activities}
          report={report}
          focusDay={focusDay}
          onEdit={onEdit}
          onAddDay={setAddingDay}
        />
      ) : null}
      {view === 'day' && showCalendar ? (
        <DayAgenda
          day={openedDay}
          blocks={blocksOnDay(activities, openedDay)}
          report={report}
          dayReport={report.days.find((day) => day.day === openedDay)}
          activities={activities}
          onEdit={onEdit}
          onAdd={onAdd}
          onPlace={sessionEdit ? (activityId, slotId) => setPlacing({ activityId, slotId, day: openedDay }) : undefined}
        />
      ) : null}
      {showCalendar && view === 'week' ? (
        <DayDetail day={focusDay} activities={activities} onEdit={onEdit} onAdd={onAdd} />
      ) : null}
      <FlexTray
        day={focusDay}
        activities={activities}
        onEdit={onEdit}
        sessionEdit={sessionEdit}
        onAssignDay={(activity, day) => onSchedule(activity.id, assignSessionDay(activity.schedule, activity.id, day))}
        onPlace={(activity, slotId, day) => setPlacing({ activityId: activity.id, slotId, day })}
        onRelease={(activity, slotId) => onSchedule(activity.id, releaseSession(activity.schedule, slotId))}
        onClearClock={(activity, slotId) => onSchedule(activity.id, clearSessionClock(activity.schedule, slotId))}
        onMoveDay={(activity, slotId, day) => onSchedule(activity.id, moveSessionDay(activity.schedule, slotId, day))}
      />
      {pending.length > 0 ? (
        <div className={styles.unplaced}>
          <h2 className={styles.sectionTitle}>Actividades pendientes de configurar</h2>
          {pending.map((activity) => (
            <button key={activity.id} type="button" className={styles.unplacedRow} onClick={() => onEdit(activity.id)}>
              <span>
                {activity.name}
                <small>Falta indicar cuánto tiempo le dedicas.</small>
              </span>
              <span className={styles.activityHours}>Configurar</span>
            </button>
          ))}
        </div>
      ) : null}
      {flexibleKnown.length > 0 && view === 'day' && clocked ? (
        <div className={styles.unplaced}>
          <h2 className={styles.sectionTitle}>Actividades flexibles del {DAY_LABEL[focusDay]}</h2>
          {flexibleKnown.map((activity) => (
            <button key={activity.id} type="button" className={styles.unplacedRow} onClick={() => onEdit(activity.id)}>
              <span>
                {activity.name}
                <small>{scheduleHeadline(activity)}</small>
              </span>
              <span className={styles.activityHours}>{weeklyHoursHint(activity)}</span>
            </button>
          ))}
        </div>
      ) : null}
      {sessionEdit ? (
        <PlaceSheet
          placing={placing}
          activities={activities}
          onClose={() => setPlacing(null)}
          onSave={(activity, schedule) => {
            onSchedule(activity.id, schedule);
            setPlacing(null);
          }}
          onFlexible={(activity, schedule) => {
            onSchedule(activity.id, schedule);
            setPlacing(null);
          }}
        />
      ) : null}
      <AddIntervalSheet
        day={addingDay}
        activities={live}
        onClose={() => setAddingDay(null)}
        onSave={(activity, start, end) => {
          onSchedule(activity.id, moveClockOnDay(activity.schedule, addingDay ?? focusDay, start, end));
          setAddingDay(null);
        }}
      />
    </section>
  );
}

function FlexTray({
  day,
  activities,
  onEdit,
  onAssignDay,
  onPlace,
  onRelease,
  onClearClock,
  onMoveDay,
  sessionEdit = true,
}: {
  day: number;
  activities: Activity[];
  onEdit: (id: string) => void;
  onAssignDay: (activity: Activity, day: number) => void;
  onPlace: (activity: Activity, slotId: string | undefined, day: number) => void;
  onRelease: (activity: Activity, slotId: string) => void;
  onClearClock: (activity: Activity, slotId: string) => void;
  onMoveDay: (activity: Activity, slotId: string, day: number) => void;
  sessionEdit?: boolean;
}) {
  const counts = activities.filter(
    (activity) =>
      activity.incorporation === 'INCORPORATED' &&
      activity.schedule.kind === 'weekly_count' &&
      !isPendingConfig(activity),
  );
  if (counts.length === 0) return null;
  return (
    <div className={styles.flexTray}>
      <h2 className={styles.sectionTitle}>Sesiones pendientes de distribuir</h2>
      {counts.map((activity) => {
        if (activity.schedule.kind !== 'weekly_count') return null;
        const free = freeSessionCount(activity.schedule);
        const part = activity.schedule;
        return (
          <div key={activity.id} className={styles.flexCard}>
            <button type="button" className={styles.flexHead} onClick={() => onEdit(activity.id)}>
              <span className={styles.activityName}>
                <TypeMark type={activity.type} size={16} />
                {activity.name}
              </span>
              <span className={styles.activityHours}>{weeklyHoursHint(activity)}</span>
            </button>
            <p className={styles.activityMeta}>
              {part.times === 1 ? '1 sesión' : `${part.times} sesiones`}, {part.minutesEach} min. {free > 0 ? `${free} sin día.` : 'Todas tienen un día.'}
            </p>
            {!sessionEdit ? (
              <p className={styles.activityMeta}>Distribuye estas sesiones en la semana real. Aquí solo se ve la rutina habitual.</p>
            ) : null}
            {sessionEdit && free > 0 ? (
              <div className={styles.weekdays} role="group" aria-label={`Asignar ${activity.name} a un día`}>
                {(part.daysAllowed.length > 0 ? part.daysAllowed : WEEKDAYS).map((allowed) => (
                  <button
                    key={allowed}
                    type="button"
                    className={allowed === day ? styles.dayOn : styles.day}
                    aria-label={DAY_LABEL[allowed]}
                    onClick={() => onAssignDay(activity, allowed)}
                  >
                    {DAY_SHORT[allowed]}
                  </button>
                ))}
              </div>
            ) : null}
            {sessionEdit
              ? part.anchors.map((anchor) => (
              <div key={anchor.id} className={styles.sessionRow}>
                <p>
                  {DAY_LABEL[anchor.day]}
                  {isTimedAnchor(anchor) ? `, ${anchor.start} a ${anchor.end}` : ', sin hora'}
                </p>
                <div className={styles.sessionActions}>
                  {isTimedAnchor(anchor) ? (
                    <button type="button" className={styles.rename} onClick={() => onClearClock(activity, anchor.id)}>
                      Quitar hora
                    </button>
                  ) : (
                    <button type="button" className={styles.rename} onClick={() => onPlace(activity, anchor.id, anchor.day)}>
                      Poner hora
                    </button>
                  )}
                  {anchor.day !== day ? (
                    <button type="button" className={styles.rename} onClick={() => onMoveDay(activity, anchor.id, day)}>
                      Mover a {DAY_SHORT[day]}
                    </button>
                  ) : null}
                  <button type="button" className={styles.rename} onClick={() => onRelease(activity, anchor.id)}>
                    Dejar flexible
                  </button>
                </div>
              </div>
            ))
              : null}
          </div>
        );
      })}
    </div>
  );
}

function PlaceSheet({
  placing,
  activities,
  onClose,
  onSave,
  onFlexible,
}: {
  placing: { activityId: string; slotId?: string; day: number } | null;
  activities: Activity[];
  onClose: () => void;
  onSave: (activity: Activity, schedule: Schedule) => void;
  onFlexible?: (activity: Activity, schedule: Schedule) => void;
}) {
  const activity = placing ? activities.find((item) => item.id === placing.activityId) ?? null : null;
  const [day, setDay] = useState(placing?.day ?? 1);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  useEffect(() => {
    if (!placing) return;
    const current = activities.find((item) => item.id === placing.activityId);
    if (!current) return;
    setDay(placing.day);
    if (placing.slotId && current.schedule.kind === 'weekly_count') {
      const anchor = current.schedule.anchors.find((item) => item.id === placing.slotId);
      if (anchor && isTimedAnchor(anchor)) {
        setStart(anchor.start);
        setEnd(anchor.end);
        setDay(anchor.day);
        return;
      }
    }
    const existing = blocksOnDay([current], placing.day)[0];
    if (existing) {
      setStart(clockLabel(existing.span.start));
      setEnd(existing.span.end === 1440 ? '00:00' : clockLabel(existing.span.end));
      return;
    }
    setStart('');
    setEnd('');
  }, [placing?.activityId, placing?.slotId, placing?.day]);
  const canSave = Boolean(start && end && start !== end);
  return (
    <BottomSheet
      open={placing !== null && activity !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={activity ? `Horario de ${activity.name}` : 'Horario'}
      description={placing ? `${DAY_LABEL[day]}. Elige el día y la hora de esta sesión.` : undefined}
      actions={
        activity && placing ? (
          <Button
            variant="secondary"
            className={styles.cta}
            disabled={!canSave}
            onClick={() => {
              const timed = placing.slotId
                ? setSessionClock(activity.schedule, placing.slotId, start, end)
                : assignSessionClock(activity.schedule, activity.id, day, start, end);
              const next =
                placing.slotId && day !== placing.day ? moveSessionDay(timed, placing.slotId, day) : timed;
              onSave(activity, next);
            }}
          >
            Guardar horario
          </Button>
        ) : null
      }
    >
      <div className={styles.weekdays} role="group" aria-label="Día de esta sesión">
        {WEEKDAYS.map((item) => (
          <button
            key={item}
            type="button"
            className={item === day ? styles.dayOn : styles.day}
            aria-pressed={item === day}
            aria-label={DAY_LABEL[item]}
            onClick={() => setDay(item)}
          >
            {DAY_SHORT[item]}
          </button>
        ))}
      </div>
      <div className={styles.clockRow}>
        <ClockField label="Desde" value={start} onChange={setStart} />
        <ClockField label="Hasta" value={end} onChange={setEnd} />
      </div>
      {activity && placing && onFlexible ? (
        <button
          type="button"
          className={styles.rename}
          onClick={() => {
            const next = placing.slotId
              ? releaseSession(activity.schedule, placing.slotId)
              : removeClockDay(activity.schedule, placing.day);
            onFlexible(activity, next);
          }}
        >
          Dejar flexible
        </button>
      ) : null}
    </BottomSheet>
  );
}

function AddIntervalSheet({
  day,
  activities,
  onClose,
  onSave,
}: {
  day: number | null;
  activities: Activity[];
  onClose: () => void;
  onSave: (activity: Activity, start: string, end: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [start, setStart] = useState('12:00');
  const [end, setEnd] = useState('13:00');
  const activity = activities.find((item) => item.id === picked) ?? null;
  return (
    <BottomSheet
      open={day !== null}
      onOpenChange={(open) => {
        if (!open) {
          setPicked(null);
          onClose();
        }
      }}
      title={day ? `Añadir intervalo, ${DAY_LABEL[day]}` : 'Añadir intervalo'}
      actions={
        activity ? (
          <Button variant="secondary" className={styles.cta} onClick={() => onSave(activity, start, end)}>
            Crear intervalo
          </Button>
        ) : null
      }
    >
      <div className={styles.sheetGrid}>
        {activities.map((item) => (
          <button
            key={item.id}
            type="button"
            className={picked === item.id ? styles.modeOn : styles.mode}
            onClick={() => setPicked(item.id)}
          >
            {item.name}
          </button>
        ))}
        {activity ? (
          <div className={styles.clockRow}>
            <ClockField label="Desde" value={start} onChange={setStart} />
            <ClockField label="Hasta" value={end} onChange={setEnd} />
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}

function WeekMini({
  report,
  focusDay,
  onFocus,
}: {
  report: TimeReport;
  focusDay: number;
  onFocus: (day: number) => void;
}) {
  return (
    <div className={styles.weekMini} role="tablist" aria-label="Elegir día">
      {[1, 2, 3, 4, 5, 6, 7].map((day) => {
        const minutes = report.days.find((row) => row.day === day)?.occupiedMinutes ?? 0;
        return (
          <button
            key={day}
            type="button"
            className={day === focusDay ? styles.weekMiniOn : styles.weekMiniDay}
            aria-pressed={day === focusDay}
            aria-label={`${DAY_LABEL[day]}, ${formatMinutes(minutes)} con horario`}
            onClick={() => onFocus(day)}
          >
            <span>{DAY_SHORT[day]}</span>
            <span className={styles.weekMiniBar} aria-hidden="true">
              <i style={{ height: `${Math.min(100, (minutes / 1440) * 100)}%` }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function VariableRoutine({
  activities,
  report,
  onEdit,
}: {
  activities: Activity[];
  report: TimeReport;
  onEdit: (id: string) => void;
}) {
  const rows = activities
    .map((activity) => {
      const slice = report.byActivity[activity.id];
      return { activity, minutes: (slice?.reserved ?? 0) + (slice?.estimated ?? 0) };
    })
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  const total = rows.reduce((sum, row) => sum + row.minutes, 0);
  const byType = new Map<string, number>();
  for (const row of rows) {
    byType.set(row.activity.type, (byType.get(row.activity.type) ?? 0) + row.minutes);
  }
  return (
    <div>
      <div className={styles.meter}>
        <p className={styles.meterLabel}>Tiempo estimado en tus actividades</p>
        <p className={styles.meterValue}>{formatMinutes(total)}</p>
        <div className={styles.composeBar} aria-hidden="true">
          {[...byType.entries()].map(([type, minutes]) => (
            <i key={type} style={{ width: `${(minutes / WEEK_MINUTES) * 100}%`, background: typeColor(type as Activity['type']) }} />
          ))}
        </div>
        <p className={styles.muted}>No necesitas decidir todos tus horarios ahora.</p>
      </div>
      <div className={styles.panel}>
        {rows.map((row) => (
          <button key={row.activity.id} type="button" className={styles.activityCard} onClick={() => onEdit(row.activity.id)}>
            <div className={styles.activityHead}>
              <span className={styles.activityName}>
                <TypeMark type={row.activity.type} />
                {row.activity.name}
              </span>
              <span className={styles.activityHours}>{formatMinutes(row.minutes)}</span>
            </div>
            <p className={styles.activityMeta}>{scheduleHeadline(row.activity)}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function WeekGrid({
  activities,
  report,
  focusDay,
  onFocus,
  onEdit,
}: {
  activities: Activity[];
  report: TimeReport;
  focusDay: number;
  onFocus: (day: number) => void;
  onEdit: (id: string) => void;
}) {
  const days = [1, 2, 3, 4, 5, 6, 7];
  return (
    <div className={styles.weekScroller}>
      <div className={styles.weekInner}>
        <div className={styles.weekHead}>
          <span />
          {days.map((day) => (
            <button
              key={day}
              type="button"
              className={day === focusDay ? styles.colHeadOn : styles.colHead}
              aria-pressed={day === focusDay}
              aria-label={DAY_LABEL[day]}
              onClick={() => onFocus(day)}
            >
              {DAY_SHORT[day]}
            </button>
          ))}
        </div>
        <div className={styles.weekBoard}>
          <div className={styles.hourGutter} style={{ height: 288 }} aria-hidden="true">
            {WEEK_HOURS.map((hour) => (
              <span key={hour} className={styles.hourMark} style={{ top: `${(hour / 24) * 100}%` }}>
                {String(hour).padStart(2, '0')}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const blocks = layout(blocksOnDay(activities, day));
            const hits = report.conflicts.filter((pair) => pair.day === day);
            return (
              <div key={day} className={day === focusDay ? `${styles.dayCol} ${styles.dayColOn}` : styles.dayCol}>
                <div className={styles.trackCompact}>
                  {blocks.map((block) => (
                    <BlockButton key={`${block.activity.id}-${block.span.start}`} block={block} compact onEdit={onEdit} />
                  ))}
                  {hits.map((pair) => (
                    <ConflictBand key={`${pair.a}-${pair.b}`} activities={activities} pair={pair} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function EditGrid({
  days,
  activities,
  report,
  focusDay,
  onEdit,
  onAddDay,
}: {
  days: number[];
  activities: Activity[];
  report: TimeReport;
  focusDay: number;
  onEdit: (id: string) => void;
  onAddDay: (day: number) => void;
}) {
  return (
    <div className={styles.weekScroller}>
      <div className={styles.spanInner}>
        <div className={styles.spanHead}>
          <span />
          {days.map((day) => (
            <span key={day} className={day === focusDay ? styles.colHeadOn : styles.colHead}>
              {DAY_SHORT[day]}
            </span>
          ))}
        </div>
        <div className={styles.spanBoard}>
          <div className={styles.hourGutter} style={{ height: 560 }} aria-hidden="true">
            {SPAN_HOURS.map((hour) => (
              <span key={hour} className={styles.hourMark} style={{ top: `${(hour / 24) * 100}%` }}>
                {String(hour).padStart(2, '0')}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const blocks = layout(blocksOnDay(activities, day));
            const hits = report.conflicts.filter((pair) => pair.day === day);
            return (
              <div key={day} className={day === focusDay ? `${styles.dayCol} ${styles.dayColOn}` : styles.dayCol}>
                <div className={styles.dayTrack}>
                  {blocks.map((block) => (
                    <BlockButton key={`${block.activity.id}-${block.span.start}`} block={block} onEdit={onEdit} />
                  ))}
                  {hits.map((pair) => (
                    <ConflictBand key={`${pair.a}-${pair.b}`} activities={activities} pair={pair} />
                  ))}
                </div>
                <button type="button" className={styles.addLink} onClick={() => onAddDay(day)}>
                  <Plus size={16} strokeWidth={2.2} />
                  Añadir en {DAY_SHORT[day]}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DayAgenda({
  day,
  blocks,
  report,
  dayReport,
  activities,
  onEdit,
  onAdd,
  onPlace,
}: {
  day: number;
  blocks: PlacedBlock[];
  report: TimeReport;
  dayReport: TimeReport['days'][number] | undefined;
  activities: Activity[];
  onEdit: (id: string) => void;
  onAdd: () => void;
  onPlace?: (activityId: string, slotId?: string) => void;
}) {
  const laid = layout(blocks);
  const hits = report.conflicts.filter((pair) => pair.day === day);
  const durationToday = activities.filter(
    (activity) =>
      activity.incorporation === 'INCORPORATED' &&
      !isPendingConfig(activity) &&
      activity.schedule.kind === 'duration' &&
      activity.schedule.days.includes(day),
  );
  const weeklyOnly = activities.filter(
    (activity) =>
      activity.incorporation === 'INCORPORATED' &&
      !isPendingConfig(activity) &&
      activity.schedule.kind === 'weekly_hours',
  );
  const daySlots = activities.flatMap((activity) => {
    if (activity.incorporation !== 'INCORPORATED' || activity.schedule.kind !== 'weekly_count') return [];
    return activity.schedule.anchors
      .filter((anchor) => anchor.day === day && !isTimedAnchor(anchor))
      .map((anchor) => ({ activity, anchor }));
  });
  return (
    <>
      <div className={styles.dayStats}>
        <div>
          <b>{formatMinutes(dayReport?.occupiedMinutes ?? 0)}</b>
          <span>Con horario definido</span>
        </div>
        <div>
          <b>{formatMinutes(dayReport?.unassignedMinutes ?? 0)}</b>
          <span>Sin horario en este día</span>
        </div>
      </div>
      {dayReport && dayReport.sharedMinutes > 0 ? (
        <p className={styles.okLine}>Comparten una misma hora. Las actividades suman más que el tiempo ocupado.</p>
      ) : null}
      <div className={styles.dayRibbon} aria-hidden="true">
        {laid.map((block) => (
          <i
            key={`${block.activity.id}-${block.span.start}`}
            className={styles.ribbonSeg}
            style={{
              left: `${(block.span.start / 1440) * 100}%`,
              width: `${((block.span.end - block.span.start) / 1440) * 100}%`,
              background: typeColor(block.activity.type),
            }}
          />
        ))}
        {hits.map((pair) => {
          const range = conflictRange(activities, pair);
          if (!range) return null;
          return (
            <i
              key={`${pair.a}-${pair.b}`}
              className={styles.ribbonHit}
              style={{
                left: `${(range.start / 1440) * 100}%`,
                width: `${((range.end - range.start) / 1440) * 100}%`,
              }}
            />
          );
        })}
      </div>
      <div className={styles.ribbonHours} aria-hidden="true">
        {RIBBON_HOURS.map((hour) => (
          <span key={hour}>{String(hour).padStart(2, '0')}</span>
        ))}
      </div>
      <h2 className={styles.sectionTitle}>Actividades del {DAY_LABEL[day]}</h2>
      <div className={styles.agenda}>
        {laid.map((block) => (
          <button
            key={`list-${block.activity.id}-${block.span.start}`}
            type="button"
            className={styles.agendaItem}
            data-type={block.activity.type}
            onClick={() => {
              if (!onPlace) {
                onEdit(block.activity.id);
                return;
              }
              const slotId = slotForBlock(block.activity, day, block.span.start);
              if (
                slotId ||
                block.activity.schedule.kind === 'weekly_count' ||
                block.activity.schedule.kind === 'clock'
              ) {
                onPlace(block.activity.id, slotId);
                return;
              }
              onEdit(block.activity.id);
            }}
          >
            <span className={styles.when}>
              <b>{clockLabel(block.span.start)}</b>
              <span>{block.span.end === 1440 ? '24:00' : clockLabel(block.span.end)}</span>
            </span>
            <span className={styles.agendaBody}>
              <span className={styles.agendaName}>
                <TypeMark type={block.activity.type} size={16} />
                {block.activity.name}
              </span>
              <span className={styles.activityMeta}>
                {formatMinutes(block.span.end - block.span.start)}
                {block.span.start === 0 ? `, continúa desde el ${DAY_LABEL[prevDay(day)]}` : ''}
                {block.span.end === 1440 ? `, continúa hasta el ${DAY_LABEL[nextDay(day)]}` : ''}
                {block.activity.tracking === 'REQUIRED' ? ', seguimiento requerido' : ''}
              </span>
            </span>
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        ))}
      </div>
      {durationToday.length > 0 ? (
        <div className={styles.unplaced}>
          <h2 className={styles.sectionTitle}>Sin hora para este día</h2>
          {durationToday.map((activity) => (
            <button key={activity.id} type="button" className={styles.unplacedRow} onClick={() => onEdit(activity.id)}>
              <span>
                {activity.name}
                <small>
                  {activity.schedule.kind === 'duration' ? `${formatMinutes(activity.schedule.minutes)} este día` : ''}
                </small>
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {weeklyOnly.length > 0 ? (
        <div className={styles.unplaced}>
          <h2 className={styles.sectionTitle}>Tiempo semanal sin día fijo</h2>
          {weeklyOnly.map((activity) => (
            <button key={activity.id} type="button" className={styles.unplacedRow} onClick={() => onEdit(activity.id)}>
              <span>
                {activity.name}
                <small>{scheduleHeadline(activity)}</small>
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {daySlots.length > 0 ? (
        <div className={styles.unplaced}>
          <h2 className={styles.sectionTitle}>Sesiones de este día, sin hora</h2>
          {daySlots.map(({ activity, anchor }) => (
            <div key={anchor.id} className={styles.sessionRow}>
              <span>
                {activity.name}
                <small> {activity.schedule.kind === 'weekly_count' ? `${activity.schedule.minutesEach} min` : ''}</small>
              </span>
              {onPlace ? (
                <button type="button" className={styles.rename} onClick={() => onPlace(activity.id, anchor.id)}>
                  Poner hora
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      <button type="button" className={styles.addLink} onClick={onAdd}>
        <Plus size={16} strokeWidth={2.2} />
        Añadir actividad
      </button>
    </>
  );
}

function DayDetail({
  day,
  activities,
  onEdit,
  onAdd,
}: {
  day: number;
  activities: Activity[];
  onEdit: (id: string) => void;
  onAdd: () => void;
}) {
  const blocks = layout(blocksOnDay(activities, day));
  const types = presentTypes(activities);
  return (
    <>
      {types.length > 0 ? (
        <div className={styles.legend}>
          {types.map((type) => (
            <span key={type}>
              <i className={styles.swatch} data-type={type} />
              {TYPE_LABEL[type]}
            </span>
          ))}
        </div>
      ) : null}
      <h2 className={styles.sectionTitle}>{DAY_LABEL[day]}</h2>
      <div className={styles.agenda}>
        {blocks.map((block) => (
          <button
            key={`d-${block.activity.id}-${block.span.start}`}
            type="button"
            className={styles.detailRow}
            onClick={() => onEdit(block.activity.id)}
          >
            <i className={styles.swatch} data-type={block.activity.type} />
            <span>{block.activity.name}</span>
            <span className={styles.when}>
              {clockLabel(block.span.start)} a {block.span.end === 1440 ? '24:00' : clockLabel(block.span.end)}
            </span>
          </button>
        ))}
      </div>
      <button type="button" className={styles.addLink} onClick={onAdd}>
        <Plus size={16} strokeWidth={2.2} />
        Añadir actividad
      </button>
    </>
  );
}

function BlockButton({
  block,
  compact = false,
  onEdit,
}: {
  block: PlacedBlock & { lane: number; lanes: number };
  compact?: boolean;
  onEdit: (id: string) => void;
}) {
  const lanes = Math.max(1, block.lanes);
  const widthPct = 100 / lanes;
  const leftPct = (block.lane / lanes) * 100;
  const showName = !compact && block.height > 6;
  return (
    <button
      type="button"
      className={styles.block}
      data-type={block.activity.type}
      style={{
        top: `${block.top}%`,
        height: `${block.height}%`,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
        right: 'auto',
        zIndex: 1 + block.lane,
      }}
      onClick={() => onEdit(block.activity.id)}
      aria-label={`${block.activity.name}, ${rangeCopy(block)}`}
    >
      {showName ? block.activity.name : null}
    </button>
  );
}

function ConflictBand({ activities, pair }: { activities: Activity[]; pair: ConflictPair }) {
  const range = conflictRange(activities, pair);
  if (!range) return null;
  return (
    <div
      className={styles.conflictBand}
      style={{
        top: `${(range.start / 1440) * 100}%`,
        height: `${((range.end - range.start) / 1440) * 100}%`,
      }}
      aria-hidden="true"
    />
  );
}

function layout(blocks: PlacedBlock[]) {
  const lanes = assignLanes(blocks.map((block) => ({ start: block.span.start, end: block.span.end })));
  return blocks.map((block, index) => ({ ...block, ...lanes[index] }));
}

function presentTypes(activities: Activity[]): Activity['type'][] {
  const seen: Activity['type'][] = [];
  for (const activity of activities) {
    if (activity.incorporation !== 'INCORPORATED') continue;
    if (!hasClock(activity)) continue;
    if (!seen.includes(activity.type)) seen.push(activity.type);
  }
  return seen;
}

function slotForBlock(activity: Activity, day: number, start: number): string | undefined {
  if (activity.schedule.kind !== 'weekly_count') return undefined;
  return activity.schedule.anchors.find(
    (anchor) => anchor.day === day && isTimedAnchor(anchor) && parseClock(anchor.start) === start,
  )?.id;
}

function nameOf(activities: Activity[], id: string): string {
  return activities.find((activity) => activity.id === id)?.name ?? 'Actividad';
}

function rangeCopy(block: PlacedBlock): string {
  return clockRangeCopy(clockLabel(block.span.start), block.span.end === 1440 ? '24:00' : clockLabel(block.span.end));
}

function surrounding(day: number): number[] {
  return [prevDay(day), day, nextDay(day)];
}
