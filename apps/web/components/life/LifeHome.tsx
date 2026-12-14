'use client';

import Link from 'next/link';
import { Button, ButtonLink } from '@/components/ui/Button';
import type { AgendaProjection, AgendaRow } from '@/app/prototipos/vida/v4/agenda';
import { formatMinutes } from '@/app/prototipos/vida/v4/time';
import { TypeMark } from '@/app/prototipos/vida/v4/TypeMark';
import type { ActivityType } from '@/app/prototipos/vida/v4/model';
import { longCivilDay, shortWeekRange } from '@/lib/life-week';
import { WeekFigures } from './WeekSurface';
import styles from './WeekLive.module.css';

export function LifeHome({
  today,
  weekStart,
  absent,
  projection,
  next,
  agenda,
  pending,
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
  preparing: boolean;
  weekError: boolean;
  onPrepare?: () => void;
}) {
  const day = projection.days.find((row) => row.day === weekday(today));
  return (
    <section className={styles.home} aria-label="Tu día">
      <header>
        <p className={styles.kicker}>{longCivilDay(today)}</p>
        <h2>{next?.title ?? (absent ? 'Tu rutina está lista' : 'Tu día está en orden')}</h2>
        <p className={styles.sub}>{next?.detail ?? `Semana del ${shortWeekRange(weekStart)}.`}</p>
      </header>
      {weekError ? <p role="alert">No pudimos leer esta semana. La rutina sigue aquí.</p> : null}
      {absent && onPrepare ? (
        <Button variant="primary" loading={preparing} onClick={onPrepare}>
          {`Usar mi rutina del ${shortWeekRange(weekStart)}`}
        </Button>
      ) : next ? (
        <ButtonLink variant="primary" href={next.href}>
          {next.detail}
        </ButtonLink>
      ) : (
        <ButtonLink variant="primary" href="/semana?vista=reloj">
          Ver mi día
        </ButtonLink>
      )}
      {agenda.length > 0 ? (
        <ul className={styles.list}>
          {agenda.slice(0, 4).map((row) => (
            <li key={row.key}>
              <Link href={`/semana?vista=reloj&lifeDia=${row.day ?? 1}&sesion=${row.sourceId}`} className={styles.row}>
                <span className={styles.when}>{row.label.split(' a ')[0]}</span>
                <span className={styles.name}>{row.name}</span>
                <span className={styles.meta}>{formatMinutes(row.minutes)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {!absent && day && day.open.length > 0 ? (
        <p className={styles.sub}>
          Sin hora hoy: {day.open.map((row) => `${row.name} · ${formatMinutes(row.minutes)}`).join(', ')}
        </p>
      ) : null}
      <WeekFigures projection={projection} />
      {pending.length > 0 ? (
        <div>
          <div className={styles.sectionLabel}>
            <h2>{pending.length === 1 ? '1 sesión sin día' : `${pending.length} sesiones sin día`}</h2>
          </div>
          <ul className={styles.pending}>
            {pending.map((row) => (
              <li key={row.id}>
                <Link href={row.href} className={styles.row}>
                  <TypeMark type={row.type} size={16} />
                  <span className={styles.name}>{row.name}</span>
                  <span className={styles.meta}>{formatMinutes(row.minutes)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <nav className={styles.links} aria-label="Descubrir MK">
        <Link href="/semana?vista=reloj">Añadir una actividad</Link>
        <Link href="/disenar">Crear un plan</Link>
        <Link href="/explorar">Conocerme mejor</Link>
        <Link href="/proposito">Definir mi dirección</Link>
      </nav>
    </section>
  );
}

function weekday(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return value === 0 ? 7 : value;
}
