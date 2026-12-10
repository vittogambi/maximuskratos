'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ClockField } from './v4/ClockField';
import styles from './v4/Fundacion.module.css';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from './v4/model';
import { TypeMark } from './v4/TypeMark';
import { formatMinutes } from './v4/time';
import type { OccurrenceView, SnapshotResponse, TemplateActivity } from './life-types';
import { isoFromWeekday, weekdayFromIso } from './present';

export function RealWeek({
  snapshot,
  templateActivities,
  busy,
  onOpenWeek,
  onMove,
  onUnanchor,
  onCancel,
  onPlace,
}: {
  snapshot: SnapshotResponse;
  templateActivities: TemplateActivity[];
  busy: boolean;
  onOpenWeek: () => Promise<unknown>;
  onMove: (occ: OccurrenceView, day: string, start: string) => Promise<unknown>;
  onUnanchor: (occ: OccurrenceView) => Promise<unknown>;
  onCancel: (occ: OccurrenceView) => Promise<unknown>;
  onPlace: (occ: OccurrenceView, day: string, start: string) => Promise<unknown>;
}) {
  const [focusDay, setFocusDay] = useState(1);
  const [session, setSession] = useState<OccurrenceView | null>(null);
  const realized = snapshot.mode === 'REALIZED';
  const occs = snapshot.activities.flatMap((activity) =>
    (activity.allOccurrences ?? activity.occurrences).map((occ) => ({
      occ,
      activity,
    })),
  );
  const live = occs.filter((row) => row.occ.status !== 'CANCELLED');
  const focusIso = isoFromWeekday(snapshot.weekStart, focusDay);
  const dayRows = live.filter((row) => row.occ.plannedDay === focusIso);
  const unplaced = live.filter((row) => !row.occ.plannedDay);
  const cancelled = occs.filter((row) => row.occ.status === 'CANCELLED');

  if (!realized) {
    return (
      <section>
        <p className={styles.kicker}>Semana real</p>
        <h1 className={styles.titleCompact}>Aún no está materializada</h1>
        <p className={styles.muted}>
          Consultar la plantilla habitual no crea ocurrencias. Abre explícitamente la semana del reloj para
          materializarla.
        </p>
        <Button variant="primary" className={styles.cta} loading={busy} onClick={onOpenWeek}>
          Abrir la semana del reloj
        </Button>
      </section>
    );
  }

  return (
    <section>
      <p className={styles.kicker}>Semana real</p>
      <h1 className={styles.titleCompact}>
        {DAY_LABEL[focusDay]}, {focusIso}
      </h1>
      <p className={styles.muted}>Ocurrencias persistidas de {snapshot.weekStart}. Una excepción no cambia la plantilla.</p>
      <div className={styles.weekdays} role="tablist" aria-label="Día de la semana real">
        {WEEKDAYS.map((day) => (
          <button
            key={day}
            type="button"
            className={day === focusDay ? styles.dayOn : styles.day}
            onClick={() => setFocusDay(day)}
          >
            {DAY_SHORT[day]}
          </button>
        ))}
      </div>
      <div className={styles.agenda}>
        {dayRows.map(({ occ, activity }) => {
          const habitual = templateActivities.find((row) => row.id === activity.id);
          const line = habitual?.policy?.schedule.lines.find((item) => item.key === occ.habitualKey);
          const differs = Boolean(
            line &&
              line.kind === 'CLOCK' &&
              (occ.plannedStart !== line.start || occ.plannedDay !== isoFromWeekday(snapshot.weekStart, line.days[0] ?? 1) || occ.origin === 'WEEK'),
          );
          const clockDiffers =
            line?.kind === 'CLOCK' &&
            (occ.plannedStart !== line.start ||
              occ.plannedEnd !== line.end ||
              (occ.plannedDay ? weekdayFromIso(occ.plannedDay) !== line.days[0] && !line.days.includes(weekdayFromIso(occ.plannedDay)) : false) ||
              occ.status === 'MOVED');
          return (
            <button
              key={occ.id}
              type="button"
              className={styles.agendaItem}
              data-testid={`occ-${occ.id}`}
              data-occurrence-id={occ.id}
              data-activity-id={activity.id}
              data-slot={occ.slot}
              onClick={() => setSession(occ)}
            >
              <span className={styles.when}>
                <b>{occ.plannedStart ?? 'Sin hora'}</b>
                <span>{occ.plannedEnd ?? ''}</span>
              </span>
              <span className={styles.agendaBody}>
                <span className={styles.agendaName}>
                  <TypeMark type={(activity.policy?.typeKey ?? 'other') as Parameters<typeof TypeMark>[0]['type']} size={16} />
                  {activity.policy?.title}
                </span>
                <span className={styles.activityMeta}>
                  {formatMinutes(occ.nominalMinutes ?? 0)}
                  {clockDiffers || differs || occ.status === 'MOVED' ? '. Difiere de lo habitual.' : ''}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {unplaced.length > 0 ? (
        <div className={styles.unplaced}>
          <h2 className={styles.sectionTitle}>Sesiones sin día</h2>
          {unplaced.map(({ occ, activity }) => (
            <div key={occ.id} className={styles.sessionRow}>
              <span>
                {activity.policy?.title}
                <small> {formatMinutes(occ.nominalMinutes ?? 0)}</small>
              </span>
              <button type="button" className={styles.rename} onClick={() => setSession(occ)}>
                Colocar esta sesión
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {cancelled.length > 0 ? (
        <p className={styles.muted}>
          {cancelled.length === 1 ? '1 sesión cancelada en esta semana.' : `${cancelled.length} sesiones canceladas en esta semana.`}
        </p>
      ) : null}
      <SessionSheet
        occ={session}
        weekStart={snapshot.weekStart}
        busy={busy}
        onClose={() => setSession(null)}
        onMove={onMove}
        onPlace={onPlace}
        onUnanchor={onUnanchor}
        onCancel={onCancel}
      />
    </section>
  );
}

function SessionSheet({
  occ,
  weekStart,
  busy,
  onClose,
  onMove,
  onPlace,
  onUnanchor,
  onCancel,
}: {
  occ: OccurrenceView | null;
  weekStart: string;
  busy: boolean;
  onClose: () => void;
  onMove: (occ: OccurrenceView, day: string, start: string) => Promise<unknown>;
  onPlace: (occ: OccurrenceView, day: string, start: string) => Promise<unknown>;
  onUnanchor: (occ: OccurrenceView) => Promise<unknown>;
  onCancel: (occ: OccurrenceView) => Promise<unknown>;
}) {
  const [day, setDay] = useState(1);
  const [start, setStart] = useState('19:00');
  useEffect(() => {
    if (!occ) return;
    setDay(occ.plannedDay ? weekdayFromIso(occ.plannedDay) : 1);
    setStart(occ.plannedStart ?? '19:00');
  }, [occ]);
  const placed = Boolean(occ?.plannedDay && occ.plannedStart);
  return (
    <BottomSheet
      open={occ !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Esta sesión"
      description="Cambia solo la ocurrencia de esta semana."
      actions={
        occ ? (
          <Button
            variant="secondary"
            className={styles.cta}
            loading={busy}
            onClick={async () => {
              const iso = isoFromWeekday(weekStart, day);
              if (placed) await onMove(occ, iso, start);
              else await onPlace(occ, iso, start);
              onClose();
            }}
          >
            {placed ? 'Mover solo esta sesión' : 'Asignar hora a esta sesión'}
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
                onClick={() => setDay(item)}
              >
                {DAY_SHORT[item]}
              </button>
            ))}
          </div>
          <ClockField label="Hora" value={start} onChange={setStart} />
          {placed ? (
            <Button
              variant="secondary"
              loading={busy}
              onClick={async () => {
                await onUnanchor(occ);
                onClose();
              }}
            >
              Quitar horario de esta sesión
            </Button>
          ) : null}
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
        </div>
      ) : null}
    </BottomSheet>
  );
}
