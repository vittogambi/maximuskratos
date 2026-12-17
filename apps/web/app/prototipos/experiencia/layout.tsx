import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { lifeLabEnabled, lifeSliceEnabled } from '@/lib/life/life-slice-gate';
import '@/styles/human-mastery.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Prototipo de experiencia',
  robots: { index: false, follow: false },
};

export default function ExperienciaLayout({ children }: { children: ReactNode }) {
  if (!lifeSliceEnabled() || !lifeLabEnabled()) notFound();
  return children;
}
