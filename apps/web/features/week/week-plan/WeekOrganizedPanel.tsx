'use client';

import { ChevronDown } from 'lucide-react';
import { useMemo } from 'react';
import { civilDayLabel } from '@/lib/dashboard-next';
import { buildWeekAgenda } from '@/lib/life/week-agenda';
import { type WeekPlanWeekView } from '@/lib/week-plan-api';
import { ButtonLink } from '@/components/ui/Button';
import styles from './WeekOrganizedPanel.module.css';

type Props = {
  view: WeekPlanWeekView;
  selectedDay: string;
  hideActionIds: Set<string>;
  layout?: 'disclosure' | 'context';
  /** Avoids duplicating «Revisar organización» when WeekReviewAccess already renders it below. */
  hideReviewLink?: boolean;
};

function blockBadge(kind: string, marks?: string[]): { label: string; tone: 'commitment' | 'rest' | 'space' | 'action' } {
  const upper = kind.toUpperCase();
  if (upper === 'REST' || upper === 'DESCANSO') return { label: 'Descanso', tone: 'rest' };
  if (upper === 'REVIEW') return { label: 'Revisión', tone: 'space' };
  if (upper === 'SPACE' || marks?.some((m) => /espacio/i.test(m))) return { label: 'Espacio', tone: 'space' };
  if (upper === 'ACTION') return { label: 'Acción', tone: 'action' };
  return { label: 'Compromiso', tone: 'commitment' };
}

function isoWeekdayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function WeekOrganizedPanel({ view, selectedDay, hideActionIds, layout = 'disclosure', hideReviewLink = false }: Props) {
  const org = view.organization;
  const days = useMemo(() => {
    if (!org) return [];
    return buildWeekAgenda(
      org.payload,
      view.weekStart,
      view.today,
      view.catalog,
      view.previousWeekPayload,
      { hideRegistrableActionIds: hideActionIds },
    );
  }, [org, view, hideActionIds]);

  if (!org) return null;

  const day = days.find((d) => d.day === selectedDay) ?? days[0];
  const focus = org.payload.focus?.area ? formatFocusArea(org.payload.focus.area) : null;

  if (layout === 'context') {
    if (!day) return null;
    return (
      <section className={styles.context} aria-labelledby="mk-week-day-context-title">
        <div className={styles.contextHead}>
          <h2 id="mk-week-day-context-title" className={styles.title}>Agenda del día</h2>
          {focus ? <span className={styles.focusTag}>{focus}</span> : null}
        </div>
        {org.payload.result?.outcome?.trim() ? (
          <p className={styles.outcomeNote}>{org.payload.result.outcome.trim()}</p>
        ) : null}
        {day.overlaps.length > 0 ? (
          <p className={styles.overlapNote} role="status">
            Hay bloques que se cruzan este día ({day.overlaps.map((o) => `${o.a} y ${o.b}`).join(', ')}). Puedes moverlos en Ajustar organización.
          </p>
        ) : null}
        {day.timed.length === 0 && day.untimed.length === 0 ? (
          <p className={styles.empty}>Sin compromisos ni descanso anotados este día.</p>
        ) : (
          <ul className={styles.list}>
            {day.timed.map((row, index) => {
              const badge = blockBadge(row.kind, row.marks);
              const wd = isoWeekdayOf(day.day);
              return (
                <li key={`${row.sourceId}-${row.start}-${index}`} className={styles.row}>
                  <span className={styles.time}>{`${row.start} a ${row.end}`}</span>
                  <span className={styles.rowMain}>
                    <span className={styles.label}>{row.label}</span>
                    {row.continuesMonday ? (
                      <span className={styles.subMark}>{wd === 7 ? 'Sigue el lunes' : 'Sigue al día siguiente'}</span>
                    ) : null}
                    {row.fromSunday ? (
                      <span className={styles.subMark}>{wd === 1 ? 'Desde el domingo' : 'Desde la noche anterior'}</span>
                    ) : null}
                  </span>
                  <span className={`${styles.badge} ${styles[`badge_${badge.tone}`]}`}>{badge.label}</span>
                </li>
              );
            })}
            {day.untimed.map((row, index) => {
              const badge = blockBadge(row.kind, row.marks);
              return (
                <li key={`${row.label}-${index}`} className={styles.row}>
                  <span className={styles.time}>Flexible</span>
                  <span className={styles.rowMain}>
                    <span className={styles.label}>{row.label}</span>
                  </span>
                  <span className={`${styles.badge} ${styles[`badge_${badge.tone}`]}`}>{badge.label}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className={styles.hint}>{day.unassigned.text}</p>
        {org.payload.obstacles.length > 0 ? (
          <details className={styles.obstacles}>
            <summary className={styles.obstaclesSummary}>
              <span>Si surge un imprevisto ({org.payload.obstacles.length})</span>
              <ChevronDown size={15} className={styles.chevron} aria-hidden />
            </summary>
            <ul className={styles.obstaclesList}>
              {org.payload.obstacles.map((ob) => (
                <li key={ob.id} className={styles.obstacleItem}>
                  <strong>{ob.obstacle}</strong>
                  {ob.alternative ? <span>Alternativa mínima: {ob.alternative}</span> : null}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <p className={styles.hint}>Los compromisos y descansos son referencia de tu día. Solo las acciones de plan se marcan como hechas.</p>
        {org.reviewAt ? (
          <p className={styles.hint}>
            {`Revisión de la organización: ${civilDayLabel(org.reviewAt) ?? org.reviewAt}${org.payload.reviewTime ? ` a las ${org.payload.reviewTime}` : ''}.`}
          </p>
        ) : null}
        <div className={styles.links}>
          <ButtonLink variant="ghost" href={`/semana/ajustar?semana=${view.weekStart}`}>
            Ajustar organización
          </ButtonLink>
          {org.reviewCompletedAt || hideReviewLink ? null : (
            <ButtonLink variant="ghost" href={`/semana/organizacion?semana=${view.weekStart}`}>
              Revisar organización
            </ButtonLink>
          )}
        </div>
      </section>
    );
  }

  const summary = focus ? `Tu organización: ${focus}` : 'Tu organización del día';

  return (
    <details className={styles.disclosure}>
      <summary className={styles.summary}>
        <span>{summary}</span>
        <ChevronDown size={16} className={styles.chevron} aria-hidden />
      </summary>
      <section className={styles.body} aria-labelledby="mk-wp-semana-org-title">
        <MotionLegacyOrg org={org} day={day} view={view} focus={focus} />
      </section>
    </details>
  );
}

function formatFocusArea(area: string): string {
  switch (area) {
    case 'REST_BODY':
      return 'Descanso y cuerpo';
    case 'TASKS':
      return 'Tareas y orden';
    case 'RELATIONSHIPS':
      return 'Relaciones';
    case 'MONEY':
      return 'Dinero';
    case 'PERSONAL_SPACE':
      return 'Espacio personal';
    case 'MENTALIDAD':
      return 'Mentalidad';
    case 'FINANZAS':
      return 'Finanzas';
    case 'RELACIONES':
      return 'Relaciones';
    case 'SALUD_FISICA':
      return 'Salud física';
    default:
      return area;
  }
}

function MotionLegacyOrg({
  org,
  day,
  view,
  focus,
}: {
  org: NonNullable<WeekPlanWeekView['organization']>;
  day: ReturnType<typeof buildWeekAgenda>[number] | undefined;
  view: WeekPlanWeekView;
  focus: string | null;
}) {
  return (
    <>
      <MotionLegacyHeader org={org} view={view} focus={focus} />
      {day ? (
        <MotionLegacyDay day={day} />
      ) : null}
      <p className={styles.hint}>Las acciones registrables están abajo. Aquí ves compromisos, descanso y ubicaciones programadas.</p>
    </>
  );
}

function MotionLegacyHeader({
  org,
  view,
  focus,
}: {
  org: NonNullable<WeekPlanWeekView['organization']>;
  view: WeekPlanWeekView;
  focus: string | null;
}) {
  return (
    <div className={styles.head}>
      <h2 id="mk-wp-semana-org-title" className={styles.heading}>Tu organización</h2>
      {org.reviewAt ? <p className={styles.hint}>{`Revisión de la organización: ${civilDayLabel(org.reviewAt) ?? org.reviewAt}.`}</p> : null}
      <ButtonLink variant="ghost" href={`/semana/ajustar?semana=${view.weekStart}`}>
        Ajustar organización
      </ButtonLink>
      {org.reviewCompletedAt ? (
        <p className={styles.hint}>Ya revisaste cómo viviste esta semana.</p>
      ) : (
        <ButtonLink variant="ghost" href={`/semana/organizacion?semana=${view.weekStart}`}>
          Revisar organización
        </ButtonLink>
      )}
      {focus ? <p className={styles.hint}>{`Prioridad: ${focus}`}</p> : null}
      {org.payload.result?.outcome ? <p className={styles.hint}>{`Resultado: ${org.payload.result.outcome}`}</p> : null}
    </div>
  );
}

function MotionLegacyDay({ day }: { day: ReturnType<typeof buildWeekAgenda>[number] }) {
  return (
    <div className={styles.dayBlock}>
      <p className={styles.dayTitle}>Contexto del día</p>
      {day.timed.length === 0 && day.untimed.length === 0 ? (
        <p className={styles.hint}>Sin bloques anotados para este día.</p>
      ) : null}
      <ul className={styles.dayList}>
        {day.timed.map((row) => (
          <li key={`${row.start}-${row.label}`}>
            <strong>{`${row.start} a ${row.end}`}</strong> {row.label}
          </li>
        ))}
        {day.untimed.map((row) => (
          <li key={row.label}>{row.label}</li>
        ))}
      </ul>
      <p className={styles.hint}>{day.unassigned.text}</p>
    </div>
  );
}
