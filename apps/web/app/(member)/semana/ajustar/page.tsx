import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConfirmedWeekAdjustScreen } from '@/components/journey/week-plan/ConfirmedWeekAdjustScreen';

export const metadata: Metadata = { title: 'Ajustar organización', robots: { index: false, follow: false } };

export default function SemanaAjustarPage() {
  return (
    <Suspense fallback={<p className="mk-m-muted">Cargando…</p>}>
      <ConfirmedWeekAdjustScreen />
    </Suspense>
  );
}
