import type { Metadata } from 'next';
import { Suspense } from 'react';
import { WelcomeExperience } from '@/features/onboarding/WelcomeExperience';
import '@/styles/human-mastery.css';

export const metadata: Metadata = {
  title: 'Bienvenida',
  robots: { index: false, follow: false },
};

export default function BienvenidaPage() {
  return (
    <Suspense fallback={null}>
      <WelcomeExperience />
    </Suspense>
  );
}
