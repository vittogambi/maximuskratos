'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { resolvePostAuthPath } from '@/lib/foundation-access';
import { getAccessToken } from '@/lib/auth/auth-storage';

/** Redirect authenticated users away from login/register (and similar guest-only routes). */
export function useRequireGuest(options?: { enabled?: boolean; ignoreNext?: boolean }) {
  const enabled = options?.enabled ?? true;
  const ignoreNext = options?.ignoreNext ?? false;
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = ignoreNext ? null : searchParams.get('next');
  const { status, user } = useAuthSession();

  useEffect(() => {
    if (!enabled) return;
    if (status !== 'authenticated') return;
    if (!user) return;
    let cancelled = false;
    void resolvePostAuthPath(user, next, getAccessToken()).then((path) => {
      if (!cancelled) router.replace(path);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, status, user, router, next]);

  return status;
}
