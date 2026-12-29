import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PlansIndex } from '@/features/plans/PlansIndex';

export const metadata: Metadata = { title: 'Tus planes', robots: { index: false, follow: false } };

export default function PlansPage() {
  return (
    <Suspense fallback={<div className="mk-plans-wrap" aria-busy="true" data-route-loading="1"><div className="mk-mx-skeleton" aria-hidden><span /><span /></div></div>}>
      <PlansIndex />
    </Suspense>
  );
}
