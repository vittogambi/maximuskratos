import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MemberDossierScreen } from '@/features/admin/member-dossier-screen';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Ficha de miembro',
  robots: { index: false, follow: false },
};

export default function MemberDossierPage() {
  return (
    <Suspense fallback={<p>Cargando ficha…</p>}>
      <MemberDossierScreen />
    </Suspense>
  );
}
