'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { foundationPath, readFoundationAccess } from '@/lib/foundation-access';
import { getAccessToken } from '@/lib/auth/auth-storage';

const ALLOW = ['/login', '/register', '/forgot-password', '/reset-password', '/fundacion'];

export function FoundationMemberGate() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ALLOW.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return;
    const token = getAccessToken() ?? (typeof window !== 'undefined' ? sessionStorage.getItem('mk-life-slice-token') : null);
    if (!token) return;
    let cancelled = false;
    void readFoundationAccess(token).then((access) => {
      if (cancelled) return;
      if (access.status === 'off' || access.allowed) return;
      if (access.status === 'unauthenticated') {
        router.replace(`/login?next=${encodeURIComponent(`${pathname}${window.location.search}`)}`);
        return;
      }
      if (access.status === 'mismatch' || access.status === 'error') {
        router.replace(foundationPath(`${pathname}${window.location.search}`));
        return;
      }
      if (access.status === 'blocked') {
        router.replace(foundationPath(`${pathname}${window.location.search}`));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  return null;
}
