'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import styles from './OrganizationHistoryWidget.module.css';

const OBS_LABELS: Record<string, string> = {
  ACHIEVED: 'Notó el resultado',
  PARTIAL: 'En parte',
  NOT: 'No esta vez',
  UNSURE: 'Todavía no lo sabe',
};

export type OrganizationHistoryWidgetProps = {
  rows: MemberIntelligenceView['organizationHistory'];
};

/**
 * Qualitative longitudinal history of weekly organization reviews.
 * Never converts discrete observations into numerical percentages.
 */
function formatCivilWeekLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dt);
}

export function OrganizationHistoryWidget({ rows }: OrganizationHistoryWidgetProps) {
  if (!rows.length) return null;

  return (
    <section className={styles.card} aria-labelledby="mk-org-history-title">
      <div className={styles.header}>
        <p className={styles.eyebrow}>Organización en el tiempo</p>
        <h2 id="mk-org-history-title" className={styles.title}>
          Revisiones de semana ({rows.length})
        </h2>
      </div>
      <ul className={styles.list}>
        {rows.slice(0, 6).map((row) => (
          <li key={row.id} className={styles.row}>
            <Link href={`/semana/organizacion?semana=${row.weekStart}`} className={styles.link}>
              <div className={styles.main}>
                <div className={styles.topLine}>
                  <span className={styles.week}>Semana del {formatCivilWeekLabel(row.weekStart)}</span>
                  {row.resultObservation ? (
                    <span className={styles.badge}>
                      {OBS_LABELS[row.resultObservation] ?? row.resultObservation}
                    </span>
                  ) : null}
                </div>
                {row.lived ? <p className={styles.quote}>{row.lived}</p> : null}
                {row.adjust ? <p className={styles.adjust}>Ajuste: {row.adjust}</p> : null}
              </div>
              <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
