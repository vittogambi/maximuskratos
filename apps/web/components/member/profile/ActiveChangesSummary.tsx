'use client';

import Link from 'next/link';
import { Calendar, ChevronRight, Sparkles, Target } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { formatFocusArea, type FocusArea } from '@/lib/week-plan-api';
import styles from './ActiveChangesSummary.module.css';

export type ActiveChangesSummaryProps = {
  life: MemberIntelligenceView['life'];
};

const FOCUS_AREAS = new Set<string>(['REST_BODY', 'TASKS', 'RELATIONSHIPS', 'MONEY', 'PERSONAL_SPACE']);

export function ActiveChangesSummary({ life }: ActiveChangesSummaryProps) {
  if (!life) return null;

  const hasWeek = Boolean(life.week);
  const activePlans = life.activePlans ?? [];
  const learnings = life.learnings ?? [];
  const orgNote = life.lastOrganizationNote;

  if (!hasWeek && activePlans.length === 0 && learnings.length === 0 && !orgNote) {
    return null;
  }

  const weekArea =
    life.week?.focusArea && FOCUS_AREAS.has(life.week.focusArea)
      ? formatFocusArea(life.week.focusArea as FocusArea)
      : null;

  return (
    <section className={styles.section} aria-labelledby="mk-active-changes-heading">
      <h3 id="mk-active-changes-heading" className={styles.heading}>
        En marcha y aprendizajes
      </h3>

      <div className={styles.card}>
        {hasWeek && life.week ? (
          <Link href={`/semana?semana=${life.week.weekStart}`} className={styles.row}>
            <span className={styles.iconBadge} aria-hidden="true">
              <Calendar size={16} />
            </span>
            <div className={styles.content}>
              <span className={styles.kicker}>Semana actual</span>
              <span className={styles.title}>
                {weekArea ? `Prioridad: ${weekArea}` : `Semana del ${life.week.weekStart}`}
              </span>
              {life.week.focusNote ? (
                <span className={styles.note}>{life.week.focusNote}</span>
              ) : null}
            </div>
            <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
          </Link>
        ) : null}

        {activePlans.map((plan) => (
          <Link key={plan.id} href={`/planes/${plan.id}`} className={styles.row}>
            <span className={styles.iconBadge} aria-hidden="true">
              <Target size={16} />
            </span>
            <div className={styles.content}>
              <span className={styles.kicker}>{plan.isFocus ? 'Plan principal' : 'Plan activo'}</span>
              <span className={styles.title}>{plan.title}</span>
            </div>
            <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
          </Link>
        ))}

        {learnings.map((item) => (
          <Link key={item.id} href={`/planes/${item.planId}`} className={styles.row}>
            <span className={styles.iconBadge} aria-hidden="true">
              <Sparkles size={16} />
            </span>
            <div className={styles.content}>
              <span className={styles.kicker}>Aprendizaje · {item.planTitle}</span>
              <span className={styles.editorial}>{item.text}</span>
            </div>
            <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
          </Link>
        ))}

        {orgNote ? (
          <Link href={`/semana/organizacion?semana=${orgNote.weekStart}`} className={styles.row}>
            <span className={styles.iconBadge} aria-hidden="true">
              <Calendar size={16} />
            </span>
            <div className={styles.content}>
              <span className={styles.kicker}>Revisión semanal</span>
              <span className={styles.editorial}>{orgNote.text}</span>
            </div>
            <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
