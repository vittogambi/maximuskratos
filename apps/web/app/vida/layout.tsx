import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { FoundationMemberGate } from '@/app/prototipos/vida/FoundationMemberGate';
import { AppShell } from '@/components/app-shell/AppShell';
import { lifeSliceEnabled } from '@/lib/life-slice-gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi semana',
  robots: { index: false, follow: false },
};

export default function VidaLayout({ children }: { children: ReactNode }) {
  if (!lifeSliceEnabled()) notFound();
  return (
    <AppShell>
      <FoundationMemberGate />
      {children}
    </AppShell>
  );
}
