import type { Metadata } from 'next';
import { TerritoryReevaluation } from '@/features/territories/TerritoryReevaluation';

export const metadata: Metadata = { title: 'Actualizar mi lectura personal', robots: { index: false, follow: false } };

export default function ReevaluationPage() {
  return <TerritoryReevaluation />;
}
