import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CalendarScreen } from '@/components/journey/CalendarScreen';
import { ButtonLink } from '@/components/ui/Button';
import { MemberNote } from '@/components/member/MemberState';
import { lifeSliceEnabled } from '@/lib/life-slice-gate';
import { SemanaApp } from './SemanaApp';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Tu semana', robots: { index: false, follow: false } };

export default async function SemanaPage({
  searchParams,
}: {
  searchParams: Promise<{ planId?: string; dia?: string; hora?: string; semana?: string }>;
}) {
  const params = await searchParams;
  const legacy = Boolean(params.planId || params.dia || params.hora || params.semana);
  const slice = lifeSliceEnabled();
  if (!slice || legacy) {
    return (
      <Suspense fallback={<p className="mk-m-muted">Cargando tu semana…</p>}>
        {slice && legacy ? (
          <MemberNote tone="info">
            <p>Estas son las acciones de tus planes. La organización personal está en Semana.</p>
            <ButtonLink variant="ghost" href="/semana">
              Ir a mi semana
            </ButtonLink>
          </MemberNote>
        ) : null}
        <CalendarScreen />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<p className="mk-m-muted">Cargando tu semana…</p>}>
      <SemanaApp />
    </Suspense>
  );
}
