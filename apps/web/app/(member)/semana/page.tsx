import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CalendarScreen } from '@/features/week/action-calendar/CalendarScreen';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';
import { SemanaApp } from '@/features/week/SemanaApp';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Tu semana', robots: { index: false, follow: false } };

export default async function SemanaPage() {
  const slice = lifeSliceEnabled();
  if (!slice) {
    return (
      <Suspense fallback={<p className="mk-m-muted" aria-busy="true" data-route-loading="1">Cargando tu semana…</p>}>
        <CalendarScreen />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<p className="mk-m-muted" aria-busy="true" data-route-loading="1">Cargando tu semana…</p>}>
      <SemanaApp />
    </Suspense>
  );
}
