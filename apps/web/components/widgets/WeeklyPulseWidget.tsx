'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { CalendarCheck2, ChevronRight } from 'lucide-react';
import type { HomeWeekStripItem } from '@/lib/home-week-strip';
import { Button } from '@/components/ui/Button';
import { MetricValue } from '@/components/ui/MetricValue';
import { ProgressRing } from '@/components/ui/ProgressRing';
import styles from './WeeklyPulseWidget.module.css';

export type WeekCadenceDay = {
  day: string;
  short: string;
  state: 'done' | 'today' | 'skipped' | 'planned' | 'rest';
  /** Independent temporal marker so a day can be simultaneously today AND done/skipped/planned. */
  isToday?: boolean;
  label?: string;
};

export interface QuietDayFooter {
  summary: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref?: string | null;
  secondaryLabel?: string | null;
  /** Optional custom actions fallback */
  actions?: ReactNode;
}

export interface WeeklyPulseWidgetProps {
  /** Period line, e.g. "Semana del 23 nov a 29 nov" */
  period?: string | null;
  /** Verified count of completed occasions in the period */
  done?: number | null;
  /** True domain denominator (totalCounted excluding NOT_APPLICABLE). Ring renders ONLY when > 0. */
  totalCounted?: number | null;
  /** True when an additional flexible occasion is still open in the week; explains denominator honestly */
  hasOpenFlexible?: boolean;
  /** Compact quiet-day footer integrated directly into the weekly pulse when today has no scheduled actions */
  quietDay?: QuietDayFooter | null;
  /** Constrain desktop width cleanly when rendered solo (avoids stretching figure & ring apart) */
  compactWidth?: boolean;
  /** Optional supporting summary items (used when full OccasionSummary is not yet loaded) */
  items?: HomeWeekStripItem[];
  /** Secondary legend parts (e.g. "3 por delante · 1 sin registro") */
  legendText?: string | null;
  /** Optional note (e.g. "1 no aplica") */
  note?: string | null;
  /** Optional next review line */
  reviewLine?: string | null;
  /** Real 7-day cadence strip derived from CalendarPayload */
  cadence?: WeekCadenceDay[];
  /** Optional navigation link to Semana */
  href?: string;
  hrefLabel?: string;
  status?: 'loading' | 'ok' | 'stale' | 'error';
  onRetry?: () => void;
  ariaLabel?: string;
}

export function WeeklyPulseWidget({
  period,
  done,
  totalCounted,
  hasOpenFlexible = false,
  quietDay = null,
  compactWidth = false,
  items = [],
  legendText,
  note,
  reviewLine,
  cadence,
  href,
  hrefLabel = 'Abrir semana',
  status = 'ok',
  onRetry,
  ariaLabel = 'Tu ritmo semanal',
}: WeeklyPulseWidgetProps) {
  if (status === 'loading' && done == null && items.length === 0) {
    return (
      <section className={styles.widget} aria-label={ariaLabel} aria-busy="true">
        <div className={styles.skeletonLines}>
          <span className={styles.skeletonBar} style={{ width: '48%' }} />
          <span className={styles.skeletonBar} style={{ width: '32%', height: 28 }} />
          <span className={styles.skeletonBar} style={{ width: '64%' }} />
        </div>
      </section>
    );
  }

  if (status === 'error' && done == null && items.length === 0) {
    return (
      <section className={`${styles.widget} ${styles.failed}`} role="alert">
        <p className={styles.period} style={{ color: 'inherit' }}>
          No pudimos cargar el resumen de esta semana.
        </p>
        {onRetry ? (
          <Button variant="ghost" tone="inherit" onClick={onRetry}>
            Reintentar
          </Button>
        ) : null}
      </section>
    );
  }

  const hasExactTotals = typeof done === 'number' && typeof totalCounted === 'number';
  const hasDenominator = hasExactTotals && totalCounted > 0;
  const openFlexibleAtFull = hasDenominator && hasOpenFlexible && done >= totalCounted;
  const ringMax = openFlexibleAtFull ? done + 1 : totalCounted ?? 0;

  return (
    <section
      className={`${styles.widget} ${compactWidth ? styles.widgetCompact : ''}`}
      aria-label={ariaLabel}
    >
      {status === 'stale' ? (
        <p className={styles.stale} role="status">
          Actualizando el resumen…
        </p>
      ) : null}

      {(period || (href && !quietDay)) ? (
        <div className={styles.metaRow}>
          {period ? <p className={styles.period}>{period}</p> : <span />}
          {href && !quietDay ? (
            <Link href={href} className={styles.link}>
              <span>{hrefLabel}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      ) : null}

      {hasExactTotals ? (
        <div className={styles.top}>
          <MetricValue
            size="compact"
            value={done}
            denominator={hasDenominator ? totalCounted : null}
            unit={done === 1 ? 'realizada' : 'realizadas'}
            context={
              !hasDenominator
                ? 'Sin acciones programadas en esta semana'
                : openFlexibleAtFull
                  ? `${done} de ${totalCounted} programadas realizadas; queda una acción flexible disponible esta semana.`
                  : legendText
                    || (done === 0 ? 'Ninguna registrada todavía. Eso no cuenta como incumplimiento.' : null)
            }
          />
          {hasDenominator ? (
            <ProgressRing
              value={done}
              max={ringMax}
              size={52}
              strokeWidth={5}
              showPercent={false}
              label={
                openFlexibleAtFull
                  ? `${done} de ${totalCounted} acciones programadas realizadas, con acción flexible abierta`
                  : `${done} de ${totalCounted} acciones realizadas`
              }
            />
          ) : null}
        </div>
      ) : items.length > 0 ? (
        <dl className={styles.countsList}>
          {items.map((item) => (
            <div key={item.key} className={styles.countItem}>
              <dt className={styles.srOnly}>{item.label}</dt>
              <dd className={styles.countItem}>
                <span className={`${styles.countNum} ${item.tone === 'success' ? styles.countNumSuccess : ''}`}>
                  {item.count}
                </span>
                <span className={styles.countLabel}>{item.label}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {note ? <p className={styles.note}>{note}</p> : null}

      {cadence && cadence.length === 7 ? (
        <div className={styles.cadence} role="list" aria-label="Ritmo diario de la semana">
          {cadence.map((item) => {
            const isToday = Boolean(item.isToday || item.state === 'today');
            return (
              <span
                key={item.day}
                role="listitem"
                aria-label={item.label ?? item.short}
                aria-current={isToday ? 'date' : undefined}
                className={`${styles.cadenceDay} ${isToday ? styles.cadenceToday : ''}`}
              >
                <span
                  className={`${styles.cadenceBar} ${
                    item.state === 'done'
                      ? styles.cadenceDone
                      : item.state === 'skipped'
                        ? styles.cadenceSkipped
                        : item.state === 'today'
                          ? styles.cadencePending
                          : item.state === 'planned'
                            ? styles.cadencePlanned
                            : ''
                  }`}
                />
                <span className={styles.cadenceLabel} aria-hidden="true">
                  {item.short}
                  {isToday ? <span className={styles.todayDot} /> : null}
                </span>
              </span>
            );
          })}
        </div>
      ) : null}

      {quietDay ? (
        <div className={styles.quietFooter}>
          <div className={styles.quietInfo}>
            <CalendarCheck2 size={15} className={styles.quietIcon} aria-hidden="true" />
            <div className={styles.quietLines}>
              <p className={styles.quietSummary}>{quietDay.summary}</p>
              {reviewLine ? <p className={styles.quietReview}>{reviewLine}</p> : null}
            </div>
          </div>
          <div className={styles.quietLinks}>
            <Link href={quietDay.primaryHref} className={styles.quietPrimaryLink}>
              <span>{quietDay.primaryLabel}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
            {quietDay.secondaryHref && quietDay.secondaryLabel ? (
              <Link href={quietDay.secondaryHref} className={styles.quietSecondaryLink}>
                <span>{quietDay.secondaryLabel}</span>
                <ChevronRight size={15} aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      ) : reviewLine ? (
        <p className={styles.reviewLine}>{reviewLine}</p>
      ) : null}

      {status === 'error' && onRetry ? (
        <Button variant="ghost" tone="inherit" onClick={onRetry}>
          Reintentar actualización
        </Button>
      ) : null}
    </section>
  );
}
