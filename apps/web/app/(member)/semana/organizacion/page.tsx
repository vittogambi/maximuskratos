import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrganizationReviewScreen } from '@/features/week/review/OrganizationReviewScreen';

export const metadata: Metadata = { title: 'Revisar organización', robots: { index: false, follow: false } };

export default function SemanaOrganizacionPage() {
  return (
    <Suspense fallback={<p className="mk-m-muted">Cargando…</p>}>
      <OrganizationReviewScreen />
    </Suspense>
  );
}
