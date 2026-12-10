import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import '@/styles/human-mastery.css';
import { lifeLabEnabled, lifeSliceEnabled } from './life-slice-gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Corte de vida',
  robots: { index: false, follow: false },
};

export default function VidaLayout({ children }: { children: ReactNode }) {
  if (!lifeSliceEnabled() || !lifeLabEnabled()) notFound();
  return children;
}
