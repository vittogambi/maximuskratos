'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { AuthShell } from '@/features/auth/auth-shell';

function InviteRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  useEffect(() => {
    const next = token ? `/register?token=${encodeURIComponent(token)}` : '/register';
    router.replace(next);
  }, [router, token]);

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
