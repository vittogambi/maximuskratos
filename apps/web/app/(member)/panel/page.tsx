import type { Metadata } from 'next';
import { InicioDashboard } from '@/features/home/InicioDashboard';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Inicio',
  robots: { index: false, follow: false },
};

export default function PanelPage() {
  return <InicioDashboard lifeEnabled={lifeSliceEnabled()} />;
}
