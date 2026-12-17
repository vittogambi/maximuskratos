import type { Metadata } from 'next';
import { TerritoryReevaluation } from '@/features/territories/TerritoryReevaluation';

export const metadata: Metadata = { title: 'Revisar un ámbito', robots: { index: false, follow: false } };

export default function ReevaluationPage() {
  return <TerritoryReevaluation />;
}
