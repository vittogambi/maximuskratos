'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { assignLanes } from '@/lib/life/lanes';
import styles from '@/components/time/Fundacion.module.css';
import { DAY_LABEL, DAY_SHORT } from '@/lib/life/model';
import { typeColor, TypeMark } from '@/components/time/TypeMark';
import { formatMinutes } from '@/lib/life/time';
import type { TemplateActivity, TemplateResponse } from '@/lib/life/life-types';
import { habitualClockBlocks, lineHeadline, programmingKind } from '@/lib/life/present';

const WEEK_HOURS = [0, 6, 12, 18, 24];

export function HabitualWeek({
  template,
  onEdit,
}: {
  template: TemplateResponse;
  onEdit: (id: string) => void;
}) {
  const [view, setView] = useState<'day' | 'week'>('day');
  const [focusDay, setFocusDay] = useState(1);
  const live = template.activities.filter((row) => !row.archivedAt);
  const incorporated = live.filter((row) => row.policy?.incorporation === 'INCORPORATED');
  const wishes = live.filter((row) => row.policy?.incorporation === 'ASPIRATIONAL');
  const blocks = habitualClockBlocks(incorporated);
  const dayBlocks = blocks.filter((block) => block.day === focusDay);
  const lanes = assignLanes(dayBlocks.map((block) => ({ start: block.start, end: block.end })));
  const figures = template.figures;

  return (
    <section>
      <p className={styles.kicker}>Rutina habitual</p>
      <h1 className={styles.titleCompact}>{view === 'day' ? DAY_LABEL[focusDay] : 'Plantilla de 168 horas'}</h1>
      <p className={styles.muted}>Cifras de la programación persistida, no de una semana civil fechada.</p>
      <dl className={styles.dayStats} data-testid="template-figures">
        <div>
          <b data-testid="reserved" data-minutes={figures.reservedMinutes}>
            {formatMinutes(figures.reservedMinutes)}
          </b>
          <span>Con horario</span>
        </div>
        <div>
          <b data-testid="estimated" data-minutes={figures.estimatedMinutes}>
            {formatMinutes(figures.estimatedMinutes)}
          </b>
          <span>Flexibles</span>
        </div>
        <div>
          <b data-testid="total" data-minutes={figures.totalMinutes}>
            {formatMinutes(figures.totalMinutes)}
          </b>
          <span>Total estimado</span>
        </div>
        <div>
          <b data-testid="unblocked" data-minutes={figures.unblockedMinutes ?? 0}>
            {formatMinutes(figures.unblockedMinutes ?? 0)}
          </b>
          <span>Sin horario definido</span>
        </div>
        <div>
          <b data-testid="remainder" data-minutes={figures.remainderMinutes ?? 0}>
            {formatMinutes(figures.remainderMinutes ?? 0)}
          </b>
          <span>Resto aritmético</span>
        </div>
      </dl>
      <p data-testid="counts" data-incorporated={template.incorporatedCount} data-wishes={template.wishCount} className={styles.muted}>
        {template.incorporatedCount} incorporadas, {template.wishCount === 1 ? '1 deseo' : `${template.wishCount} deseos`}.
      </p>
      <div className={`${styles.segment} ${styles.views}`} role="tablist" aria-label="Forma de ver la semana">
        <button type="button" className={view === 'day' ? styles.segOn : styles.seg} onClick={() => setView('day')}>
          Día
        </button>
        <button type="button" className={view === 'week' ? styles.segOn : styles.seg} onClick={() => setView('week')}>
          Semana
        </button>
      </div>
      <div className={styles.weekdays} role="tablist" aria-label="Día de la plantilla">
        {[1, 2, 3, 4, 5, 6, 7].map((day) => (
          <button
            key={day}
            type="button"
            className={day === focusDay ? styles.dayOn : styles.day}
            onClick={() => {
              setFocusDay(day);
              setView('day');
            }}
          >
            {DAY_SHORT[day]}
          </button>
        ))}
      </div>
      {view === 'week' ? (
        <WeekStrip blocks={blocks} focusDay={focusDay} onFocus={setFocusDay} />
      ) : (
        <div className={styles.agenda}>
          {dayBlocks.map((block, index) => {
            const lane = lanes[index];
            return (
              <button
                key={`${block.activityId}-${block.lineKey}-${block.start}`}
                type="button"
                className={styles.agendaItem}
                data-type={block.type}
                data-testid={`habitual-clock-${block.day}-${clockLabel(block.start)}`}
                style={{
                  marginLeft: lane ? `${(lane.lane / lane.lanes) * 12}%` : undefined,
                }}
                onClick={() => onEdit(block.activityId)}
              >
                <span className={styles.when}>
                  <b>{clockLabel(block.start)}</b>
                  <span>{block.end === 1440 ? '24:00' : clockLabel(block.end)}</span>
                </span>
                <span className={styles.agendaBody}>
                  <span className={styles.agendaName}>
                    <TypeMark type={block.type} size={16} />
                    {block.name}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <FlexList activities={incorporated} onEdit={onEdit} />
      {wishes.length > 0 ? (
        <div className={styles.panel}>
          <h2 className={styles.sectionTitle}>Deseos</h2>
          {wishes.map((row) => (
            <button key={row.id} type="button" className={styles.activityCard} onClick={() => onEdit(row.id)}>
              <span className={styles.activityName}>
                <TypeMark type={(row.policy?.typeKey ?? 'other') as Parameters<typeof TypeMark>[0]['type']} />
                {row.policy?.title}
              </span>
              <p className={styles.activityMeta}>No ocupa la plantilla.</p>
            </button>
          ))}
        </div>
      ) : null}
      <div className={styles.panel}>
        {incorporated.map((row) => (
          <button key={row.id} type="button" className={styles.activityCard} data-kind={programmingKind(row)} onClick={() => onEdit(row.id)}>
            <div className={styles.activityHead}>
              <span className={styles.activityName}>
                <TypeMark type={(row.policy?.typeKey ?? 'other') as Parameters<typeof TypeMark>[0]['type']} />
                {row.policy?.title}
              </span>
              <span className={styles.activityHours}>{formatMinutes(row.figures.totalMinutes)}</span>
            </div>
            <p className={styles.activityMeta}>
              {programmingKind(row) === 'mixed'
                ? 'Programación mixta'
                : programmingKind(row) === 'clock'
                  ? 'Con horario'
                  : 'Flexible'}
              {row.policy ? `. ${row.policy.schedule.lines.map(lineHeadline).join('. ')}` : ''}
            </p>
          </button>
        ))}
      </div>
      <Button variant="ghost" onClick={() => incorporated[0] && onEdit(incorporated[0].id)}>
        Editar programación habitual
      </Button>
    </section>
  );
}

function FlexList({ activities, onEdit }: { activities: TemplateActivity[]; onEdit: (id: string) => void }) {
  const flex = activities.filter((row) =>
    row.policy?.schedule.lines.some((line) => line.kind === 'DAY' || line.kind === 'COUNT' || line.kind === 'WINDOW' || line.kind === 'WEEKLY_HOURS'),
  );
  if (flex.length === 0) return null;
  return (
    <div className={styles.flexTray}>
      <h2 className={styles.sectionTitle}>Actividades flexibles</h2>
      {flex.map((row) => (
        <button key={row.id} type="button" className={styles.flexCard} onClick={() => onEdit(row.id)}>
          <span className={styles.activityName}>{row.policy?.title}</span>
          <p className={styles.activityMeta}>
            {row.policy?.schedule.lines
              .filter((line) => line.kind !== 'CLOCK')
              .map(lineHeadline)
              .join('. ')}
          </p>
        </button>
      ))}
    </div>
  );
}

function WeekStrip({
  blocks,
  focusDay,
  onFocus,
}: {
  blocks: ReturnType<typeof habitualClockBlocks>;
  focusDay: number;
  onFocus: (day: number) => void;
}) {
  return (
    <div className={styles.weekScroller}>
      <div className={styles.weekInner}>
        <div className={styles.weekHead}>
          <span />
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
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
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
            <div key={day} className={day === focusDay ? `${styles.dayCol} ${styles.dayColOn}` : styles.dayCol}>
              <div className={styles.trackCompact}>
                {blocks
                  .filter((block) => block.day === day)
                  .map((block) => (
                    <i
                      key={`${block.activityId}-${block.lineKey}-${block.start}`}
                      className={styles.block}
                      style={{
                        top: `${(block.start / 1440) * 100}%`,
                        height: `${Math.max(4, ((block.end - block.start) / 1440) * 100)}%`,
                        background: typeColor(block.type),
                      }}
                    />
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
