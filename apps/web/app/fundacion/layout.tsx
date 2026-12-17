import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import '@/styles/human-mastery.css';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Fundación',
  robots: { index: false, follow: false },
};

export default function FundacionLayout({ children }: { children: ReactNode }) {
  if (!lifeSliceEnabled()) notFound();
  return children;
}
