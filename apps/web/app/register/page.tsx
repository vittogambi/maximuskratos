'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { AuthFormError } from '@/features/auth/auth-form-error';
import { AuthFooterLink, AuthShell } from '@/features/auth/auth-shell';
import { PreloadStill } from '@/components/still-picture';
import { AUTH_ATMOSPHERE, AUTH_STILL_SIZES } from '@/lib/assets';
import { AuthSubmitButton } from '@/features/auth/auth-submit-button';
import { PasswordInput } from '@/features/auth/password-input';
import { resolvePostAuthPath } from '@/lib/foundation-access';
import { apiAdmissionMode, apiMe, apiRegister } from '@/lib/api';
import { useRequireGuest } from '@/features/auth/use-require-guest';
import { setAccessToken } from '@/lib/auth/auth-storage';
import {
  clearInviteToken,
  stripRegisterTokenFromUrl,
  takeInviteToken,
} from '@/lib/auth/private-link-token';

function RegisterDescription() {
  return (
    <>
      Crea tu cuenta sin tarjeta. Acceso a tu panel desde hoy. Si entras como fundador, conservas
      identificación y prioridad en las primeras versiones.
    </>
  );
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const queryInviteToken = searchParams.get('token') ?? searchParams.get('invite') ?? '';
  const [inviteToken, setInviteToken] = useState('');
  const [inviteReady, setInviteReady] = useState(false);
  const { refresh, status: authStatus, user } = useAuthSession();
  const status = useRequireGuest();
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login';

  useEffect(() => {
    if (authStatus === 'authenticated' && user) {
      void resolvePostAuthPath(user, next).then((path) => router.replace(path));
    }
  }, [authStatus, user, router, next]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [invitationRequired, setInvitationRequired] = useState<boolean | null>(null);

  useEffect(() => {
    void apiAdmissionMode().then((mode) => setInvitationRequired(mode.invitationRequired));
  }, []);

  useEffect(() => {
    setInviteToken(takeInviteToken(queryInviteToken));
    stripRegisterTokenFromUrl();
    setInviteReady(true);
  }, [queryInviteToken]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRegister(email, password, inviteToken || undefined);
      clearInviteToken();
      setAccessToken(data.accessToken);
      const [me] = await Promise.all([apiMe(data.accessToken), refresh({ force: true })]);
      router.replace(await resolvePostAuthPath(me, next, data.accessToken));
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(message || 'No se pudo crear la cuenta. Inténtalo de nuevo.');
      setLoading(false);
    }
  }

  if (status === 'authenticated' && user) {
    return (
      <AuthShell title="Cuenta lista" description="Entrando a tu panel.">
        <div className="auth-loading">
          <div className="auth-success-mark" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/mk-mark.svg" alt="" width={40} height={40} />
            <span className="auth-success-mark__line" />
          </div>
          <p>Preparando tu espacio</p>
        </div>
      </AuthShell>
    );
  }

  if (invitationRequired === null || !inviteReady) {
    return (
      <AuthShell title="Acceso" description="Comprobando cómo crear la cuenta.">
        <p>Preparando el acceso.</p>
      </AuthShell>
    );
  }

  if (invitationRequired && !inviteToken) {
    return (
      <AuthShell
        showNav
        atmosphere="register"
        title="Acceso por invitación"
        description="Maximus Kratos está disponible para un grupo de participantes. Si ya tienes una cuenta, puedes iniciar sesión."
        footer={
          <AuthFooterLink
            text="¿Ya tienes cuenta?"
            linkText="Iniciar sesión"
            href={loginHref}
          />
        }
      >
        <p>Usa el enlace de invitación que recibiste por correo para crear tu cuenta.</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      showNav
      atmosphere="register"
      title={inviteToken ? 'Activa tu invitación' : 'Crea tu cuenta'}
      description={inviteToken ? 'Elige una contraseña para crear tu cuenta. El enlace no se consume hasta que confirmes.' : <RegisterDescription />}
      footer={
        <AuthFooterLink
          text="¿Ya tienes cuenta?"
          linkText="Iniciar sesión"
          href={loginHref}
        />
      }
    >
      <form className="auth-form" onSubmit={onSubmit}>
        <div className="auth-form__fields">
          <label>
            Correo electrónico
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="tu@email.com"
              disabled={loading}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'register-error' : undefined}
            />
          </label>
          <label>
            Contraseña
            <PasswordInput
              value={password}
              onChange={setPassword}
              minLength={8}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              disabled={loading}
              invalid={Boolean(error)}
              describedBy={error ? 'register-error' : undefined}
            />
          </label>
          <div className="auth-form__error-slot">
            <AuthFormError id="register-error" message={error} context="register" />
          </div>
          <AuthSubmitButton loading={loading} loadingLabel="Creando cuenta…">
            Crear cuenta
          </AuthSubmitButton>
        </div>
      </form>
    </AuthShell>
  );
}

export default function RegisterPage() {
  const still = AUTH_ATMOSPHERE.register;
  return (
    <>
      <PreloadStill srcSet={still.avif} sizes={AUTH_STILL_SIZES} />
      <Suspense
        fallback={(
          <AuthShell atmosphere="register" title="Crea tu cuenta" description="Un momento…">
            <div className="auth-loading">
              <span className="auth-spinner" aria-hidden />
            </div>
          </AuthShell>
        )}
      >
        <RegisterForm />
      </Suspense>
    </>
  );
}
