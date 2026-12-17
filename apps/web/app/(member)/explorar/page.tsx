import type { Metadata } from 'next';
import { ExplorarClient } from '@/features/territories/ExplorarClient';

export const metadata: Metadata = {
  title: 'Mi vida · Explorar ámbitos',
  robots: { index: false, follow: false },
};

export default function ExplorarPage() {
  return <ExplorarClient />;
}
