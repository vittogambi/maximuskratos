'use client';

import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { dimsCopy, incompleteCopy, programmingKind, scheduleHeadline, scheduledDays, weekdayMarks, weeklyHoursHint, type ProgrammingKind } from './copy';
import styles from './Fundacion.module.css';
import type { Activity } from './model';
import { DAY_SHORT } from './model';
import { TypeMark } from './TypeMark';
import { formatMinutes, scheduleContribution } from './time';

const SECTIONS: { kind: ProgrammingKind; title: string }[] = [
  { kind: 'pending', title: 'Pendientes de configurar' },
  { kind: 'clock', title: 'Con horario definido' },
  { kind: 'mixed', title: 'Programación mixta' },
  { kind: 'flex', title: 'Flexibles, sin hora fija' },
  { kind: 'metric', title: 'Indicadores cuantitativos' },
  { kind: 'wish', title: 'Deseos todavía no incorporados' },
];

export function SetupScreen({
  activities,
  onEdit,
  onIncorporate,
}: {
  activities: Activity[];
  onEdit: (id: string) => void;
  onIncorporate: (id: string) => void;
}) {
  const temporal = activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric' && activity.schedule.kind !== 'metric',
  );
  const configured = temporal.filter((activity) => activity.configured && programmingKind(activity) !== 'pending');
  const metrics = activities.filter((activity) => programmingKind(activity) === 'metric');
  const wishes = activities.filter((activity) => programmingKind(activity) === 'wish');

  return (
    <section>
      <h1 className={styles.titleCompact}>Las actividades que sostienen tu semana</h1>
      <p className={styles.leadTight}>La sección depende de cómo está programada cada actividad ahora, no de su tipo original.</p>
      <p className={styles.progressNote}>
        {configured.length} de {temporal.length} {temporal.length === 1 ? 'actividad configurada' : 'actividades configuradas'}
        {metrics.length ? `, ${metrics.length === 1 ? '1 indicador' : `${metrics.length} indicadores`}` : ''}
        {wishes.length ? `, ${wishes.length === 1 ? '1 deseo' : `${wishes.length} deseos`}` : ''}.
      </p>
      {SECTIONS.map((section) => {
        const rows = activities.filter((activity) => programmingKind(activity) === section.kind);
        if (rows.length === 0) return null;
        return (
          <div key={section.kind}>
            <h2 className={styles.sectionTitle}>{section.title}</h2>
            <div className={styles.panel}>
              {rows.map((activity) =>
                section.kind === 'wish' ? (
                  <div key={activity.id} className={styles.wishRow}>
                    <div className={styles.wishHead}>
                      <span className={styles.activityName}>
                        <TypeMark type={activity.type} />
                        {activity.name}
                      </span>
                      <Button variant="ghost" onClick={() => onIncorporate(activity.id)}>
                        Incorporar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <ActivityRow
                    key={activity.id}
                    activity={activity}
                    onEdit={onEdit}
                    showDays={section.kind === 'clock' || section.kind === 'mixed'}
                    metric={section.kind === 'metric'}
                  />
                ),
              )}
            </div>
            {section.kind === 'clock' || section.kind === 'mixed' || section.kind === 'flex' ? (
              <SectionTotals activities={rows} estimatedOnly={section.kind === 'flex'} />
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

function SectionTotals({ activities, estimatedOnly = false }: { activities: Activity[]; estimatedOnly?: boolean }) {
  const reserved = activities.reduce((sum, activity) => sum + scheduleContribution(activity).reserved, 0);
  const estimated = activities.reduce((sum, activity) => sum + scheduleContribution(activity).estimated, 0);
  return (
    <div className={styles.sectionTotals}>
      {estimatedOnly ? (
        <p>
          Duración estimada en esta sección: <b>{formatMinutes(estimated)}</b>
        </p>
      ) : (
        <>
          <p>
            Con horario en esta sección: <b>{formatMinutes(reserved)}</b>
          </p>
          {estimated > 0 ? (
            <p>
              Duración estimada en esta sección: <b>{formatMinutes(estimated)}</b>
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function ActivityRow({
  activity,
  onEdit,
  showDays = false,
  metric = false,
}: {
  activity: Activity;
  onEdit: (id: string) => void;
  showDays?: boolean;
  metric?: boolean;
}) {
  const days = scheduledDays(activity);
  const missing = incompleteCopy(activity);
  const part = scheduleContribution(activity);
  return (
    <button type="button" className={styles.activityCard} onClick={() => onEdit(activity.id)}>
      <div className={styles.activityHead}>
        <span className={styles.activityName}>
          <TypeMark type={activity.type} />
          {activity.name}
        </span>
        <span className={styles.activityHours}>
          {metric ? null : weeklyHoursHint(activity)}
          <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
        </span>
      </div>
      <p className={styles.activityMeta}>{scheduleHeadline(activity)}</p>
      {!metric && part.reserved > 0 && part.estimated > 0 ? (
        <p className={styles.activityMeta}>
          {formatMinutes(part.reserved)} reservadas, {formatMinutes(part.estimated)} estimadas, {formatMinutes(part.reserved + part.estimated)} en total
        </p>
      ) : null}
      {missing ? <p className={styles.incomplete}>{missing}</p> : null}
      {showDays ? (
        <div className={styles.weekdays} aria-hidden="true">
          {weekdayMarks(days).map((item) => (
            <span key={item.day} className={item.on ? styles.dayMarkOn : styles.dayMark}>
              {DAY_SHORT[item.day]}
            </span>
          ))}
        </div>
      ) : null}
      {metric ? <p className={styles.muted}>No ocupa tiempo en el calendario.</p> : null}
      <p className={styles.dims}>{dimsCopy(activity)}</p>
    </button>
  );
}
