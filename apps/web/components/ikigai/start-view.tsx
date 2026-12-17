'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { IkigaiShell } from '@/components/ikigai/shell';
import { IkigaiRings } from '@/components/member/visuals/MasteryArt';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  IkigaiApiError,
  ikigaiApi,
  type IkigaiMemberSessionSummary,
} from '@/lib/ikigai-api';
import {
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from '@/lib/ikigai-ui/storage';

const STEP_LABELS: Record<string, string> = {
  PASION: 'Lo que amas',
  CAPACIDAD: 'En lo que eres bueno',
  NECESIDAD: 'Lo que el mundo necesita',
  VALOR: 'Por lo que te pueden pagar',
  REVISION: 'Conectar ideas',
  HIPOTESIS: 'Posibilidades',
  CONTRASTE: 'Contrastar',
};

function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
}

export function StartView() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [memberSessions, setMemberSessions] = useState<IkigaiMemberSessionSummary[]>([]);
  const [anonResume, setAnonResume] = useState<{ sessionId: string; incomplete: boolean } | null>(null);
  const [claimCandidate, setClaimCandidate] = useState<{
    sessionId: string;
    token: string;
    incomplete: boolean;
  } | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    const accessToken = typeof window !== 'undefined' ? getAccessToken() : null;
    const stored = readStoredSession();

    if (accessToken) {
      setIsMember(true);
      try {
        const res = await ikigaiApi.listMine(20);
        setMemberSessions(res.sessions);

        // Check if an unclaimed anonymous session exists on this device (only offer opt-in claim if unclaimed)
        if (stored && !res.sessions.some((s) => s.id === stored.sessionId)) {
          try {
            const check = await ikigaiApi.getSession(stored.sessionId, stored.token, { skipAuth: true });
            if (!check.session.owned) {
              setClaimCandidate({
                sessionId: stored.sessionId,
                token: stored.token,
                incomplete: check.session.status === 'NEW' || check.session.status === 'IN_PROGRESS',
              });
            }
          } catch {
            // Anonymous session invalid or already owned by another account — do not leak or claim
          }
        } else {
          setClaimCandidate(null);
        }
      } catch (err) {
        setError(err instanceof IkigaiApiError ? err.message : 'No pudimos consultar tus exploraciones.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Anonymous visitor flow
    setIsMember(false);
    if (!stored) {
      setLoading(false);
      return;
    }
    try {
      const res = await ikigaiApi.getSession(stored.sessionId, stored.token, { skipAuth: true });
      const incomplete = res.session.status === 'NEW' || res.session.status === 'IN_PROGRESS';
      setAnonResume({ sessionId: stored.sessionId, incomplete });
    } catch (err) {
      if (err instanceof IkigaiApiError && [401, 403, 404, 410].includes(err.status)) {
        clearStoredSession();
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  async function startNew() {
    setBusy(true);
    setError(null);
    try {
      const created = await ikigaiApi.createSession({
        path: '/ikigai/empezar',
        device: window.innerWidth < 768 ? 'mobile' : 'desktop',
      });
      if (created.token) {
        writeStoredSession({ sessionId: created.session.id, token: created.token });
      }
      router.push(`/ikigai/s/${created.session.id}`);
    } catch (err) {
      setError(err instanceof IkigaiApiError ? err.message : 'No pudimos empezar. Reintenta.');
      setBusy(false);
    }
  }

  async function handleClaimDeviceSession() {
    if (!claimCandidate || claiming) return;
    setClaiming(true);
    setError(null);
    try {
      await ikigaiApi.claimSession(claimCandidate.sessionId, claimCandidate.token);
      clearStoredSession();
      setClaimCandidate(null);
      setStatusMessage('Exploración guardada en tu cuenta.');
      await loadState();
    } catch (err) {
      setError(err instanceof IkigaiApiError ? err.message : 'No pudimos guardar esa exploración en tu cuenta.');
    } finally {
      setClaiming(false);
    }
  }

  const activeDraft = memberSessions.find((s) => s.status === 'NEW' || s.status === 'IN_PROGRESS') ?? null;
  const completedSessions = memberSessions.filter((s) => s.status === 'COMPLETED' || s.status === 'FOLLOW_UP');
  const latestCompleted = completedSessions[0] ?? null;

  const primaryMemberSession = activeDraft ?? latestCompleted ?? null;
  const secondaryMemberSessions = memberSessions.filter((s) => s.id !== primaryMemberSession?.id);
  const exitTarget = isMember ? '/proposito' : '/ikigai';

  return (
    <IkigaiShell
      moment="IKIGAI"
      onExit={() => router.push(exitTarget)}
      stackActions
      actions={
        loading ? null : isMember ? (
          primaryMemberSession ? (
            <>
              <Button
                variant="primary"
                size="lg"
                block
                disabled={busy}
                onClick={() =>
                  router.push(
                    primaryMemberSession.status === 'NEW' || primaryMemberSession.status === 'IN_PROGRESS'
                      ? `/ikigai/s/${primaryMemberSession.id}`
                      : `/ikigai/s/${primaryMemberSession.id}/resultado`,
                  )
                }
              >
                {primaryMemberSession.status === 'NEW' || primaryMemberSession.status === 'IN_PROGRESS'
                  ? 'Continuar mi exploración'
                  : 'Consultar mi IKIGAI'}
              </Button>
              <Button variant="secondary" block loading={busy} loadingLabel="Creando…" onClick={() => void startNew()}>
                Empezar otra exploración
              </Button>
            </>
          ) : (
            <Button variant="primary" size="lg" block loading={busy} loadingLabel="Empezando…" onClick={() => void startNew()}>
              Empezar
            </Button>
          )
        ) : anonResume ? (
          <>
            <Button
              variant="primary"
              size="lg"
              block
              disabled={busy}
              onClick={() =>
                router.push(
                  anonResume.incomplete
                    ? `/ikigai/s/${anonResume.sessionId}`
                    : `/ikigai/s/${anonResume.sessionId}/resultado`,
                )
              }
            >
              {anonResume.incomplete ? 'Continuar mi exploración' : 'Consultar mi IKIGAI'}
            </Button>
            <Button variant="secondary" block loading={busy} loadingLabel="Empezando…" onClick={() => void startNew()}>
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
      <div className="ik-start" style={{ display: 'grid', gap: 16 }}>
        <div
          style={{
            display: 'grid',
            placeItems: 'center',
            padding: '20px 16px',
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
            {isMember
              ? 'Retoma lo que ya empezaste o consulta tus exploraciones guardadas en tu cuenta.'
              : 'Explora lo que amas, en lo que eres bueno, lo que el mundo necesita y por lo que te pueden pagar.'}
          </p>
        </div>

        {loading ? (
          <p className="ik-note" role="status">
            Consultando tus exploraciones…
          </p>
        ) : null}

        {statusMessage ? (
          <p className="ik-note" style={{ color: '#8bd0af' }} role="status">
            {statusMessage}
          </p>
        ) : null}

        {error ? (
          <div style={{ display: 'grid', gap: 8 }} role="alert">
            <p className="ik-warn" style={{ margin: 0 }}>{error}</p>
            <Button variant="secondary" onClick={() => void loadState()}>
              Reintentar
            </Button>
          </div>
        ) : null}

        {!loading && isMember && claimCandidate ? (
          <section
            aria-label="Exploración anónima en este dispositivo"
            style={{
              display: 'grid',
              gap: 10,
              padding: 16,
              borderRadius: 16,
              border: '1px solid rgba(221, 184, 120, 0.3)',
              background: 'linear-gradient(140deg, rgba(221, 184, 120, 0.08), #14161a 78%)',
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#ddb878' }}>
              En este dispositivo
            </span>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: '#f4f0e8' }}>
              Hay una exploración anónima guardada en este navegador. Puedes conservarla en tu cuenta para consultarla desde cualquier dispositivo.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <Button variant="primary" loading={claiming} loadingLabel="Guardando…" onClick={() => void handleClaimDeviceSession()}>
                Guardar en mi cuenta
              </Button>
              <Button variant="secondary" disabled={claiming} onClick={() => setClaimCandidate(null)}>
                Ahora no
              </Button>
            </div>
          </section>
        ) : null}

        {!loading && isMember && primaryMemberSession ? (
          <section
            aria-label="Tu exploración principal"
            style={{
              display: 'grid',
              gap: 8,
              padding: 16,
              borderRadius: 16,
              border: '1px solid rgba(221, 184, 120, 0.25)',
              background: 'linear-gradient(140deg, rgba(221, 184, 120, 0.07), #14161a 76%)',
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#ddb878' }}>
              {primaryMemberSession.status === 'NEW' || primaryMemberSession.status === 'IN_PROGRESS'
                ? 'Exploración en curso'
                : 'Síntesis guardada'}
            </span>
            {primaryMemberSession.status === 'NEW' || primaryMemberSession.status === 'IN_PROGRESS' ? (
              <>
                <strong style={{ fontSize: 16, color: '#f4f0e8' }}>
                  {STEP_LABELS[primaryMemberSession.currentStep] ?? 'Tu mapa de IKIGAI'}
                </strong>
                <p style={{ margin: 0, fontSize: 13, color: '#a4a7b0' }}>
                  {`${primaryMemberSession.exploredCircles} de 4 círculos explorados`}
                  {primaryMemberSession.lastActivityAt ? `, última edición el ${formatShortDate(primaryMemberSession.lastActivityAt)}` : ''}
                </p>
              </>
            ) : (
              <>
                {primaryMemberSession.synthesisText ? (
                  <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: 18, lineHeight: 1.42, color: '#f4f0e8' }}>
                    «{primaryMemberSession.synthesisText}»
                  </p>
                ) : (
                  <strong style={{ fontSize: 16, color: '#f4f0e8' }}>Mapa completado</strong>
                )}
                <p style={{ margin: 0, fontSize: 12.5, color: '#a4a7b0' }}>
                  {primaryMemberSession.completedAt
                    ? `Completada el ${formatShortDate(primaryMemberSession.completedAt)}`
                    : 'Guardada en tu cuenta'}
                </p>
              </>
            )}
            <span style={{ fontSize: 12, color: '#8bd0af' }}>Guardada en tu cuenta</span>
          </section>
        ) : null}

        {!loading && isMember && secondaryMemberSessions.length > 0 ? (
          <section aria-label="Otras exploraciones de tu cuenta" style={{ display: 'grid', gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650, color: '#f4f0e8' }}>
              Mis exploraciones
            </h2>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
              {secondaryMemberSessions.slice(0, 6).map((item) => {
                const isDone = item.status === 'COMPLETED' || item.status === 'FOLLOW_UP';
                const href = isDone ? `/ikigai/s/${item.id}/resultado` : `/ikigai/s/${item.id}`;
                return (
                  <li
                    key={item.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 14,
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      background: '#14161a',
                      display: 'grid',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 650,
                          color: isDone ? '#8bd0af' : '#ddb878',
                        }}
                      >
                        {isDone ? 'Síntesis guardada' : 'En curso'}
                      </span>
                      <span style={{ fontSize: 12, color: '#a4a7b0' }}>
                        {formatShortDate(item.completedAt ?? item.lastActivityAt)}
                      </span>
                    </div>
                    {item.synthesisText ? (
                      <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: 15.5, lineHeight: 1.4, color: '#f4f0e8' }}>
                        «{item.synthesisText}»
                      </p>
                    ) : (
                      <p style={{ margin: 0, fontSize: 13.5, color: '#a4a7b0' }}>
                        {`${item.exploredCircles} de 4 círculos explorados`}
                      </p>
                    )}
                    <Link href={href} style={{ fontSize: 13, fontWeight: 600, color: '#ddb878', textDecoration: 'none' }}>
                      {isDone ? 'Consultar →' : 'Continuar →'}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {!loading && !isMember && anonResume ? (
          <p className="ik-note">
            {anonResume.incomplete ? 'Ya tienes un mapa empezado en este navegador.' : 'Ya tienes un mapa guardado en este navegador.'}
          </p>
        ) : null}

        <p className="ik-note">Tu avance queda guardado y tus respuestas no se publican.</p>
      </div>
    </IkigaiShell>
  );
}
