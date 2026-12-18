'use client';

import { useEffect, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Calendar, Plus } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { formatWeekRange } from '@/lib/week-screen';
import styles from './WeekScreenShell.module.css';

type Props = {
  view: 'actions' | 'review';
  viewedWeek: string;
  weekEnd: string;
  query: string;
  offset: number;
  showOrganizeLink: boolean;
  onAdd?: () => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
  children: React.ReactNode;
};

export function WeekScreenShell({
  view,
  viewedWeek,
  weekEnd,
  query,
  offset,
  showOrganizeLink,
  onAdd,
  onPrevWeek,
  onNextWeek,
  onToday,
  children,
}: Props) {
  if (view === 'review') {
    return (
      <div className={styles.wrap}>
        {viewedWeek && weekEnd ? (
          <header className={styles.head} style={{ maxWidth: 780, width: '100%', marginInline: 'auto' }}>
            <MotionBar
              viewedWeek={viewedWeek}
              weekEnd={weekEnd}
              offset={offset}
              onPrevWeek={onPrevWeek}
              onNextWeek={onNextWeek}
              onToday={onToday}
            />
          </header>
        ) : null}
        {children}
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        <div className={styles.top}>
          <h1 className={styles.name}>Tu semana</h1>
          <div className={styles.controls}>
            {showOrganizeLink ? (
              <ButtonLink variant="ghost" href="/semana/organizar">
                <Calendar size={16} aria-hidden />
                Organizar
              </ButtonLink>
            ) : null}
            {onAdd ? (
              <Button variant="secondary" onClick={onAdd} aria-label="Añadir a mi semana">
                <Plus size={16} aria-hidden />
                Añadir
              </Button>
            ) : null}
          </div>
        </div>
        <MotionBar viewedWeek={viewedWeek} weekEnd={weekEnd} offset={offset} onPrevWeek={onPrevWeek} onNextWeek={onNextWeek} onToday={onToday} />
      </header>
      {children}
    </div>
  );
}

function MotionBar({
  viewedWeek,
  weekEnd,
  offset,
  onPrevWeek,
  onNextWeek,
  onToday,
}: {
  viewedWeek: string;
  weekEnd: string;
  offset: number;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
}) {
  const here = offset === 0;
  const [motion, setMotion] = useState({ week: viewedWeek, dir: 0 as 0 | 1 | -1 });
  const [announcement, setAnnouncement] = useState('');

  if (viewedWeek !== motion.week) {
    setMotion({
      week: viewedWeek,
      dir: viewedWeek > motion.week ? 1 : -1,
    });
  }

  useEffect(() => {
    if (motion.dir === 0) return;
    setAnnouncement(`Semana del ${formatWeekRange(viewedWeek, weekEnd)}`);
  }, [motion, viewedWeek, weekEnd]);

  function onPeriodKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onPrevWeek();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onNextWeek();
    } else if (event.key === 'Home' && !here) {
      event.preventDefault();
      onToday();
    }
  }

  const range = formatWeekRange(viewedWeek, weekEnd);

  return (
    <div className={styles.period} role="group" aria-label="Navegación de la semana" onKeyDown={onPeriodKey}>
      <p className={here ? `${styles.range} ${styles.rangeHere}` : styles.range}>
        <time
          key={viewedWeek}
          dateTime={viewedWeek}
          className={styles.rangeValue}
          data-dir={motion.dir === 1 ? 'next' : motion.dir === -1 ? 'prev' : undefined}
        >
          {range}
        </time>
      </p>
      <div className={styles.controls}>
        <Button
          variant="ghost"
          className={here ? styles.today : `${styles.today} ${styles.todayAway}`}
          onClick={onToday}
          disabled={here}
          aria-label={here ? 'Hoy. Ya estás en esta semana.' : 'Hoy. Vuelve a la semana actual.'}
        >
          Hoy
        </Button>
        <div className={styles.stepper}>
          <Button variant="icon" className={`${styles.step} ${styles.stepPrev}`} aria-label="Semana anterior" onClick={onPrevWeek}>
            <ChevronLeft size={20} strokeWidth={2} aria-hidden />
          </Button>
          <Button variant="icon" className={`${styles.step} ${styles.stepNext}`} aria-label="Semana siguiente" onClick={onNextWeek}>
            <ChevronRight size={20} strokeWidth={2} aria-hidden />
          </Button>
        </div>
      </div>
      <p className={styles.live} role="status">{announcement}</p>
    </div>
  );
}
