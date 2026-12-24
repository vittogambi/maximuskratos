import { Suspense } from 'react';
import { FundacionEntry } from '@/features/foundation/FundacionEntry';

function FoundationPending() {
  return (
    <main
      data-ready="0"
      data-mk-surface="member"
      style={{
        minHeight: '100dvh',
        background: 'var(--mk-canvas, #0c0d10)',
      }}
    />
  );
}

export default function FundacionPage() {
  return (
    <Suspense fallback={<FoundationPending />}>
      <FundacionEntry />
    </Suspense>
  );
}
