'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useAuthSession } from '@/components/auth-session-provider';
import { getPostAuthPath } from '@/lib/auth-redirect';

/** Redirect authenticated users away from login/register (and similar guest-only routes). */
export function useRequireGuest() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const { status, user } = useAuthSession();

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!user) return;
    router.replace(getPostAuthPath(user, next));
  }, [status, user, router, next]);

  return status;
}
