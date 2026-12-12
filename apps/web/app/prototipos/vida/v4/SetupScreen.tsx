'use client';

import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { incompleteCopy, isPendingConfig, programmingKind, scheduleHeadline, scheduledDays, weekdayMarks, weeklyHoursHint, type ProgrammingKind } from './copy';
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
  { kind: 'metric', title: 'Datos que registro' },
  { kind: 'wish', title: 'Deseos, todavía no en la semana' },
];

export function SetupScreen({
  activities,
  onEdit,
  onIncorporate,
  onAddRest,
}: {
  activities: Activity[];
  onEdit: (id: string) => void;
  onIncorporate: (id: string) => void;
  onAddRest?: () => void;
}) {
  const temporal = activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric' && activity.schedule.kind !== 'metric',
  );
  const configured = temporal.filter((activity) => !isPendingConfig(activity));
  const pending = temporal.filter(isPendingConfig);
  const rest = activities.find((activity) => activity.role === 'rest' && activity.incorporation === 'INCORPORATED');
  const metrics = activities.filter((activity) => programmingKind(activity) === 'metric');
  const wishes = activities.filter((activity) => programmingKind(activity) === 'wish');
  const next = pending[0] ?? null;

  return (
    <section>
      <h1 className={styles.titleCompact}>¿Cuándo haces cada actividad?</h1>
      <p className={styles.leadTight}>Indica cuánto tiempo les dedicas. No necesitas asignar una hora exacta a todas.</p>
      <p className={styles.progressNote}>
        {configured.length} de {temporal.length} {temporal.length === 1 ? 'actividad configurada' : 'actividades configuradas'}
        {metrics.length ? `, ${metrics.length === 1 ? '1 indicador' : `${metrics.length} indicadores`}` : ''}
        {wishes.length ? `, ${wishes.length === 1 ? '1 deseo' : `${wishes.length} deseos`}` : ''}.
      </p>
      {!rest ? (
        <div className={styles.callout}>
          <strong>Empieza por tu descanso</strong>
          <p>Es necesario para confirmar. Puede ser un horario parecido cada día o una cantidad de horas, sin hora fija.</p>
          {onAddRest ? (
            <Button variant="secondary" onClick={onAddRest}>
              Añadir descanso
            </Button>
          ) : null}
        </div>
      ) : isPendingConfig(rest) ? (
        <div className={styles.callout}>
          <strong>Empieza por tu descanso</strong>
          <p>¿Cómo sueles dormir? No hace falta un horario perfecto.</p>
          <Button variant="secondary" onClick={() => onEdit(rest.id)}>
            Configurar descanso
          </Button>
        </div>
      ) : null}
      {next && next.role !== 'rest' ? (
        <div className={styles.nextCard}>
          <p className={styles.muted}>Siguiente</p>
          <button type="button" className={styles.activityCard} onClick={() => onEdit(next.id)}>
            <div className={styles.activityHead}>
              <span className={styles.activityName}>
                <TypeMark type={next.type} />
                {next.name}
              </span>
              <span className={styles.activityHours}>
                Configurar
                <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
              </span>
            </div>
          </button>
        </div>
      ) : null}
      {SECTIONS.map((section) => {
        const rows = activities.filter(
          (activity) =>
            programmingKind(activity) === section.kind &&
            !(section.kind === 'pending' && next && activity.id === next.id && next.role !== 'rest'),
        );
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
                    pending={section.kind === 'pending'}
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
  pending = false,
}: {
  activity: Activity;
  onEdit: (id: string) => void;
  showDays?: boolean;
  metric?: boolean;
  pending?: boolean;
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
          {pending ? 'Configurar' : metric ? null : weeklyHoursHint(activity)}
          <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
        </span>
      </div>
      {pending ? (
        <p className={styles.incomplete}>{missing ?? 'Indica cuándo o cuánto tiempo le dedicas'}</p>
      ) : (
        <p className={styles.activityMeta}>{scheduleHeadline(activity)}</p>
      )}
      {!metric && !pending && part.reserved > 0 && part.estimated > 0 ? (
        <p className={styles.activityMeta}>
          {formatMinutes(part.reserved)} con horario, {formatMinutes(part.estimated)} flexibles, {formatMinutes(part.reserved + part.estimated)} en total
        </p>
      ) : null}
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
    </button>
  );
}
