'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Brain,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  LayoutGrid,
  Target,
} from 'lucide-react';
import { getAccessToken } from '@/lib/auth-storage';
import { fetchPlansList } from '@/lib/plans-cache';
import type { PlanRow } from '@/lib/journey-api';
import { planStageLabel } from '@/lib/territory-ui-copy';
import { Button } from '@/components/ui/Button';
import type { AgendaProjection, AgendaRow } from '@/app/prototipos/vida/v4/agenda';
import { formatMinutes, WEEK_MINUTES } from '@/app/prototipos/vida/v4/time';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import type { ActivityType } from '@/app/prototipos/vida/v4/model';
import { longCivilDay, shortWeekRange } from '@/lib/life-week';
import { AnimatedMinutes, CollapseMotion, MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import styles from './LifeHomeV4.module.css';

const LABEL_MAP: Record<string, string> = {
  Dormir: 'Descanso',
  Trabajar: 'Trabajo',
  Estudiar: 'Estudios',
  Alimentarme: 'Comidas',
  Trasladarme: 'Traslados',
  'Mantener mi hogar': 'Hogar',
  'Tiempo en familia': 'Familia',
  Ocio: 'Tiempo personal',
};

function cleanName(name: string): string {
  if (LABEL_MAP[name]) return LABEL_MAP[name];
  let out = name;
  for (const [raw, pretty] of Object.entries(LABEL_MAP)) {
    if (out.startsWith(`${raw} `) || out.startsWith(`${raw}·`)) {
      out = `${pretty}${out.slice(raw.length)}`;
    }
  }
  return out;
}

function weekday(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return value === 0 ? 7 : value;
}

function currentMinutesLocal(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function guessTypeFromName(name: string): ActivityType {
  const lower = name.toLowerCase();
  if (/dormir|descanso/.test(lower)) return 'sleep';
  if (/trabaj/.test(lower)) return 'work';
  if (/gimnasio|fútbol|correr|entren|deport/.test(lower)) return 'sport';
  if (/comida|aliment|cocin/.test(lower)) return 'food';
  if (/traslad|viaj/.test(lower)) return 'transit';
  if (/estudi|leer|curso|piano/.test(lower)) return 'learning';
  if (/familia|amig|social/.test(lower)) return 'social';
  if (/hogar|casa/.test(lower)) return 'home';
  return 'other';
}

export function LifeHome({
  today,
  weekStart,
  absent,
  projection,
  next,
  agenda,
  pending,
  directionStatement,
  preparing,
  weekError,
  onPrepare,
}: {
  today: string;
  weekStart: string;
  absent: boolean;
  projection: AgendaProjection;
  next: { href: string; title: string; detail: string } | null;
  agenda: AgendaRow[];
  pending: { id: string; name: string; minutes: number; type: ActivityType; href: string }[];
  directionStatement?: string | null;
  preparing: boolean;
  weekError: boolean;
  onPrepare?: () => void;
}) {
  const [showEarlier, setShowEarlier] = useState(false);
  const [activePlans, setActivePlans] = useState<PlanRow[]>([]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let mounted = true;
    fetchPlansList(token)
      .then((rows) => {
        if (!mounted) return;
        setActivePlans(
          rows.filter((p) => {
            const s = p.stage ?? p.status;
            return s === 'ACTIVE' || s === 'MAINTENANCE' || s === 'PREPARING';
          }),
        );
      })
      .catch(() => {
        if (mounted) setActivePlans([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const todayNum = weekday(today);
  const day = projection.days.find((row) => row.day === todayNum);
  const clockedToday = day?.clockedMinutes ?? 0;
  const openTodayMinutes = day?.openMinutes ?? 0;
  const openTodayRows = !absent && day ? day.open : [];

  const nowMin = currentMinutesLocal();
  const earlierRows = agenda.filter((row) => row.order + row.minutes <= nowMin);
  const upcomingRows = agenda.filter((row) => row.order + row.minutes > nowMin);
  const earlierMinutes = earlierRows.reduce((sum, row) => sum + row.minutes, 0);

  // Strict temporal hero: only clocked agenda items can appear as "Próxima actividad"
  const nextClockedRow = upcomingRows[0] ?? null;
  const temporalHero = nextClockedRow
    ? {
        href: `/semana?vista=reloj&lifeDia=${nextClockedRow.day ?? todayNum}&sesion=${nextClockedRow.sourceId}`,
        title: cleanName(nextClockedRow.name),
        detail: `${
          nextClockedRow.piece === 'until'
            ? `00:00–${nextClockedRow.label.replace(/^Hasta las\s+/i, '')}`
            : nextClockedRow.piece === 'from'
              ? `${nextClockedRow.label.replace(/^Desde las\s+/i, '')}–24:00`
              : nextClockedRow.label.replace(' a ', '–')
        } · ${formatMinutes(nextClockedRow.minutes)}`,
        type: guessTypeFromName(nextClockedRow.name),
      }
    : next && !/poner hora|sin hora/i.test(next.detail)
      ? {
          href: next.href,
          title: cleanName(next.title),
          detail: next.detail,
          type: guessTypeFromName(next.title),
        }
      : null;

  // Group pending sessions by activity name so counters never mix sessions and activities
  const pendingGrouped = Array.from(
    pending.reduce((map, row) => {
      const key = `${row.name}|${row.minutes}`;
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { ...row, count: 1 });
      }
      return map;
    }, new Map<string, { id: string; name: string; minutes: number; type: ActivityType; href: string; count: number }>())
      .values(),
  );

  const weeklyFlexTotal = projection.weeklyHours.reduce((sum, row) => sum + row.minutes, 0);
  const weeklyFlexNames = projection.weeklyHours.map((row) => cleanName(row.name)).join(' y ');
  const denom = Math.max(WEEK_MINUTES, projection.describedMinutes, 1);
  const clockPct = Math.min(100, (projection.clockedMinutes / denom) * 100);
  const flexPct = Math.min(100 - clockPct, (projection.unscheduledMinutes / denom) * 100);

  const renderTimelineRow = (row: AgendaRow) => {
    const rowType = guessTypeFromName(row.name);
    const color = typeColor(rowType);
    let startTime = '';
    let endTime = '';
    if (row.piece === 'until') {
      startTime = '00:00';
      endTime = row.label.replace(/^Hasta las\s+/i, '').trim();
    } else if (row.piece === 'from') {
      startTime = row.label.replace(/^Desde las\s+/i, '').trim();
      endTime = '24:00';
    } else {
      const parts = row.label.split(' a ');
      startTime = parts[0] ?? row.label;
      endTime = parts[1] ?? '';
    }
    return (
      <li key={row.key}>
        <Link href={`/semana?vista=reloj&lifeDia=${row.day ?? todayNum}&sesion=${row.sourceId}`} className={styles.timeRow}>
          <span className={styles.timeCol}>
            <strong>{startTime}</strong>
            <span>{endTime}</span>
          </span>
          <span className={styles.timeCard}>
            <span className={styles.rail} style={{ background: color }} aria-hidden="true" />
            <span
              className={styles.iconPill}
              style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color, width: 32, height: 32 }}
            >
              <TypeMark type={rowType} size={15} />
            </span>
            <span style={{ minWidth: 0 }}>
              <span className={styles.rowTitle}>{cleanName(row.name)}</span>
              <span className={styles.rowMeta}>
                {row.piece === 'from' ? 'Continúa mañana' : row.piece === 'until' ? 'Desde anoche' : formatMinutes(row.minutes)}
              </span>
            </span>
            <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
          </span>
        </Link>
      </li>
    );
  };

  return (
    <MkMotionProvider>
      <section className={styles.wrap} aria-label="Tu día">
        <RevealBlock delay={0}>
          <header className={styles.header}>
            <p className={styles.kicker}>{longCivilDay(today)}</p>
            <h2 className={styles.title}>Tu día en perspectiva.</h2>
          </header>
        </RevealBlock>

        {weekError ? (
          <p className={styles.errorNote} role="alert">
            No pudimos leer esta semana. Tu rutina habitual sigue intacta.
          </p>
        ) : null}

        {/* 1. Hero Contextual Card */}
        <RevealBlock delay={0.05}>
          {absent && onPrepare ? (
            <div className={`${styles.heroCard} ${styles.heroCardWarm}`}>
              <div className={styles.heroTop}>
                <span className={`${styles.heroEyebrow} ${styles.heroEyebrowWarm}`}>Tu rutina está lista</span>
                <span className={styles.sectionCount}>Semana del {shortWeekRange(weekStart)}</span>
              </div>
              <p className={styles.sub}>
                Prepara esta semana concreta desde tu rutina habitual para organizar horas y sesiones sin modificar tu plantilla.
              </p>
              <Button variant="primary" size="lg" block loading={preparing} onClick={onPrepare}>
                {`Usar mi rutina del ${shortWeekRange(weekStart)}`}
              </Button>
            </div>
          ) : temporalHero ? (
            <Link href={temporalHero.href} className={styles.heroCard}>
              <div className={styles.heroTop}>
                <span className={styles.heroEyebrow}>Próxima actividad planificada</span>
                <span className={styles.heroLink}>
                  Ver actividad
                  <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </div>
              <div className={styles.heroBody}>
                <span
                  className={styles.heroBadge}
                  style={{
                    background: `color-mix(in srgb, ${typeColor(temporalHero.type)} 18%, transparent)`,
                    color: typeColor(temporalHero.type),
                  }}
                >
                  <TypeMark type={temporalHero.type} size={20} />
                </span>
                <div>
                  <h3 className={styles.heroTitle}>{temporalHero.title}</h3>
                  <p className={styles.heroDetail}>{temporalHero.detail}</p>
                </div>
              </div>
            </Link>
          ) : (
            <Link href="/semana?vista=reloj" className={`${styles.heroCard} ${styles.heroCardWarm}`}>
              <div className={styles.heroTop}>
                <span className={`${styles.heroEyebrow} ${styles.heroEyebrowWarm}`}>Hoy</span>
                <span className={styles.goldLink} style={{ minHeight: 'auto' }}>
                  Ver agenda
                  <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </div>
              <div className={styles.heroBody}>
                <div>
                  <h3 className={styles.heroTitle}>Tu día está en orden</h3>
                  <p className={styles.heroDetail}>
                    {openTodayRows.length > 0
                      ? `Tienes ${openTodayRows.length === 1 ? '1 actividad flexible' : `${openTodayRows.length} actividades flexibles`} por organizar.`
                      : `Semana del ${shortWeekRange(weekStart)}.`}
                  </p>
                </div>
              </div>
            </Link>
          )}
        </RevealBlock>

        {/* 2. Today Metrics with Micro-Bars (zero duplication with Esta semana) */}
        <RevealBlock delay={0.1} className={styles.statGrid}>
          <div className={styles.statCard}>
            <strong className={styles.statVal}>{formatMinutes(clockedToday)}</strong>
            <span className={styles.statLabel}>Con horario hoy</span>
            <div className={styles.microTrack} aria-hidden="true">
              <i
                className={styles.microFill}
                style={{ width: `${Math.min(100, (clockedToday / 1440) * 100)}%`, background: 'var(--mk-gold, #d7b26d)' }}
              />
            </div>
          </div>
          <div className={styles.statCard}>
            <strong className={styles.statVal}>{formatMinutes(openTodayMinutes)}</strong>
            <span className={styles.statLabel}>Sin hora fija hoy</span>
            <div className={styles.microTrack} aria-hidden="true">
              <i
                className={styles.microFill}
                style={{ width: `${Math.min(100, (openTodayMinutes / 1440) * 100)}%`, background: '#9c9ee6' }}
              />
            </div>
          </div>
        </RevealBlock>

        {activePlans.length > 0 ? (
          <RevealBlock delay={0.12} className={styles.card}>
            <div className={styles.sectionHead}>
              <h3 className={styles.sectionTitle}>Tus cambios</h3>
              <Link href="/planes" className={styles.goldLink}>
                Ver planes
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <ul className={styles.actionList}>
              {activePlans.slice(0, 3).map((plan) => {
                const st = plan.stage ?? plan.status ?? 'ACTIVE';
                const href = st === 'PREPARING' ? `/disenar/${plan.id}` : `/planes/${plan.id}`;
                return (
                  <li key={plan.id}>
                    <div className={styles.actionRow}>
                      <div className={styles.actionLeft}>
                        <span
                          className={styles.iconPill}
                          style={{ background: 'rgba(122, 201, 156, 0.16)', color: '#7ac99c' }}
                        >
                          <Target size={16} aria-hidden="true" />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <span className={styles.rowTitle}>{plan.title}</span>
                          <span className={styles.rowMeta}>{planStageLabel(st)}</span>
                        </div>
                      </div>
                      <Link href={href} className={styles.pillAction}>
                        {st === 'PREPARING' ? 'Continuar' : 'Ver'}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </RevealBlock>
        ) : null}

        <div className={styles.desktopCols}>
          <div style={{ display: 'grid', gap: '16px' }}>
            {/* 3. Por organizar hoy (zero duplication with weekly pending) */}
            {openTodayRows.length > 0 ? (
              <RevealBlock delay={0.14} className={styles.card}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Por organizar hoy</h3>
                  <span className={styles.sectionCount}>
                    {openTodayRows.length === 1 ? '1 actividad' : `${openTodayRows.length} actividades`}
                  </span>
                </div>
                <ul className={styles.actionList}>
                  {openTodayRows.map((row) => {
                    const rowType = guessTypeFromName(row.name);
                    const color = typeColor(rowType);
                    return (
                      <li key={row.key}>
                        <div className={styles.actionRow}>
                          <div className={styles.actionLeft}>
                            <span
                              className={styles.iconPill}
                              style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
                            >
                              <TypeMark type={rowType} size={16} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <span className={styles.rowTitle}>{cleanName(row.name)}</span>
                              <span className={styles.rowMeta}>{formatMinutes(row.minutes)} sin horario fijo</span>
                            </div>
                          </div>
                          <Link
                            href={`/semana?vista=reloj&lifeDia=${todayNum}&sesion=${row.sourceId}`}
                            className={styles.pillAction}
                          >
                            Poner hora
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </RevealBlock>
            ) : null}

            {/* 4. Mi día (with collapsible neutral earlier blocks) */}
            {agenda.length > 0 ? (
              <RevealBlock delay={0.18} className={styles.card}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Mi día</h3>
                  <Link href="/semana?vista=reloj" className={styles.goldLink}>
                    Ver agenda
                  </Link>
                </div>

                {earlierRows.length > 0 ? (
                  <div>
                    <button
                      type="button"
                      className={styles.earlierToggle}
                      aria-expanded={showEarlier}
                      onClick={() => setShowEarlier((open) => !open)}
                    >
                      <span>
                        {earlierRows.length === 1
                          ? `1 actividad anterior · ${formatMinutes(earlierMinutes)} planificadas`
                          : `${earlierRows.length} actividades anteriores · ${formatMinutes(earlierMinutes)} planificadas`}
                      </span>
                      {showEarlier ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
                    </button>
                    <CollapseMotion open={showEarlier}>
                      <ul className={styles.timeline} style={{ paddingTop: '8px', paddingBottom: '8px', opacity: 0.82 }}>
                        {earlierRows.map(renderTimelineRow)}
                      </ul>
                    </CollapseMotion>
                  </div>
                ) : null}

                {upcomingRows.length > 0 ? (
                  <>
                    <div className={styles.nowDivider} aria-hidden="true">
                      AHORA
                    </div>
                    <ul className={styles.timeline}>{upcomingRows.map(renderTimelineRow)}</ul>
                  </>
                ) : earlierRows.length > 0 && !showEarlier ? (
                  <p className={styles.sub}>
                    Las actividades planificadas de hoy corresponden a franjas anteriores. Despliégalas arriba si quieres revisarlas.
                  </p>
                ) : null}
              </RevealBlock>
            ) : null}
          </div>

          <div style={{ display: 'grid', gap: '16px' }}>
            {/* 5. Esta semana */}
            <RevealBlock delay={0.22} className={styles.card}>
              <div className={styles.sectionHead}>
                <h3 className={styles.sectionTitle}>Esta semana</h3>
                <Link href="/semana?vista=reloj" className={styles.goldLink}>
                  Ver semana
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
              <div className={styles.weekHeadline}>
                <strong className={styles.weekBig}>
                  <AnimatedMinutes minutes={projection.describedMinutes} durationMs={460} />
                </strong>
                <span className={styles.sub}>de 168 h descritas</span>
              </div>
              <div className={styles.stackBar} role="img" aria-label={`Con horario ${formatMinutes(projection.clockedMinutes)}, flexible ${formatMinutes(projection.unscheduledMinutes)}`}>
                {clockPct > 0 ? <i className={styles.stackClock} style={{ width: `${clockPct}%` }} /> : null}
                {flexPct > 0 ? <i className={styles.stackFlex} style={{ width: `${flexPct}%` }} /> : null}
              </div>
              <p className={styles.weekMetaLine}>
                {formatMinutes(projection.clockedMinutes)} con horario · {formatMinutes(projection.unscheduledMinutes)} flexibles · {formatMinutes(projection.undescribedMinutes)} sin describir
              </p>

              {(pendingGrouped.length > 0 || weeklyFlexTotal > 0) ? (
                <ul className={styles.actionList}>
                  {pendingGrouped.map((group) => {
                    const color = typeColor(group.type);
                    return (
                      <li key={group.id}>
                        <div className={styles.actionRow}>
                          <div className={styles.actionLeft}>
                            <span
                              className={styles.iconPill}
                              style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
                            >
                              <TypeMark type={group.type} size={16} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <span className={styles.rowTitle}>
                                {group.count === 1 ? '1 sesión por distribuir' : `${group.count} sesiones por distribuir`}
                              </span>
                              <span className={styles.rowMeta}>
                                {cleanName(group.name)} · {formatMinutes(group.minutes)}
                              </span>
                            </div>
                          </div>
                          <Link href={group.href} className={styles.pillAction}>
                            Organizar
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                  {weeklyFlexTotal > 0 ? (
                    <li>
                      <Link href="/semana" className={styles.actionRow}>
                        <div className={styles.actionLeft}>
                          <span
                            className={styles.iconPill}
                            style={{ background: 'rgba(215, 178, 109, 0.14)', color: 'var(--mk-gold, #d7b26d)' }}
                          >
                            <Clock size={16} aria-hidden="true" />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <span className={styles.rowTitle}>
                              {formatMinutes(weeklyFlexTotal)} semanales flexibles
                            </span>
                            <span className={styles.rowMeta}>{weeklyFlexNames}</span>
                          </div>
                        </div>
                        <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
                      </Link>
                    </li>
                  ) : null}
                </ul>
              ) : null}
            </RevealBlock>

            {directionStatement ? (
              <RevealBlock delay={0.25} className={styles.card}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Tu dirección</h3>
                  <Link href="/proposito" className={styles.goldLink}>
                    Revisar
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '15px',
                    lineHeight: 1.5,
                    color: 'var(--color-text, #f3f1ed)',
                    fontFamily: 'var(--font-editorial, Georgia, serif)',
                  }}
                >
                  {directionStatement}
                </p>
              </RevealBlock>
            ) : null}
          </div>
        </div>

        {/* 6. Construye con propósito (real routes across MK) */}
        <RevealBlock delay={0.26} className={styles.purposeSection}>
          <h3 className={styles.sectionTitle}>Construye con propósito</h3>
          <nav className={styles.purposeGrid} aria-label="Construye con propósito">
            <Link href="/perfil" className={styles.purposeTile}>
              <span className={styles.iconPill} style={{ background: 'rgba(156, 158, 230, 0.16)', color: '#9c9ee6' }}>
                <Brain size={17} aria-hidden="true" />
              </span>
              <span>Conocerme</span>
            </Link>
            <Link href="/proposito" className={styles.purposeTile}>
              <span className={styles.iconPill} style={{ background: 'rgba(215, 178, 109, 0.16)', color: '#d7b26d' }}>
                <Compass size={17} aria-hidden="true" />
              </span>
              <span>Mi dirección</span>
            </Link>
            <Link href="/planes" className={styles.purposeTile}>
              <span className={styles.iconPill} style={{ background: 'rgba(122, 201, 156, 0.16)', color: '#7ac99c' }}>
                <Target size={17} aria-hidden="true" />
              </span>
              <span>Mis planes</span>
            </Link>
            <Link href="/explorar" className={styles.purposeTile}>
              <span className={styles.iconPill} style={{ background: 'rgba(214, 134, 168, 0.16)', color: '#d686a8' }}>
                <LayoutGrid size={17} aria-hidden="true" />
              </span>
              <span>Mi vida</span>
            </Link>
          </nav>
        </RevealBlock>
      </section>
    </MkMotionProvider>
  );
}
