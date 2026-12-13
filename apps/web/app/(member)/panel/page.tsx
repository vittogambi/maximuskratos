import type { Metadata } from 'next';
import { InicioDashboard } from '@/components/pages/InicioDashboard';
import { lifeSliceEnabled } from '@/lib/life-slice-gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Inicio',
  robots: { index: false, follow: false },
};

export default function PanelPage() {
  return <InicioDashboard lifeEnabled={lifeSliceEnabled()} />;
}
