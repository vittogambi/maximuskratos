'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { resolvePostAuthPath } from '@/lib/foundation-access';
import { getAccessToken } from '@/lib/auth/auth-storage';

/** Retired cinematic intro. First entry is Fundación. */
export default function BienvenidaPage() {
  const router = useRouter();
  const { status, user } = useAuthSession();

  useEffect(() => {
    if (status === 'loading') return;
    if (status !== 'authenticated' || !user) {
      router.replace('/login');
      return;
    }
    void resolvePostAuthPath(user, null, getAccessToken()).then((path) => router.replace(path));
  }, [router, status, user]);

  return null;
}
