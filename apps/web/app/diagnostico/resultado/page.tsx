import type { Metadata } from 'next';
import { DiagnosticStoredScreen } from '@/features/diagnostic/DiagnosticStoredScreen';

export const metadata: Metadata = {
  title: 'Cuestionario guardado',
  robots: { index: false, follow: false },
};

export default function DiagnosticStoredPage() {
  return <DiagnosticStoredScreen />;
}
