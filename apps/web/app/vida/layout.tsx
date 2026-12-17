import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi semana',
  robots: { index: false, follow: false },
};

export default function VidaLayout({ children }: { children: ReactNode }) {
  if (!lifeSliceEnabled()) notFound();
  return children;
}
