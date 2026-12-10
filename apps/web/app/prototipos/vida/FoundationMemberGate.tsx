'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getAccessToken } from '@/lib/auth-storage';

const ALLOW = ['/login', '/register', '/forgot-password', '/reset-password', '/prototipos/vida'];

export function FoundationMemberGate() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ALLOW.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return;
    const token = getAccessToken() ?? (typeof window !== 'undefined' ? sessionStorage.getItem('mk-life-slice-token') : null);
    if (!token) return;
    void fetch('/api/v1/life/foundation/access', {
      headers: { Authorization: `Bearer ${token}` },
    }).then(async (response) => {
      if (response.status === 404) return;
      const body = (await response.json().catch(() => ({}))) as { allowed?: boolean; reason?: string };
      if (body.reason === 'admin') return;
      if (body.allowed) return;
      router.replace('/prototipos/vida');
    });
  }, [pathname, router]);

  return null;
}
