import type { Metadata } from 'next';
import { PurposeSheet } from '@/features/direction/PurposeSheet';

export const metadata: Metadata = { title: 'Hoja de propósito', robots: { index: false, follow: false } };

export default function PurposeSheetPage() {
  return <PurposeSheet />;
}
