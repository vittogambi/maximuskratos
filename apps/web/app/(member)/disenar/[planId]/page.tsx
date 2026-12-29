'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { DesignStudio } from '@/features/plans/DesignStudio';

export default function DisenarPlanPage() {
  const params = useParams<{ planId: string }>();
  return (
    <Suspense fallback={<p className="mk-m-muted" aria-busy="true" data-route-loading="1">Cargando el borrador.</p>}>
      <DesignStudio planId={params.planId} />
    </Suspense>
  );
}
