'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { isoFromWeekday, weekdayFromIso } from '@/lib/life/life-week';
import { ClockField } from '@/components/time/ClockField';
import styles from '@/components/time/Fundacion.module.css';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type ActivityType, type WeekView } from '@/lib/life/model';
import { typeColor, TypeMark } from '@/components/time/TypeMark';
import { formatMinutes } from '@/lib/life/time';
import type { Figures, OccurrenceView, SnapshotActivity, SnapshotResponse, TemplateActivity } from '@/lib/life/life-types';

const WEEK_HOURS = [0, 6, 12, 18, 24];

type Row = {
  occ: OccurrenceView;
  activity: { id: string; catalogKey?: string | null; policy?: SnapshotActivity['policy'] };
};

export function RealWeek({
  snapshot,
  templateActivities,
  busy,
  readOnly = false,
  modeLabel,
  figures,
  onOpenWeek,
  onMove,
  onUnanchor,
  onCancel,
  onPlace,
}: {
  snapshot: SnapshotResponse;
  templateActivities: TemplateActivity[];
  busy: boolean;
  readOnly?: boolean;
  modeLabel?: string;
  figures?: Figures;
  onOpenWeek: () => Promise<unknown>;
  onMove: (occ: OccurrenceView, day: string, start?: string) => Promise<unknown>;
  onUnanchor: (occ: OccurrenceView) => Promise<unknown>;
  onCancel: (occ: OccurrenceView) => Promise<unknown>;
  onPlace: (occ: OccurrenceView, day: string, start?: string) => Promise<unknown>;
}) {
  const [focusDay, setFocusDay] = useState(1);
  const [view, setView] = useState<WeekView>('day');
  const [session, setSession] = useState<OccurrenceView | null>(null);
  const showCalendar = snapshot.mode !== 'ABSENT';
  const occs: Row[] = snapshot.activities.flatMap((activity) =>
    (activity.allOccurrences ?? activity.occurrences).map((occ) => ({ occ, activity })),
  );
  const live = occs.filter((row) => row.occ.status !== 'CANCELLED');
  const focusIso = isoFromWeekday(snapshot.weekStart, focusDay);
  const dayRows = live.filter((row) => row.occ.plannedDay === focusIso);
  const unplaced = live.filter((row) => !row.occ.plannedDay);
  const dayOnly = live.filter((row) => row.occ.plannedDay && !row.occ.plannedStart);
  const timed = live.filter((row) => row.occ.plannedDay && row.occ.plannedStart);
  const cancelled = occs.filter((row) => row.occ.status === 'CANCELLED');
  const gym = snapshot.activities.find((row) => row.catalogKey === 'gym');
  const spanDays = surrounding(focusDay);

  if (!showCalendar) {
    return (
      <section>
        <p className={styles.kicker}>Esta semana</p>
        <h1 className={styles.titleCompact}>Aún no está materializada</h1>
        <p className={styles.muted}>
          Consultar la plantilla habitual no crea ocurrencias. Abre explícitamente esta semana para materializarla.
        </p>
        {readOnly ? (
          <p className={styles.muted}>Esta lectura es solo consulta. No se puede abrir aquí.</p>
        ) : (
          <Button variant="primary" className={styles.cta} loading={busy} onClick={onOpenWeek}>
            Abrir la semana actual
          </Button>
        )}
      </section>
    );
  }

  return (
    <section data-week-mode={snapshot.mode === 'ABSENT' ? 'ABSENT' : snapshot.mode || 'REALIZED'} data-readonly={readOnly ? '1' : '0'}>
      <p className={styles.kicker}>{modeLabel ?? 'Semana real'}</p>
      <h1 className={styles.titleCompact}>
        {view === 'span' ? 'Tres días' : view === 'week' ? 'Tu distribución' : `${DAY_LABEL[focusDay]}, ${focusIso}`}
      </h1>
      <p className={styles.muted}>
        Ocurrencias de {snapshot.weekStart}. Una excepción no cambia la plantilla habitual.
        {readOnly ? ' Esta semana es solo lectura.' : ''}
      </p>
      {figures ? (
        <dl className={styles.dayStats} data-testid="week-figures">
          <div>
            <b data-minutes={figures.reservedMinutes}>{formatMinutes(figures.reservedMinutes)}</b>
            <span>Con horario</span>
          </div>
          <div>
            <b data-minutes={figures.estimatedMinutes}>{formatMinutes(figures.estimatedMinutes)}</b>
            <span>Flexibles</span>
          </div>
          <div>
            <b data-minutes={figures.totalMinutes}>{formatMinutes(figures.totalMinutes)}</b>
            <span>Total</span>
          </div>
        </dl>
      ) : null}
      {gym?.figures ? (
        <p data-testid="gym-figures" className={styles.muted} data-reserved={gym.figures.reservedMinutes} data-estimated={gym.figures.estimatedMinutes} data-total={gym.figures.totalMinutes}>
          Gimnasio: {formatMinutes(gym.figures.reservedMinutes)} reservados, {formatMinutes(gym.figures.estimatedMinutes)} flexibles, {formatMinutes(gym.figures.totalMinutes)} en total.
        </p>
      ) : null}
      <DistributionPanel
        unplaced={unplaced}
        dayOnly={dayOnly}
        timed={timed}
        readOnly={readOnly}
        onOpen={(occ) => {
          if (!occ.id || readOnly) return;
          setSession(occ);
        }}
      />
      <div className={`${styles.segment} ${styles.views}`} role="tablist" aria-label="Forma de ver la semana">
        <button type="button" className={view === 'day' ? styles.segOn : styles.seg} onClick={() => setView('day')}>
          Día
        </button>
        <button type="button" className={view === 'week' ? styles.segOn : styles.seg} onClick={() => setView('week')}>
          Semana
        </button>
        <button type="button" className={view === 'span' ? styles.segOn : styles.seg} onClick={() => setView('span')}>
          3 días
        </button>
      </div>
      {view !== 'week' ? (
        <div className={styles.weekdays} role="tablist" aria-label="Día de la semana real">
          {WEEKDAYS.map((day) => (
            <button
              key={day}
              type="button"
              className={day === focusDay ? styles.dayOn : styles.day}
              aria-label={isoFromWeekday(snapshot.weekStart, day) === snapshot.today ? `${DAY_LABEL[day]}, hoy` : DAY_LABEL[day]}
              aria-pressed={day === focusDay}
              aria-current={isoFromWeekday(snapshot.weekStart, day) === snapshot.today ? 'date' : undefined}
              onClick={() => setFocusDay(day)}
            >
              {DAY_SHORT[day]}
            </button>
          ))}
        </div>
      ) : null}
      {view === 'week' ? (
        <WeekStrip rows={timed} weekStart={snapshot.weekStart} focusDay={focusDay} onFocus={setFocusDay} />
      ) : null}
      {view === 'span' ? (
        <div className={styles.weekScroller}>
          <div className={styles.spanInner}>
            {spanDays.map((day) => {
              const iso = isoFromWeekday(snapshot.weekStart, day);
              const rows = live.filter((row) => row.occ.plannedDay === iso);
              return (
                <div key={day} className={day === focusDay ? `${styles.dayCol} ${styles.dayColOn}` : styles.dayCol}>
                  <p className={styles.sectionTitle}>{DAY_SHORT[day]}</p>
                  {rows.map(({ occ, activity }) => (
                    <SessionButton
                      key={occ.id ?? occ.ref}
                      occ={occ}
                      activityId={activity.id}
                      catalogKey={activity.catalogKey}
                      title={activity.policy?.title ?? 'Actividad'}
                      type={(activity.policy?.typeKey ?? 'other') as ActivityType}
                      onOpen={() => {
                        if (!occ.id || readOnly) return;
                        setSession(occ);
                      }}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
      {view === 'day' ? (
        <div className={styles.agenda}>
          {dayRows.map(({ occ, activity }) => (
            <SessionButton
              key={occ.id ?? occ.ref}
              occ={occ}
              activityId={activity.id}
              catalogKey={activity.catalogKey}
              title={activity.policy?.title ?? 'Actividad'}
              type={(activity.policy?.typeKey ?? 'other') as ActivityType}
              onOpen={() => {
                if (!occ.id || readOnly) return;
                setSession(occ);
              }}
            />
          ))}
        </div>
      ) : null}
      {cancelled.length > 0 ? (
        <p className={styles.muted} data-testid="cancelled-count" data-count={cancelled.length}>
          {cancelled.length === 1 ? '1 sesión cancelada en esta semana. No cuenta como realizada.' : `${cancelled.length} sesiones canceladas en esta semana. No cuentan como realizadas.`}
        </p>
      ) : null}
      <SessionSheet
        occ={session && session.id ? session : null}
        weekStart={snapshot.weekStart}
        busy={busy}
        templateActivities={templateActivities}
        onClose={() => setSession(null)}
        onMove={onMove}
        onPlace={onPlace}
        onUnanchor={onUnanchor}
        onCancel={onCancel}
      />
    </section>
  );
}

function DistributionPanel({
  unplaced,
  dayOnly,
  timed,
  readOnly,
  onOpen,
}: {
  unplaced: Row[];
  dayOnly: Row[];
  timed: Row[];
  readOnly: boolean;
  onOpen: (occ: OccurrenceView) => void;
}) {
  if (unplaced.length + dayOnly.length === 0 && timed.length === 0) return null;
  return (
    <div className={styles.flexTray} data-testid="distribution">
      <h2 className={styles.sectionTitle}>Distribuir sesiones</h2>
      {unplaced.length > 0 ? (
        <>
          <p className={styles.activityMeta}>Sesiones sin día</p>
          {unplaced.map(({ occ, activity }) => (
            <div key={occ.id ?? occ.ref} className={styles.sessionRow}>
              <span>
                {activity.policy?.title}
                <small> {formatMinutes(occ.nominalMinutes ?? 0)}</small>
              </span>
              {readOnly || !occ.id ? (
                <small>Solo lectura</small>
              ) : (
                <button type="button" className={styles.rename} onClick={() => onOpen(occ)}>
                  Colocar esta sesión
                </button>
              )}
            </div>
          ))}
        </>
      ) : null}
      {dayOnly.length > 0 ? (
        <>
          <p className={styles.activityMeta}>Con día y sin hora</p>
          {dayOnly.map(({ occ, activity }) => (
            <div key={occ.id ?? occ.ref} className={styles.sessionRow}>
              <span>
                {activity.policy?.title}
                <small>
                  {' '}
                  {occ.plannedDay ? DAY_SHORT[weekdayFromIso(occ.plannedDay)] : ''} · {formatMinutes(occ.nominalMinutes ?? 0)}
                </small>
              </span>
              {readOnly || !occ.id ? null : (
                <button type="button" className={styles.rename} onClick={() => onOpen(occ)}>
                  Poner hora o mover
                </button>
              )}
            </div>
          ))}
        </>
      ) : null}
    </div>
  );
}

function SessionButton({
  occ,
  title,
  type,
  activityId,
  catalogKey,
  onOpen,
}: {
  occ: OccurrenceView;
  title: string;
  type: ActivityType;
  activityId: string;
  catalogKey?: string | null;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.agendaItem}
      data-testid={occ.id ? `occ-${occ.id}` : `virtual-${occ.ref}`}
      data-occurrence-id={occ.id ?? ''}
      data-activity-id={activityId}
      data-catalog-key={catalogKey ?? ''}
      data-persisted={occ.id ? '1' : '0'}
      data-slot={occ.slot}
      data-revision={occ.revision}
      data-origin={occ.origin}
      onClick={onOpen}
    >
      <span className={styles.when}>
        <b>{occ.plannedStart ?? 'Sin hora'}</b>
        <span>{occ.plannedEnd ?? ''}</span>
      </span>
      <span className={styles.agendaBody}>
        <span className={styles.agendaName}>
          <TypeMark type={type} size={16} />
          {title}
        </span>
        <span className={styles.activityMeta}>
          {formatMinutes(occ.nominalMinutes ?? 0)}
          {occ.status === 'MOVED' ? '. Difiere de lo habitual.' : ''}
          {!occ.id ? '. Lectura, no se puede editar.' : ''}
        </span>
      </span>
    </button>
  );
}

function WeekStrip({
  rows,
  weekStart,
  focusDay,
  onFocus,
}: {
  rows: Row[];
  weekStart: string;
  focusDay: number;
  onFocus: (day: number) => void;
}) {
  return (
    <div className={styles.weekScroller}>
      <div className={styles.weekInner}>
        <div className={styles.weekHead}>
          <span />
          {WEEKDAYS.map((day) => (
            <button
              key={day}
              type="button"
              className={day === focusDay ? styles.colHeadOn : styles.colHead}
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
          {WEEKDAYS.map((day) => (
            <div key={day} className={day === focusDay ? `${styles.dayCol} ${styles.dayColOn}` : styles.dayCol}>
              <div className={styles.trackCompact}>
                {rows
                  .filter((row) => row.occ.plannedDay === isoFromWeekday(weekStart, day) && row.occ.plannedStart)
                  .map(({ occ, activity }) => {
                    const start = clockMinutes(occ.plannedStart!);
                    const end = occ.plannedEnd ? clockMinutes(occ.plannedEnd) : start + (occ.nominalMinutes ?? 60);
                    const height = occ.spansNextDay ? Math.max(4, ((1440 - start) / 1440) * 100) : Math.max(4, ((end - start) / 1440) * 100);
                    return (
                      <i
                        key={occ.id ?? occ.ref}
                        className={styles.block}
                        style={{
                          top: `${(start / 1440) * 100}%`,
                          height: `${height}%`,
                          background: typeColor((activity.policy?.typeKey ?? 'other') as ActivityType),
                        }}
                      />
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SessionSheet({
  occ,
  weekStart,
  busy,
  templateActivities,
  onClose,
  onMove,
  onPlace,
  onUnanchor,
  onCancel,
}: {
  occ: OccurrenceView | null;
  weekStart: string;
  busy: boolean;
  templateActivities: TemplateActivity[];
  onClose: () => void;
  onMove: (occ: OccurrenceView, day: string, start?: string) => Promise<unknown>;
  onPlace: (occ: OccurrenceView, day: string, start?: string) => Promise<unknown>;
  onUnanchor: (occ: OccurrenceView) => Promise<unknown>;
  onCancel: (occ: OccurrenceView) => Promise<unknown>;
}) {
  const [day, setDay] = useState(1);
  const [start, setStart] = useState('09:00');
  const [withHour, setWithHour] = useState(false);
  useEffect(() => {
    if (!occ) return;
    setDay(occ.plannedDay ? weekdayFromIso(occ.plannedDay) : 1);
    setStart(occ.plannedStart ?? '09:00');
    setWithHour(Boolean(occ.plannedStart));
  }, [occ]);
  const placed = Boolean(occ?.plannedDay);
  const timed = Boolean(occ?.plannedDay && occ.plannedStart);
  void templateActivities;
  return (
    <BottomSheet
      open={occ !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Esta sesión"
      description={occ?.plannedDay ? `Solo el ${occ.plannedDay}. La rutina habitual no cambia.` : 'Solo esta semana. La rutina habitual no cambia.'}
      actions={
        occ ? (
          <Button
            variant="secondary"
            className={styles.cta}
            loading={busy}
            onClick={async () => {
              const iso = isoFromWeekday(weekStart, day);
              const hour = withHour ? start : undefined;
              if (placed) await onMove(occ, iso, hour);
              else await onPlace(occ, iso, hour);
              onClose();
            }}
          >
            {timed ? 'Mover solo esta sesión' : placed ? 'Guardar este día' : 'Asignar a un día'}
          </Button>
        ) : null
      }
    >
      {occ ? (
        <div className={styles.sheetGrid}>
          <p className={styles.fieldLabel}>Día de esta semana</p>
          <div className={styles.weekdays} role="group" aria-label="Día">
            {WEEKDAYS.map((item) => (
              <button
                key={item}
                type="button"
                className={item === day ? styles.dayOn : styles.day}
                aria-label={DAY_LABEL[item]}
                aria-pressed={item === day}
                onClick={() => setDay(item)}
              >
                {DAY_SHORT[item]}
              </button>
            ))}
          </div>
          {withHour ? <ClockField label="Hora" value={start} onChange={setStart} /> : null}
          <Button variant="ghost" onClick={() => setWithHour((value) => !value)}>
            {withHour ? 'Dejar sin hora' : 'Asignar una hora'}
          </Button>
          {placed ? (
            <Button
              variant="secondary"
              loading={busy}
              onClick={async () => {
                await onUnanchor(occ);
                onClose();
              }}
            >
              Desanclar esta sesión
            </Button>
          ) : null}
          {occ.shield ? (
            <p className={styles.muted}>Esta sesión está protegida. No se cancela.</p>
          ) : (
            <Button
              variant="ghost"
              loading={busy}
              onClick={async () => {
                await onCancel(occ);
                onClose();
              }}
            >
              Cancelar esta sesión
            </Button>
          )}
        </div>
      ) : null}
    </BottomSheet>
  );
}

function surrounding(day: number): number[] {
  const prev = day === 1 ? 7 : day - 1;
  const next = day === 7 ? 1 : day + 1;
  return [prev, day, next];
}

function clockMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}
