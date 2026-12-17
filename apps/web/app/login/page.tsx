'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { AuthFooterLink, AuthShell } from '@/features/auth/auth-shell';
import { PreloadStill } from '@/components/still-picture';
import { AUTH_ATMOSPHERE, AUTH_STILL_SIZES } from '@/lib/assets';
import { AuthSubmitButton } from '@/features/auth/auth-submit-button';
import { PasswordInput } from '@/features/auth/password-input';
import { LOGIN_INVALID_CREDENTIALS } from '@/lib/auth/auth-errors';
import { resolvePostAuthPath } from '@/lib/foundation-access';
import { apiLogin, apiMe } from '@/lib/api';
import { useRequireGuest } from '@/features/auth/use-require-guest';
import { setAccessToken } from '@/lib/auth/auth-storage';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const { refresh, status: authStatus, user } = useAuthSession();
  const status = useRequireGuest();
  const submitted = useRef(false);

  useEffect(() => {
    if (submitted.current) return;
    if (authStatus === 'authenticated' && user) {
      void resolvePostAuthPath(user, next).then((path) => router.replace(path));
    }
  }, [authStatus, user, router, next]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : '/register';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiLogin(email, password);
      submitted.current = true;
      setAccessToken(data.accessToken);
      const [me] = await Promise.all([apiMe(data.accessToken), refresh({ force: true })]);
      router.replace(await resolvePostAuthPath(me, next, data.accessToken));
      return;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : LOGIN_INVALID_CREDENTIALS;
      setError(message || LOGIN_INVALID_CREDENTIALS);
      setLoading(false);
    }
  }

  if (status === 'authenticated' && user) {
    return (
      <AuthShell atmosphere="login" title="Redirigiendo" description="Un momento…">
        <div className="auth-loading">
          <span className="auth-spinner" aria-hidden />
          <p>Preparando tu sesión</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      showNav
      atmosphere="login"
      title="Iniciar sesión"
      description="Continúa donde lo dejaste."
      footer={
        <AuthFooterLink
          text="¿Primera vez aquí?"
          linkText="Crear cuenta"
          href={registerHref}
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
              aria-describedby={error ? 'login-error' : undefined}
            />
          </label>
          <label>
            Contraseña
            <PasswordInput
              value={password}
              onChange={setPassword}
              minLength={8}
              autoComplete="current-password"
              placeholder="Tu contraseña"
              disabled={loading}
              invalid={Boolean(error)}
              describedBy={error ? 'login-error' : undefined}
            />
          </label>
          <p className="auth-footer-text" style={{ margin: 0, textAlign: 'right' }}>
            <Link href="/forgot-password" className="auth-link">
              Olvidé mi contraseña
            </Link>
          </p>
          <div className="auth-form__error-slot">
            {error ? (
              <p id="login-error" className="auth-error" role="alert" style={{ width: '100%' }}>
                {error}
              </p>
            ) : null}
          </div>
          <AuthSubmitButton loading={loading} loadingLabel="Entrando…">
            Entrar
          </AuthSubmitButton>
        </div>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  const still = AUTH_ATMOSPHERE.login;
  return (
    <>
      <PreloadStill srcSet={still.avif} sizes={AUTH_STILL_SIZES} />
      <Suspense
        fallback={(
          <AuthShell atmosphere="login" title="Iniciar sesión" description="Un momento…">
            <div className="auth-loading">
              <span className="auth-spinner" aria-hidden />
            </div>
          </AuthShell>
        )}
      >
        <LoginForm />
      </Suspense>
    </>
  );
}
