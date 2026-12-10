import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/AppShell';
import { FoundationMemberGate } from '@/app/prototipos/vida/FoundationMemberGate';

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <FoundationMemberGate />
      {children}
    </AppShell>
  );
}
