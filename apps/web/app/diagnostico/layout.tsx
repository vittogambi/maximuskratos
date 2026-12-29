import type { ReactNode } from 'react';
import { DiagnosticAccessGate } from '@/features/diagnostic/DiagnosticAccessGate';
import { buildPageMetadata } from '@/lib/seo';
import '@/styles/human-mastery.css';
import styles from './layout.module.css';

export const metadata = buildPageMetadata({
  title: 'Diagnóstico',
  description: 'Diagnóstico Maestro MK. Disponible para cuentas autenticadas.',
  path: '/diagnostico',
  noIndex: true,
});

/** Full-screen cinematic shell — no public nav, no footer. */
export default function DiagnosticoLayout({ children }: { children: ReactNode }) {
  return (
    <div data-mk-surface="questionnaire" className={`dk-shell ${styles.shell}`}>
      <DiagnosticAccessGate>{children}</DiagnosticAccessGate>
    </div>
  );
}
