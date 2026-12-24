'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { AuthShell } from '@/features/auth/auth-shell';
import { stripInviteTokenFromUrl, takeInviteToken } from '@/lib/auth/private-link-token';

function InviteRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryToken = searchParams.get('token') ?? '';

  useEffect(() => {
    takeInviteToken(queryToken);
    stripInviteTokenFromUrl();
    router.replace('/register');
  }, [router, queryToken]);

  return (
    <AuthShell title="Acceso por invitación" description="Preparando el formulario de activación.">
      <p>Si el enlace no continúa, vuelve a abrirlo desde tu correo.</p>
    </AuthShell>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={<AuthShell title="Acceso por invitación" description="Cargando."><p>Preparando el acceso.</p></AuthShell>}>
      <InviteRedirect />
    </Suspense>
  );
}
