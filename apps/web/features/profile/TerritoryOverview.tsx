'use client';

import Link from 'next/link';
import { Check, ChevronRight } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import styles from './TerritoryOverview.module.css';

export type TerritoryOverviewProps = {
  territories: MemberIntelligenceView['territories'];
  heading?: string;
  hrefFor?: (territory: string) => string;
};

export function TerritoryOverview({ territories, heading = 'Tus ámbitos', hrefFor }: TerritoryOverviewProps) {
  if (territories.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="mk-territories-heading">
      <h3 id="mk-territories-heading" className={styles.heading}>
        {heading}
      </h3>
      <ul className={styles.list}>
        {territories.map((t) => {
          const pct =
            t.coverage.required > 0
              ? Math.round((t.coverage.settled / t.coverage.required) * 100)
              : null;
          const complete =
            t.coverage.required > 0 && t.coverage.settled >= t.coverage.required;
          const hasProgress = t.coverage.settled > 0 && pct !== null;
          const statusLabel =
            t.coverage.required === 0
              ? 'Sin preguntas'
              : t.coverage.settled === 0
                ? 'Sin explorar'
                : complete
                  ? `Exploración completada, ${t.coverage.settled} de ${t.coverage.required}`
                  : `En curso, ${t.coverage.settled} de ${t.coverage.required}`;
          const planSuffix =
            t.activePlans > 0
              ? `${t.activePlans} ${t.activePlans === 1 ? 'plan activo' : 'planes activos'}`
              : null;

          const identity = territoryIdentity(t.territory);
          return (
            <li key={t.territory} className={styles.item}>
              <Link href={hrefFor ? hrefFor(t.territory) : `/ambito/${t.territory}`} className={styles.row}>
                <span className={styles.iconBadge} style={{ color: identity.color, background: identity.bg }} aria-hidden="true">
                  <MkIcon concept={identity.concept} size={18} />
                </span>
                <div className={styles.content}>
                  <div className={styles.top}>
                    <span className={styles.name}>{t.label}</span>
                    <span className={styles.meta}>
                      {statusLabel}
                      {planSuffix ? `, ${planSuffix}` : ''}
                    </span>
                  </div>
                  {hasProgress ? (
                    <span className={styles.track} aria-hidden="true">
                      <span
                        className={`${styles.fill} ${pct === 100 ? styles.fillDone : ''}`}
                        style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                      />
                    </span>
                  ) : null}
                </div>
                {complete ? (
                  <span className={styles.completeMark} aria-hidden="true">
                    <Check size={16} strokeWidth={2.5} />
                  </span>
                ) : (
                  <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
