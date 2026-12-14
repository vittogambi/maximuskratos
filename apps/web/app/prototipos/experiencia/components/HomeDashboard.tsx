'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  Calendar,
  ChevronRight,
  Clock,
  Compass,
  LayoutGrid,
  Plus,
  Target,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { projectAgenda, type AgendaRow } from '@/app/prototipos/vida/v4/agenda';
import type { Activity } from '@/app/prototipos/vida/v4/model';
import { formatMinutes, WEEK_MINUTES } from '@/app/prototipos/vida/v4/time';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import { longCivilDay, shortWeekRange, weekdayFromIso } from '@/lib/life-week';
import styles from './HomeDashboard.module.css';

const EXTERNAL_NOTE = 'Sale del prototipo hacia la aplicación';

function intervalParts(row: AgendaRow): { start: string; end: string; rangeText: string; detail: string } {
  if (row.piece === 'until') {
    return {
      start: '00:00',
      end: row.label,
      rangeText: `00:00 a ${row.label}`,
      detail: 'Desde la noche anterior',
    };
  }
  if (row.piece === 'from') {
    return {
      start: row.label,
      end: '24:00',
      rangeText: `${row.label} a 24:00`,
      detail: 'Continúa mañana',
    };
  }
  const [from, to] = row.label.split(' a ');
  return {
    start: from ?? row.label,
    end: to ?? '',
    rangeText: row.label,
    detail: formatMinutes(row.minutes),
  };
}

function pickSpotlight(rows: AgendaRow[], nowMinutes: number): { kind: 'current' | 'next' | 'done'; row: AgendaRow | null } {
  if (rows.length === 0) return { kind: 'done', row: null };
  // Check currently active block on this civil day
  const active = rows.find((row) => {
    const end = row.order + row.minutes;
    return nowMinutes >= row.order && nowMinutes < end;
  });
  if (active && active.piece === 'whole') return { kind: 'current', row: active };
  // Next non-overnight or upcoming block
  const upcoming = rows.find((row) => row.order > nowMinutes && row.piece !== 'until');
  if (upcoming) return { kind: 'next', row: upcoming };
  if (active) return { kind: 'current', row: active };
  return { kind: 'done', row: null };
}

export function HomeDashboard({
  today,
  weekStart,
  prepared,
  activities,
  nowMinutes,
  onPrepare,
  onAgenda,
  onAdd,
  onRow,
  onOrganize,
}: {
  today: string;
  weekStart: string;
  prepared: boolean;
  activities: Activity[];
  nowMinutes: number;
  onPrepare: () => void;
  onAgenda: () => void;
  onAdd: () => void;
  onRow: (row: AgendaRow) => void;
  onOrganize: (activityId: string) => void;
}) {
  const projection = projectAgenda(activities);
  const weekday = weekdayFromIso(today);
  const day = projection.days.find((row) => row.day === weekday);
  const clockRows = day?.clock ?? [];
  const openToday = day?.open ?? [];
  const spotlight = prepared ? pickSpotlight(clockRows, nowMinutes) : { kind: 'done' as const, row: null };
  const spotlightOwner = spotlight.row ? activities.find((item) => item.id === spotlight.row?.activityId) : null;

  const clockedPct = Math.min(100, (projection.clockedMinutes / WEEK_MINUTES) * 100);
  const flexPct = Math.min(100 - clockedPct, (projection.unscheduledMinutes / WEEK_MINUTES) * 100);
  const hasToOrganize = openToday.length > 0 || projection.pendingCounts.length > 0 || projection.weeklyHours.length > 0;

  let nowInserted = false;

  return (
    <section className={styles.homeWrap} data-day={weekday}>
      <div className={styles.mobileBrandBar}>
        <img src="/brand/mk-shield.png" alt="Maximus Kratos" width={24} height={26} />
        <span className={styles.avatarPill} aria-hidden="true">MK</span>
      </div>

      <header className={styles.greetingHead}>
        <p className={styles.dateEyebrow}>{longCivilDay(today)}</p>
        <h1 className={styles.greetingTitle}>
          {prepared ? 'Tu día en perspectiva.' : 'Tu semana empieza aquí.'}
        </h1>
        <p className={styles.greetingSub}>
          {prepared
            ? `Semana del ${shortWeekRange(weekStart)}. Cualquier ajuste aquí mantiene intacta tu rutina habitual.`
            : 'Ya construiste tu rutina habitual. Ahora puedes preparar esta semana concreta sin modificar esa base.'}
        </p>
      </header>

      <div className={styles.grid}>
        {/* Primary Column */}
        <div className={styles.primaryCol}>
          {/* State 1: Unprepared — Prepare Week CTA Card */}
          {!prepared ? (
            <div className={`${styles.heroCard} ${styles.heroCardNeutral}`}>
              <div className={styles.heroTop}>
                <p className={`${styles.heroKicker} ${styles.heroKickerGold}`}>Rutina habitual lista</p>
                <span className={styles.orgTag}>Semana del {shortWeekRange(weekStart)}</span>
              </div>
              <p className={styles.weekHeroLine}>
                <strong>{formatMinutes(projection.describedMinutes)}</strong>
                <span>de 168 h descritas</span>
              </p>
              <div className={styles.weekBar} aria-hidden="true">
                <i style={{ width: `${clockedPct}%`, background: '#ebe6dc' }} />
                <i style={{ width: `${flexPct}%`, background: '#ddb878' }} />
              </div>
              <div className={styles.weekThreeValues}>
                <span>
                  Con horario
                  <b data-minutes={projection.clockedMinutes}>{formatMinutes(projection.clockedMinutes)}</b>
                </span>
                <span>
                  Sin hora fija
                  <b>{formatMinutes(projection.unscheduledMinutes)}</b>
                </span>
                <span>
                  Sin describir
                  <b>{formatMinutes(projection.undescribedMinutes)}</b>
                </span>
              </div>
              <Button variant="primary" size="lg" block onClick={onPrepare}>
                Preparar esta semana
              </Button>
              <p className={styles.greetingSub} style={{ fontSize: '12.5px' }}>
                Organiza estas fechas sin modificar tu rutina habitual.
              </p>
            </div>
          ) : spotlight.row ? (
            /* State 2: Prepared with Compact Current / Next Activity */
            <div className={styles.heroCard}>
              <div className={styles.heroTop}>
                <p className={styles.heroKicker}>
                  {spotlight.kind === 'current' ? 'Actividad actual' : 'Próxima actividad'}
                </p>
                <button
                  type="button"
                  className={styles.heroActionBtn}
                  onClick={() => spotlight.row && onRow(spotlight.row)}
                >
                  Ver actividad
                  <ArrowUpRight size={15} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.heroBody}>
                <div className={styles.heroBodyLeft}>
                  <span
                    className={styles.iconBox}
                    style={{
                      background: `color-mix(in srgb, ${typeColor(spotlightOwner?.type ?? 'other')} 20%, transparent)`,
                      color: typeColor(spotlightOwner?.type ?? 'other'),
                    }}
                  >
                    <TypeMark type={spotlightOwner?.type ?? 'other'} catalogKey={spotlightOwner?.catalogKey} size={20} />
                  </span>
                  <div>
                    <h2 className={styles.heroTitle}>{spotlight.row.name}</h2>
                    <p className={styles.heroMeta}>
                      {intervalParts(spotlight.row).rangeText}, {intervalParts(spotlight.row).detail}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : clockRows.length > 0 ? (
            /* State 4: End of day */
            <div className={`${styles.heroCard} ${styles.heroCardNeutral}`}>
              <p className={`${styles.heroKicker} ${styles.heroKickerGold}`}>Cierre del día</p>
              <h2 className={styles.heroTitle}>Sin más actividades con horario hoy</h2>
              <p className={styles.greetingSub}>
                Puedes revisar tus actividades flexibles o ajustar los próximos días en Semana.
              </p>
            </div>
          ) : null}

          {/* Mobile Immediate Pending Decisions Strip (surfaces actions above full timeline) */}
          {prepared && (openToday.length > 0 || projection.pendingCounts.length > 0) ? (
            <div className={styles.quickDecisions} aria-label="Decisiones pendientes">
              <div className={styles.quickDecisionsHead}>
                <span>Por organizar</span>
                <span>{openToday.length + projection.pendingCounts.length} pendientes</span>
              </div>
              {openToday.slice(0, 1).map((row) => (
                <div key={`quick-${row.key}`} className={styles.quickDecisionItem}>
                  <span className={styles.quickDecisionCopy}>
                    <strong>{row.name}</strong>
                    <small>Hoy, {formatMinutes(row.minutes)} sin hora fija</small>
                  </span>
                  {row.canSetClock ? (
                    <button type="button" className={styles.orgAction} onClick={() => onRow(row)}>
                      Poner hora
                    </button>
                  ) : (
                    <span className={styles.orgTag}>{formatMinutes(row.minutes)}</span>
                  )}
                </div>
              ))}
              {projection.pendingCounts.slice(0, 1).map((row) => {
                const count = row.sessionCount ?? 0;
                return (
                  <div key={`quick-${row.key}`} className={styles.quickDecisionItem}>
                    <span className={styles.quickDecisionCopy}>
                      <strong>{row.name}</strong>
                      <small>
                        {count === 1 ? '1 sesión pendiente esta semana' : `${count} sesiones pendientes esta semana`}
                      </small>
                    </span>
                    <button type="button" className={styles.orgAction} onClick={() => onOrganize(row.activityId)}>
                      Organizar
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Mi día — Structured-style Timeline */}
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className={styles.sectionHead}>
              <h2>{prepared ? 'Mi día' : `Vista previa del ${longCivilDay(today).split(' ')[0].toLowerCase()}`}</h2>
              <button type="button" className={styles.linkBtn} onClick={onAgenda}>
                Ver agenda
              </button>
            </div>

            {clockRows.length > 0 ? (
              <ul className={styles.timeline}>
                {clockRows.map((row) => {
                  const owner = activities.find((item) => item.id === row.activityId);
                  const color = typeColor(owner?.type ?? 'other');
                  const parts = intervalParts(row);
                  const showNowBefore = prepared && !nowInserted && nowMinutes < row.order && row.order > 0;
                  if (showNowBefore) nowInserted = true;

                  return (
                    <li key={row.key} data-activity={row.name} style={{ display: 'grid', gap: '10px' }}>
                      {showNowBefore ? (
                        <div className={styles.nowLine} aria-hidden="true">
                          <span>Ahora</span>
                          <i />
                        </div>
                      ) : null}
                      <div className={styles.timelineRow}>
                        <div className={styles.timeRangeCol} aria-hidden="true">
                          <span className={styles.timeStart}>{parts.start}</span>
                          <span>{parts.end}</span>
                        </div>
                        <button
                          type="button"
                          className={styles.activityCardBtn}
                          onClick={() => onRow(row)}
                          aria-label={`${row.name}, ${parts.rangeText}, ${parts.detail}`}
                        >
                          <i className={styles.rail} style={{ background: color }} />
                          <span
                            className={`${styles.iconBox} ${styles.iconBoxSm}`}
                            style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                          >
                            <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={16} />
                          </span>
                          <span className={styles.cardCopy}>
                            <strong>{row.name}</strong>
                            <span>{parts.detail}</span>
                          </span>
                          <ChevronRight size={16} className={styles.chev} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              /* State 3: Day with no scheduled activities */
              <div className={styles.emptyDayCard}>
                <strong>Hoy no tienes bloques con horario fijo</strong>
                <p>
                  No hace falta llenar el reloj. Puedes consultar tus actividades flexibles abajo o abrir Semana si quieres ubicar una sesión.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Contextual Side Column */}
        <div className={styles.sideCol}>
          {/* 2-up Today Figures */}
          <div className={styles.twoMetrics}>
            <div className={styles.metricTile}>
              <Calendar size={18} aria-hidden="true" />
              <strong>{formatMinutes(day?.clockedMinutes ?? 0)}</strong>
              <span>Con horario hoy</span>
            </div>
            <div className={styles.metricTile}>
              <Clock size={18} aria-hidden="true" />
              <strong>{formatMinutes(day?.openMinutes ?? 0)}</strong>
              <span>Sin hora fija hoy</span>
            </div>
          </div>

          {/* Por organizar */}
          {hasToOrganize ? (
            <section className={styles.widgetCard} aria-label="Por organizar">
              <div className={styles.widgetHead}>
                <h2>Por organizar</h2>
                <button type="button" className={styles.widgetHeadBtn} aria-label="Ir a Semana" onClick={onAgenda}>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </button>
              </div>
              <ul className={styles.orgList}>
                {openToday.map((row) => {
                  const owner = activities.find((item) => item.id === row.activityId);
                  const color = typeColor(owner?.type ?? 'other');
                  return (
                    <li key={row.key} className={styles.orgRow} data-activity={row.name}>
                      <span style={{ color, display: 'inline-flex' }}>
                        <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={18} />
                      </span>
                      <span className={styles.orgCopy}>
                        <strong>{row.name}</strong>
                        <small>Hoy, {formatMinutes(row.minutes)} sin hora fija</small>
                      </span>
                      {prepared && row.canSetClock ? (
                        <button type="button" className={styles.orgAction} onClick={() => onRow(row)}>
                          Poner hora
                        </button>
                      ) : (
                        <span className={styles.orgTag}>{formatMinutes(row.minutes)}</span>
                      )}
                    </li>
                  );
                })}

                {projection.pendingCounts.map((row) => {
                  const owner = activities.find((item) => item.id === row.activityId);
                  const color = typeColor(owner?.type ?? 'other');
                  const count = row.sessionCount ?? 0;
                  return (
                    <li key={row.key} className={styles.orgRow} data-activity={row.name}>
                      <span style={{ color, display: 'inline-flex' }}>
                        <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={18} />
                      </span>
                      <span className={styles.orgCopy}>
                        <strong>{row.name}</strong>
                        <small>
                          {count === 1 ? '1 sesión pendiente esta semana' : `${count} sesiones pendientes esta semana`}
                        </small>
                      </span>
                      {prepared ? (
                        <button type="button" className={styles.orgAction} onClick={() => onOrganize(row.activityId)}>
                          Organizar
                        </button>
                      ) : (
                        <span className={styles.orgTag}>Por distribuir</span>
                      )}
                    </li>
                  );
                })}

                {projection.weeklyHours.map((row) => {
                  const owner = activities.find((item) => item.id === row.activityId);
                  const color = typeColor(owner?.type ?? 'other');
                  return (
                    <li key={row.key} className={styles.orgRow} data-activity={row.name}>
                      <span style={{ color, display: 'inline-flex' }}>
                        <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={18} />
                      </span>
                      <span className={styles.orgCopy}>
                        <strong>{row.name}</strong>
                        <small>Duración semanal flexible, sin día fijo</small>
                      </span>
                      <span className={styles.orgTag}>{formatMinutes(row.minutes)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* Esta semana — Protagonist Metric Card */}
          <section className={styles.widgetCard} aria-label="Resumen de esta semana">
            <div className={styles.widgetHead}>
              <h2>Esta semana</h2>
              <button type="button" className={styles.widgetHeadBtn} aria-label="Ver resumen semanal" onClick={onAgenda}>
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
            </div>
            <p className={styles.weekHeroLine}>
              <strong>{formatMinutes(projection.describedMinutes)}</strong>
              <span>de 168 h descritas</span>
            </p>
            <div
              className={styles.weekBar}
              role="img"
              aria-label={`${formatMinutes(projection.clockedMinutes)} con horario, ${formatMinutes(projection.unscheduledMinutes)} flexibles, ${formatMinutes(projection.undescribedMinutes)} sin describir`}
            >
              <i style={{ width: `${clockedPct}%`, background: '#ebe6dc' }} />
              <i style={{ width: `${flexPct}%`, background: '#ddb878' }} />
            </div>
            <div className={styles.weekFoot}>
              <span data-minutes={projection.clockedMinutes}>{formatMinutes(projection.clockedMinutes)} con horario</span>
              <span>{formatMinutes(projection.unscheduledMinutes)} flexibles</span>
            </div>
            <p className={styles.greetingSub} style={{ fontSize: '12.5px' }}>
              Sin describir: {formatMinutes(projection.undescribedMinutes)}. No equivale necesariamente a tiempo libre.
            </p>
          </section>

          {/* Sigue construyendo */}
          <section style={{ display: 'grid', gap: '10px' }} aria-label="Sigue construyendo">
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
              Sigue construyendo
            </h2>
            <div className={styles.toolsList}>
              <button type="button" className={styles.toolItem} onClick={onAdd}>
                <span className={styles.toolLeft}>
                  <Plus size={18} aria-hidden="true" />
                  <span>
                    <strong>Añadir actividad</strong>
                    <span>Completa o ajusta tu rutina habitual</span>
                  </span>
                </span>
                <ChevronRight size={16} className={styles.chev} aria-hidden="true" />
              </button>
              <Link href="/planes" className={styles.toolItem}>
                <span className={styles.toolLeft}>
                  <LayoutGrid size={18} aria-hidden="true" />
                  <span>
                    <strong>Planes</strong>
                    <span>{EXTERNAL_NOTE}</span>
                  </span>
                </span>
                <ArrowUpRight size={16} className={styles.chev} aria-hidden="true" />
              </Link>
              <Link href="/perfil" className={styles.toolItem}>
                <span className={styles.toolLeft}>
                  <Compass size={18} aria-hidden="true" />
                  <span>
                    <strong>Conocerme mejor</strong>
                    <span>{EXTERNAL_NOTE}</span>
                  </span>
                </span>
                <ArrowUpRight size={16} className={styles.chev} aria-hidden="true" />
              </Link>
              <Link href="/proposito" className={styles.toolItem}>
                <span className={styles.toolLeft}>
                  <Target size={18} aria-hidden="true" />
                  <span>
                    <strong>Definir mi dirección</strong>
                    <span>{EXTERNAL_NOTE}</span>
                  </span>
                </span>
                <ArrowUpRight size={16} className={styles.chev} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
