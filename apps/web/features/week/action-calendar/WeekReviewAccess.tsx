'use client';

import Link from 'next/link';
import { Calendar, CalendarCheck, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import styles from './WeekReviewAccess.module.css';

type Props = {
  planReview: { href: string; status: string } | null;
  organizationReview: { href: string; status: string } | null;
};

export function WeekReviewAccess({ planReview, organizationReview }: Props) {
  if (!planReview && !organizationReview) return null;

  return (
    <div className={styles.links}>
      {organizationReview ? (
        <Link href={organizationReview.href} className={cn(styles.card, styles.org)}>
          <CalendarCheck className={styles.icon} size={20} aria-hidden />
          <span className={styles.text}>
            <span className={styles.title}>Revisar organización</span>
            {organizationReview.status ? <span className={styles.status}>{organizationReview.status}</span> : null}
          </span>
          <ChevronRight className={styles.icon} size={18} aria-hidden />
        </Link>
      ) : null}
      {planReview ? (
        <Link href={planReview.href} className={cn(styles.card, styles.plan)}>
          <Calendar className={styles.icon} size={20} aria-hidden />
          <span className={styles.text}>
            <span className={styles.title}>Revisar mi semana</span>
            {planReview.status ? <span className={styles.status}>{planReview.status}</span> : null}
          </span>
          <ChevronRight className={styles.icon} size={18} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
