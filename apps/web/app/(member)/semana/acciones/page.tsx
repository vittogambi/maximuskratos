import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CalendarScreen } from '@/features/week/action-calendar/CalendarScreen';
import { ButtonLink } from '@/components/ui/Button';
import { MemberNote } from '@/components/member/MemberState';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Acciones de planes', robots: { index: false, follow: false } };

export default function SemanaAccionesPage() {
  return (
    <Suspense fallback={<p className="mk-m-muted" aria-busy="true" data-route-loading="1">Cargando tu semana…</p>}>
      {lifeSliceEnabled() ? (
        <MemberNote tone="info">
          <p>Calendario de acciones de planes. No escribe en las actividades personales.</p>
          <ButtonLink variant="ghost" href="/semana">
            Volver a mi semana
          </ButtonLink>
        </MemberNote>
      ) : null}
      <CalendarScreen />
    </Suspense>
  );
}
