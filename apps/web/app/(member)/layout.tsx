import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/AppShell';
import { FoundationMemberGate } from '@/features/foundation/FoundationMemberGate';

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <FoundationMemberGate />
      {children}
    </AppShell>
  );
}
