'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { resolvePostAuthPath } from '@/lib/foundation-access';
import { getAccessToken } from '@/lib/auth/auth-storage';

/** Redirect authenticated users away from login/register (and similar guest-only routes). */
export function useRequireGuest() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const { status, user } = useAuthSession();

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!user) return;
    void resolvePostAuthPath(user, next, getAccessToken()).then((path) => {
      router.replace(path);
    });
  }, [status, user, router, next]);

  return status;
}
