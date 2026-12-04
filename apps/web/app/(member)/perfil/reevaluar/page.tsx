import type { Metadata } from 'next';
import { TerritoryReevaluation } from '@/components/member/TerritoryReevaluation';

export const metadata: Metadata = { title: 'Revisar un ámbito', robots: { index: false, follow: false } };

export default function ReevaluationPage() {
  return <TerritoryReevaluation />;
}
