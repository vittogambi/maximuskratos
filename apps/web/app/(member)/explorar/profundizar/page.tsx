import type { Metadata } from 'next';
import { PersonalExploreScreen } from '@/features/territories/PersonalExploreScreen';

export const metadata: Metadata = {
  title: 'Exploración personal',
  robots: { index: false, follow: false },
};

export default function ExplorarProfundizarPage() {
  return <PersonalExploreScreen />;
}
