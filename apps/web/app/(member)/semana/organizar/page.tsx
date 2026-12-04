import type { Metadata } from 'next';
import { Suspense } from 'react';
import { WeekOrganizer } from '@/components/journey/week-plan/WeekOrganizer';

export const metadata: Metadata = { title: 'Dale estructura a tu semana', robots: { index: false, follow: false } };

export default function OrganizarSemanaPage() {
  return (
    <Suspense fallback={<div className="mk-mx-skeleton"><span /><span /></div>}>
      <WeekOrganizer />
    </Suspense>
  );
}
