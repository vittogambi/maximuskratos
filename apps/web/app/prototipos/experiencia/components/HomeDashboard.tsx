'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  History,
  Plus,
  Target,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { projectAgenda, type AgendaRow } from '@/app/prototipos/vida/v4/agenda';
import type { Activity } from '@/app/prototipos/vida/v4/model';
import { formatMinutes, WEEK_MINUTES } from '@/app/prototipos/vida/v4/time';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import { longCivilDay, shortWeekRange, weekdayFromIso } from '@/lib/life-week';
import { presentNameByRaw } from '../experience-model';
import styles from './HomeDashboard.module.css';

const EXTERNAL_NOTE = 'Sale del prototipo hacia la aplicación.';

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

function pickSpotlight(
  rows: AgendaRow[],
  nowMinutes: number,
): { kind: 'current' | 'next' | 'done'; row: AgendaRow | null; simultaneousCount: number } {
  if (rows.length === 0) return { kind: 'done', row: null, simultaneousCount: 0 };
  const activeAll = rows.filter((row) => {
    const end = row.order + row.minutes;
    return nowMinutes >= row.order && nowMinutes < end;
  });
  const activeWhole = activeAll.find((row) => row.piece === 'whole');
  if (activeWhole) {
    return { kind: 'current', row: activeWhole, simultaneousCount: Math.max(0, activeAll.length - 1) };
  }
  const upcoming = rows.find((row) => row.order > nowMinutes && row.piece !== 'until');
  if (upcoming) return { kind: 'next', row: upcoming, simultaneousCount: 0 };
  if (activeAll[0]) return { kind: 'current', row: activeAll[0], simultaneousCount: Math.max(0, activeAll.length - 1) };
  return { kind: 'done', row: null, simultaneousCount: 0 };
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
  const [showEarlier, setShowEarlier] = useState(false);

  const projection = projectAgenda(activities);
  const weekday = weekdayFromIso(today);
  const day = projection.days.find((row) => row.day === weekday);
  const clockRows = day?.clock ?? [];
  const openToday = day?.open ?? [];
  const spotlight = prepared ? pickSpotlight(clockRows, nowMinutes) : { kind: 'done' as const, row: null, simultaneousCount: 0 };
  const spotlightOwner = spotlight.row ? activities.find((item) => item.id === spotlight.row?.activityId) : null;

  // Separate earlier blocks (strictly neutral "planificadas", NEVER marked done/completed!)
  const earlierRows = prepared ? clockRows.filter((row) => row.order + row.minutes <= nowMinutes) : [];
  const canCollapseEarlier = prepared && earlierRows.length >= 2;
  const visibleRows = canCollapseEarlier && !showEarlier ? clockRows.filter((row) => row.order + row.minutes > nowMinutes) : clockRows;
  const earlierMinutes = earlierRows.reduce((sum, row) => sum + row.minutes, 0);

  const clockedPct = Math.min(100, (projection.clockedMinutes / WEEK_MINUTES) * 100);
  const flexPct = Math.min(100 - clockedPct, (projection.unscheduledMinutes / WEEK_MINUTES) * 100);
  const totalWeeklyHoursMinutes = projection.weeklyHours.reduce((sum, row) => sum + row.minutes, 0);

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
        {!prepared ? (
          <p className={styles.greetingSub}>
            Ya representaste tu rutina habitual. Prepara esta semana concreta para organizar tus días sin cambiar esa base.
          </p>
        ) : null}
      </header>

      <div className={styles.grid}>
        {/* Question 1: ¿Qué está pasando hoy? */}
        <div className={styles.primaryCol}>
          {!prepared ? (
            <div className={`${styles.heroCard} ${styles.heroCardNeutral}`}>
              <div className={styles.heroTop}>
                <p className={`${styles.heroKicker} ${styles.heroKickerGold}`}>Rutina habitual</p>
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
                  <h2 className={styles.heroTitle}>{presentNameByRaw(spotlight.row.name, spotlightOwner?.catalogKey)}</h2>
                  <p className={styles.heroMeta}>
                    {intervalParts(spotlight.row).rangeText}, {intervalParts(spotlight.row).detail}
                    {spotlight.simultaneousCount > 0
                      ? ` (+${spotlight.simultaneousCount} simultánea)`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          ) : clockRows.length > 0 ? (
            <div className={`${styles.heroCard} ${styles.heroCardNeutral}`}>
              <p className={`${styles.heroKicker} ${styles.heroKickerGold}`}>Cierre del día</p>
              <h2 className={styles.heroTitle}>Sin más actividades con horario hoy</h2>
              <p className={styles.greetingSub}>
                Puedes consultar tus actividades flexibles o ajustar los próximos días en Semana.
              </p>
            </div>
          ) : null}

          {/* Clean inline daily metrics (18 h Con horario hoy | 1 h Sin hora fija hoy) */}
          <div className={styles.todayStrip} aria-label="Resumen de hoy">
            <div className={styles.todayMetric}>
              <strong>{formatMinutes(day?.clockedMinutes ?? 0)}</strong>
              <span>Con horario hoy</span>
            </div>
            <div className={styles.todayMetric}>
              <strong>{formatMinutes(day?.openMinutes ?? 0)}</strong>
              <span>Sin hora fija hoy</span>
            </div>
          </div>

          {/* Question 2 (Today scope): Por organizar hoy — Appears ONCE, never duplicated! */}
          {openToday.length > 0 ? (
            <section className={styles.widgetCard} aria-label="Por organizar hoy">
              <div className={styles.widgetHead}>
                <h2>Por organizar hoy</h2>
                <span className={styles.widgetCount}>
                  {openToday.length === 1 ? '1 actividad' : `${openToday.length} actividades`}
                </span>
              </div>
              <ul className={styles.orgList}>
                {openToday.map((row) => {
                  const owner = activities.find((item) => item.id === row.activityId);
                  const color = typeColor(owner?.type ?? 'other');
                  const displayName = presentNameByRaw(row.name, owner?.catalogKey);
                  return (
                    <li key={row.key} className={styles.orgRow} data-activity={row.name}>
                      <span style={{ color, display: 'inline-flex' }}>
                        <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={18} />
                      </span>
                      <span className={styles.orgCopy}>
                        <strong>{displayName}</strong>
                        <small>{formatMinutes(row.minutes)} sin horario fijo</small>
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
              </ul>
            </section>
          ) : null}

          {/* Mi día — Contextual Timeline with collapsible earlier blocks (never marked done) */}
          <div style={{ display: 'grid', gap: '10px' }}>
            <div className={styles.sectionHead}>
              <h2>{prepared ? 'Mi día' : `Vista previa del ${longCivilDay(today).split(' ')[0].toLowerCase()}`}</h2>
              <button type="button" className={styles.linkBtn} onClick={onAgenda}>
                Ver agenda
              </button>
            </div>

            {canCollapseEarlier ? (
              <button
                type="button"
                className={styles.earlierToggle}
                aria-expanded={showEarlier}
                onClick={() => setShowEarlier((v) => !v)}
              >
                <span className={styles.earlierToggleLeft}>
                  <History size={15} aria-hidden="true" />
                  <span>
                    {earlierRows.length} actividades anteriores, {formatMinutes(earlierMinutes)} planificadas
                  </span>
                </span>
                {showEarlier ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
              </button>
            ) : null}

            {clockRows.length > 0 ? (
              <ul className={styles.timeline}>
                {canCollapseEarlier && !showEarlier && visibleRows.length > 0 ? (
                  <li>
                    <div className={styles.nowLine} aria-hidden="true">
                      <span>Ahora</span>
                      <i />
                    </div>
                  </li>
                ) : null}

                {visibleRows.map((row) => {
                  const owner = activities.find((item) => item.id === row.activityId);
                  const color = typeColor(owner?.type ?? 'other');
                  const parts = intervalParts(row);
                  const displayName = presentNameByRaw(row.name, owner?.catalogKey);
                  const showNowBefore =
                    prepared &&
                    (!canCollapseEarlier || showEarlier) &&
                    !nowInserted &&
                    nowMinutes < row.order &&
                    row.order > 0;
                  if (showNowBefore) nowInserted = true;

                  return (
                    <li key={row.key} data-activity={row.name} style={{ display: 'grid', gap: '9px' }}>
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
                          aria-label={`${displayName}, ${parts.rangeText}, ${parts.detail}`}
                        >
                          <i className={styles.rail} style={{ background: color }} />
                          <span
                            className={`${styles.iconBox} ${styles.iconBoxSm}`}
                            style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                          >
                            <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={15} />
                          </span>
                          <span className={styles.cardCopy}>
                            <strong>{displayName}</strong>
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
              <div className={styles.emptyDayCard}>
                <strong>Hoy no tienes bloques con horario fijo</strong>
                <p>
                  No hace falta llenar el reloj. Consulta tus actividades flexibles o abre Semana si quieres ubicar una sesión.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Question 2 (Week scope) & Question 3 (Construye con propósito) */}
        <div className={styles.sideCol}>
          <section className={styles.widgetCard} aria-label="Esta semana">
            <div className={styles.widgetHead}>
              <h2>Esta semana</h2>
              <button type="button" className={styles.widgetHeadBtn} aria-label="Ver agenda semanal" onClick={onAgenda}>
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
              {formatMinutes(projection.undescribedMinutes)} todavía sin describir. No equivale necesariamente a tiempo libre.
            </p>

            {/* Weekly pending frequency sessions & weekly flexible durations — Shown ONCE here */}
            {projection.pendingCounts.length > 0 || projection.weeklyHours.length > 0 ? (
              <>
                <div className={styles.weekSubDivider} />
                <ul className={styles.orgList}>
                  {projection.pendingCounts.map((row) => {
                    const owner = activities.find((item) => item.id === row.activityId);
                    const color = typeColor(owner?.type ?? 'other');
                    const count = row.sessionCount ?? 0;
                    const displayName = presentNameByRaw(row.name, owner?.catalogKey);
                    const noun =
                      owner?.catalogKey === 'gym' || owner?.catalogKey === 'train'
                        ? count === 1
                          ? '1 entrenamiento por distribuir'
                          : `${count} entrenamientos por distribuir`
                        : count === 1
                          ? '1 sesión por distribuir'
                          : `${count} sesiones por distribuir`;
                    return (
                      <li key={row.key} className={styles.orgRow} data-activity={row.name}>
                        <span style={{ color, display: 'inline-flex' }}>
                          <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={17} />
                        </span>
                        <span className={styles.orgCopy}>
                          <strong>{noun}</strong>
                          <small>{displayName}, esta semana</small>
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

                  {projection.weeklyHours.length > 0 ? (
                    <li
                      className={styles.orgRow}
                      data-activity={projection.weeklyHours[0]?.name}
                    >
                      <span style={{ color: 'var(--mk-gold)', display: 'inline-flex' }}>
                        <Clock size={17} aria-hidden="true" />
                      </span>
                      <span className={styles.orgCopy}>
                        <strong>{formatMinutes(totalWeeklyHoursMinutes)} de duración semanal flexible</strong>
                        <small>
                          {projection.weeklyHours
                            .map((r) => {
                              const owner = activities.find((item) => item.id === r.activityId);
                              return presentNameByRaw(r.name, owner?.catalogKey);
                            })
                            .join(' y ')}
                        </small>
                      </span>
                      <button type="button" className={styles.widgetHeadBtn} aria-label="Consultar en Semana" onClick={onAgenda}>
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ) : null}
                </ul>
              </>
            ) : null}
          </section>

          {/* Question 3: ¿Qué quiero seguir construyendo? */}
          <section style={{ display: 'grid', gap: '10px' }} aria-label="Construye con propósito">
            <h2 style={{ margin: 0, fontSize: '16.5px', fontWeight: 620, color: 'var(--color-text)' }}>
              Construye con propósito
            </h2>
            <div className={styles.purposeCard}>
              <Link href="/perfil" className={styles.purposeRow}>
                <span className={styles.toolLeft}>
                  <Eye size={18} aria-hidden="true" />
                  <span>
                    <strong>Conocerme mejor</strong>
                    <span>Comprende las dimensiones de tu vida. {EXTERNAL_NOTE}</span>
                  </span>
                </span>
                <ChevronRight size={16} className={styles.chev} aria-hidden="true" />
              </Link>
              <Link href="/proposito" className={styles.purposeRow}>
                <span className={styles.toolLeft}>
                  <Compass size={18} aria-hidden="true" />
                  <span>
                    <strong>Mi dirección</strong>
                    <span>Explora lo que realmente importa. {EXTERNAL_NOTE}</span>
                  </span>
                </span>
                <ChevronRight size={16} className={styles.chev} aria-hidden="true" />
              </Link>
              <Link href="/planes" className={styles.purposeRow}>
                <span className={styles.toolLeft}>
                  <Target size={18} aria-hidden="true" />
                  <span>
                    <strong>Mis planes</strong>
                    <span>Convierte tus decisiones en cambios. {EXTERNAL_NOTE}</span>
                  </span>
                </span>
                <ChevronRight size={16} className={styles.chev} aria-hidden="true" />
              </Link>
              <button type="button" className={styles.purposeRow} onClick={onAdd}>
                <span className={styles.toolLeft}>
                  <Plus size={18} aria-hidden="true" />
                  <span>
                    <strong>Añadir actividad</strong>
                    <span>Completa o ajusta tu rutina habitual.</span>
                  </span>
                </span>
                <ChevronRight size={16} className={styles.chev} aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
