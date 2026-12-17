import { Suspense } from 'react';
import { FundacionEntry } from '@/features/foundation/FundacionEntry';

function FoundationPending() {
  return (
    <main data-ready="0" style={{ minHeight: '100dvh' }}>
      <p className="auth-loading" style={{ padding: 24 }}>
        Preparando tu fundación
      </p>
    </main>
  );
}

export default function FundacionPage() {
  return (
    <Suspense fallback={<FoundationPending />}>
      <FundacionEntry />
    </Suspense>
  );
}
