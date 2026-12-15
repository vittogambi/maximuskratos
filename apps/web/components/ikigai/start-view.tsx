'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { IkigaiShell } from '@/components/ikigai/shell';
import { IkigaiRings } from '@/components/member/visuals/MasteryArt';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth-storage';
import { IkigaiApiError, ikigaiApi } from '@/lib/ikigai-api';
import {
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from '@/lib/ikigai-ui/storage';

export function StartView() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resume, setResume] = useState<{ sessionId: string; incomplete: boolean } | null>(null);

  useEffect(() => {
    const stored = readStoredSession();
    if (!stored) return;
    let cancelled = false;
    void ikigaiApi
      .getSession(stored.sessionId, stored.token)
      .then((res) => {
        if (cancelled) return;
        const incomplete = res.session.status === 'NEW' || res.session.status === 'IN_PROGRESS';
        setResume({ sessionId: stored.sessionId, incomplete });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof IkigaiApiError && [401, 403, 404, 410].includes(err.status)) {
          clearStoredSession();
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function startNew() {
    setBusy(true);
    setError(null);
    try {
      const created = await ikigaiApi.createSession({
        path: '/ikigai/empezar',
        device: window.innerWidth < 768 ? 'mobile' : 'desktop',
      });
      writeStoredSession({ sessionId: created.session.id, token: created.token });
      router.push(`/ikigai/s/${created.session.id}`);
    } catch (err) {
      setError(err instanceof IkigaiApiError ? err.message : 'No pudimos empezar. Reintenta.');
      setBusy(false);
    }
  }

  function continueSession() {
    const stored = readStoredSession();
    if (!stored) return;
    if (resume && !resume.incomplete) {
      router.push(`/ikigai/s/${stored.sessionId}/resultado`);
      return;
    }
    router.push(`/ikigai/s/${stored.sessionId}`);
  }

  const exitTarget = typeof window !== 'undefined' && getAccessToken() ? '/proposito' : '/ikigai';

  return (
    <IkigaiShell
      moment="IKIGAI"
      onExit={() => router.push(exitTarget)}
      stackActions
      actions={
        resume ? (
          <>
            <Button variant="primary" size="lg" block disabled={busy} onClick={continueSession}>
              {resume.incomplete ? 'Continuar mi exploración' : 'Consultar mi IKIGAI'}
            </Button>
            <Button variant="secondary" block disabled={busy} onClick={() => void startNew()}>
              Empezar una exploración nueva
            </Button>
          </>
        ) : (
          <Button variant="primary" size="lg" block loading={busy} loadingLabel="Empezando…" onClick={() => void startNew()}>
            Empezar
          </Button>
        )
      }
    >
      <div className="ik-start">
        <div
          style={{
            display: 'grid',
            placeItems: 'center',
            padding: '22px 16px',
            borderRadius: '20px',
            border: '1px solid rgba(255, 255, 255, 0.085)',
            background: 'radial-gradient(120% 90% at 50% 0%, rgba(221, 184, 120, 0.08) 0%, #14161a 72%)',
          }}
        >
          <IkigaiRings />
        </div>
        <div className="ik-start__copy">
          <h1 className="ik-question font-body">Descubre conexiones.</h1>
          <p className="font-body-md ik-support">
            Explora lo que amas, en lo que eres bueno, lo que el mundo necesita y por lo que te
            pueden pagar. Conecta lo que tenga sentido para ti y dale forma a una dirección que
            puedas seguir explorando.
          </p>
          {resume ? (
            <p className="ik-note">
              {resume.incomplete ? 'Ya tienes un mapa empezado' : 'Ya tienes un mapa'}
            </p>
          ) : null}
          {error ? (
            <p className="ik-warn" role="alert">
              {error}
            </p>
          ) : null}
          <p className="ik-note">Tu avance queda guardado y tus respuestas no se publican.</p>
        </div>
      </div>
    </IkigaiShell>
  );
}
