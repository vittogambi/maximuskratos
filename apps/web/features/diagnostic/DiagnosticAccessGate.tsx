'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { foundationPath, readFoundationAccess } from '@/lib/foundation-access';
import { canUseMemberProduct } from '@/lib/member-access';

/**
 * Navigation only. The API guard is what enforces access, so typing a
 * /diagnostico URL cannot bypass it.
 */
export function DiagnosticAccessGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '/diagnostico';
  const { status, user } = useAuthSession();
  const [foundationOk, setFoundationOk] = useState<boolean>(false);
  const memberAllowed = status === 'authenticated' && canUseMemberProduct(user);

  useEffect(() => {
    if (status === 'guest') {
      router.replace('/login');
    } else if (status === 'authenticated' && user && !canUseMemberProduct(user)) {
      router.replace('/panel');
    }
  }, [status, user, router]);

  useEffect(() => {
    if (!memberAllowed) {
      setFoundationOk(false);
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    void readFoundationAccess(token).then((access) => {
      if (cancelled) return;
      if (access.status === 'blocked') {
        const search = typeof window !== 'undefined' ? window.location.search : '';
        router.replace(foundationPath(`${pathname}${search}`));
        return;
      }
      setFoundationOk(true);
    });
    return () => {
      cancelled = true;
    };
  }, [memberAllowed, pathname, router]);

  if (!memberAllowed || !foundationOk) {
    return (
      <main style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <div className="auth-loading">
          <span className="auth-spinner" aria-hidden />
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
