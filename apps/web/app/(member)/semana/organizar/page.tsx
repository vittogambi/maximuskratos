import type { Metadata } from 'next';
import { Suspense } from 'react';
import { WeekOrganizer } from '@/features/week/week-plan/WeekOrganizer';

export const metadata: Metadata = { title: 'Dale estructura a tu semana', robots: { index: false, follow: false } };

export default function OrganizarSemanaPage() {
  return (
    <Suspense fallback={<div className="mk-mx-skeleton" aria-busy="true" data-route-loading="1"><span /><span /></div>}>
      <WeekOrganizer />
    </Suspense>
  );
}
