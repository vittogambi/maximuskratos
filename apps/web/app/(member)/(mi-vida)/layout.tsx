import type { ReactNode } from 'react';
import { MiVidaShell } from '@/features/territories/MiVidaShell';

export default function MiVidaLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <MiVidaShell />
      {children}
    </>
  );
}
