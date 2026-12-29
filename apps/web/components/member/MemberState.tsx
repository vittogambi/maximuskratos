'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';

export function MemberLoading({ label, lines = 3 }: { label: string; lines?: 2 | 3 }) {
  return (
    <div className="mk-mx-wrap" aria-busy="true" aria-live="polite" data-route-loading="1">
      <p className="mk-mx-sr-only">{label}</p>
      <div className="mk-mx-skeleton" aria-hidden>
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} />
        ))}
      </div>
    </div>
  );
}

export function MemberError({
  title,
  message,
  onRetry,
  retrying = false,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div className="mk-mx-wrap">
      <section className="mk-mx-note" data-tone="error" role="alert">
        <h2 className="mk-mx-next__title">{title}</h2>
        <p>{message}</p>
        <Button variant="primary" loading={retrying} loadingLabel="Reintentando" onClick={onRetry}>
          Reintentar
        </Button>
      </section>
    </div>
  );
}

export function MemberNote({
  tone,
  children,
  actions,
}: {
  tone: 'info' | 'success' | 'warning' | 'error';
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="mk-mx-note" data-tone={tone} role={tone === 'error' ? 'alert' : undefined}>
      {children}
      {actions ? <div className="mk-mx-next__actions">{actions}</div> : null}
    </section>
  );
}
