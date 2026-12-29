'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { IkigaiShell } from '@/features/ikigai/shell';
import { IkigaiRings } from '@/components/member/visuals/MasteryArt';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  IkigaiApiError,
  ikigaiApi,
  type IkigaiMemberSessionSummary,
} from '@/lib/ikigai-api';
import { ikigaiStartBackHref, ikigaiStartBackLabel } from '@/lib/ikigai-ui/nav';
import {
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from '@/lib/ikigai-ui/storage';
import {
  countExploredCircles,
  IKIGAI_FIELD_LABELS,
  IKIGAI_LIST_LIMIT,
  isCompletedIkigaiStatus,
  isOpenIkigaiStatus,
  pickPrimarySession,
  synthesisFromDraft,
} from '@/lib/ikigai-ui/start-sessions';
import styles from './StartView.module.css';

const HIST_PREVIEW = 5;

const RING_LEGEND: Array<{ key: keyof typeof IKIGAI_FIELD_LABELS; className: string }> = [
  { key: 'PASION', className: styles.dotPasion },
  { key: 'CAPACIDAD', className: styles.dotCapacidad },
  { key: 'NECESIDAD', className: styles.dotNecesidad },
  { key: 'VALOR', className: styles.dotValor },
];

function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
}

function sessionHref(session: { id: string; status: string }): string {
  return isOpenIkigaiStatus(session.status)
    ? `/ikigai/s/${session.id}`
    : `/ikigai/s/${session.id}/resultado`;
}

function CircleTrack({ explored }: { explored: number }) {
  const filled = Math.min(4, Math.max(0, explored));
  return (
    <div className={styles.circleTrack} role="img" aria-label={`${filled} de 4 círculos explorados`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`${styles.circleSeg}${i < filled ? ` ${styles.circleSegOn}` : ''}`} aria-hidden />
      ))}
    </div>
  );
}

type AnonSessionCard = IkigaiMemberSessionSummary;

export function StartView() {
  const router = useRouter();
  const loadGen = useRef(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [memberSessions, setMemberSessions] = useState<IkigaiMemberSessionSummary[]>([]);
  const [anonPrimary, setAnonPrimary] = useState<AnonSessionCard | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [claimCandidate, setClaimCandidate] = useState<{
    sessionId: string;
    token: string;
    incomplete: boolean;
  } | null>(null);

  const loadState = useCallback(async () => {
    const gen = ++loadGen.current;
    setLoading(true);
    setError(null);
    const accessToken = typeof window !== 'undefined' ? getAccessToken() : null;
    const stored = readStoredSession();

    if (accessToken) {
      setIsMember(true);
      setAnonPrimary(null);
      try {
        const res = await ikigaiApi.listMine(IKIGAI_LIST_LIMIT);
        if (gen !== loadGen.current) return;
        setMemberSessions(res.sessions);

        if (stored && !res.sessions.some((s) => s.id === stored.sessionId)) {
          try {
            const check = await ikigaiApi.getSession(stored.sessionId, stored.token, { skipAuth: true });
            if (gen !== loadGen.current) return;
            if (!check.session.owned) {
              setClaimCandidate({
                sessionId: stored.sessionId,
                token: stored.token,
                incomplete: isOpenIkigaiStatus(check.session.status),
              });
            } else {
              setClaimCandidate(null);
            }
          } catch {
            if (gen !== loadGen.current) return;
            setClaimCandidate(null);
          }
        } else {
          setClaimCandidate(null);
        }
      } catch (err) {
        if (gen !== loadGen.current) return;
        setError(err instanceof IkigaiApiError ? err.message : 'No pudimos consultar tus exploraciones.');
        setMemberSessions([]);
      } finally {
        if (gen === loadGen.current) setLoading(false);
      }
      return;
    }

    setIsMember(false);
    setMemberSessions([]);
    setClaimCandidate(null);
    if (!stored) {
      setAnonPrimary(null);
      setLoading(false);
      return;
    }
    try {
      const res = await ikigaiApi.getSession(stored.sessionId, stored.token, { skipAuth: true });
      if (gen !== loadGen.current) return;
      setAnonPrimary({
        id: res.session.id,
        status: res.session.status,
        currentStep: res.session.currentStep,
        draftVersion: res.session.draftVersion,
        definitionRef: res.session.definitionRef,
        definitionStatus: res.session.definitionStatus,
        startedAt: res.session.startedAt,
        lastActivityAt: res.session.lastActivityAt,
        completedAt: res.session.completedAt,
        exploredCircles: countExploredCircles(res.draft),
        synthesisText: isCompletedIkigaiStatus(res.session.status) ? synthesisFromDraft(res.draft) : null,
        latestSnapshotAt: res.latestSnapshot?.createdAt ?? null,
      });
    } catch (err) {
      if (gen !== loadGen.current) return;
      if (err instanceof IkigaiApiError && [401, 403, 404, 410].includes(err.status)) {
        clearStoredSession();
      }
      setAnonPrimary(null);
    } finally {
      if (gen === loadGen.current) setLoading(false);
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

  function requestStartAnother() {
    if (!isMember && anonPrimary) {
      setReplaceOpen(true);
      return;
    }
    void startNew();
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

  const { primary: memberPrimary, rest: historySessions } = pickPrimarySession(memberSessions);
  const primary = isMember ? memberPrimary : anonPrimary;
  const showFirstWelcome = !loading && !error && !primary;
  const showRecurrent = !loading && !error && Boolean(primary);
  const hasHistory = isMember && historySessions.length > 0;
  const visibleHistory = historyExpanded ? historySessions : historySessions.slice(0, HIST_PREVIEW);
  const historyLimitNote =
    isMember && memberSessions.length >= IKIGAI_LIST_LIMIT
      ? `Mostrando las últimas ${IKIGAI_LIST_LIMIT} exploraciones.`
      : null;

  function renderPrimaryCard(session: IkigaiMemberSessionSummary, storageLabel: string) {
    const open = isOpenIkigaiStatus(session.status);
    return (
      <article className={styles.sessionCard}>
        <p className={styles.eyebrow}>{open ? 'Exploración en curso' : 'Síntesis guardada'}</p>
        {open ? (
          <>
            <h2 className={styles.stageName}>{IKIGAI_FIELD_LABELS[session.currentStep] ?? 'Tu mapa de IKIGAI'}</h2>
            <p className={styles.progressLine}>{`${session.exploredCircles} de 4 círculos explorados`}</p>
            <CircleTrack explored={session.exploredCircles} />
            {session.lastActivityAt ? (
              <p className={styles.meta}>{`Última edición: ${formatShortDate(session.lastActivityAt)}`}</p>
            ) : null}
          </>
        ) : (
          <>
            {session.synthesisText ? (
              <p className={styles.synthesis}>{session.synthesisText}</p>
            ) : (
              <h2 className={styles.stageName}>Mapa completado</h2>
            )}
            {session.completedAt ? (
              <p className={styles.meta}>{`Completada el ${formatShortDate(session.completedAt)}`}</p>
            ) : null}
          </>
        )}
        <p className={`${styles.meta} ${styles.storageNote}`}>{storageLabel}</p>
        <div className={styles.cardCta}>
          <Button
            variant="primary"
            size="lg"
            block
            disabled={busy}
            onClick={() => router.push(sessionHref(session))}
          >
            {open ? 'Continuar mi exploración' : 'Consultar mi IKIGAI'}
          </Button>
        </div>
      </article>
    );
  }

  function renderHistory() {
    if (!hasHistory) return null;
    return (
      <section className={styles.historyCol} aria-label="Mis exploraciones">
        <h2 className={styles.historyTitle}>Mis exploraciones</h2>
        <ul className={styles.historyList}>
          {visibleHistory.map((item) => {
            const done = isCompletedIkigaiStatus(item.status);
            const open = isOpenIkigaiStatus(item.status);
            const href = sessionHref(item);
            const date = formatShortDate(item.completedAt ?? item.lastActivityAt ?? item.startedAt);
            const subtitle = item.synthesisText
              ? item.synthesisText
              : open
                ? (IKIGAI_FIELD_LABELS[item.currentStep] ?? `${item.exploredCircles} de 4 círculos explorados`)
                : 'Mapa completado';
            return (
              <li key={item.id}>
                <Link href={href} className={styles.historyRow}>
                  <div className={styles.historyRowHead}>
                    <span className={styles.historyState}>
                      {done ? 'Síntesis guardada' : open ? 'En curso' : item.status}
                    </span>
                    {date ? <span className={styles.historyDate}>{date}</span> : null}
                  </div>
                  <p
                    className={`${styles.historyBody}${item.synthesisText ? ` ${styles.historyBodyEditorial}` : ''}`}
                  >
                    {subtitle}
                  </p>
                  <p className={styles.historyHint}>{done ? 'Consultar exploración' : 'Continuar exploración'}</p>
                </Link>
              </li>
            );
          })}
        </ul>
        {historySessions.length > HIST_PREVIEW ? (
          <button
            type="button"
            className={`${styles.secondaryAction} ${styles.showAll}`}
            onClick={() => setHistoryExpanded((v) => !v)}
          >
            {historyExpanded ? 'Ver menos' : 'Ver todas'}
            <ChevronRight size={16} aria-hidden />
          </button>
        ) : null}
        {historyLimitNote ? <p className={styles.meta}>{historyLimitNote}</p> : null}
      </section>
    );
  }

  return (
    <IkigaiShell
      variant="start"
      backHref={ikigaiStartBackHref()}
      backLabel={ikigaiStartBackLabel()}
    >
      <div className={styles.page}>
        {loading ? (
          <p className={styles.loading} role="status">
            Consultando tus exploraciones…
          </p>
        ) : null}

        {statusMessage ? (
          <p className={styles.statusOk} role="status">
            {statusMessage}
          </p>
        ) : null}

        {error ? (
          <div className={styles.errorBox} role="alert">
            <p className={styles.errorText}>{error}</p>
            <Button variant="secondary" onClick={() => void loadState()}>
              Reintentar
            </Button>
          </div>
        ) : null}

        {!loading && !error && isMember && claimCandidate ? (
          <section className={styles.claimCard} aria-label="Exploración anónima en este dispositivo">
            <p className={styles.eyebrow}>En este dispositivo</p>
            <p className={styles.claimLead}>
              Hay una exploración anónima guardada en este navegador. Puedes conservarla en tu cuenta para consultarla
              desde cualquier dispositivo.
            </p>
            <div className={styles.claimActions}>
              <Button variant="primary" loading={claiming} loadingLabel="Guardando…" onClick={() => void handleClaimDeviceSession()}>
                Guardar en mi cuenta
              </Button>
              <Button variant="secondary" disabled={claiming} onClick={() => setClaimCandidate(null)}>
                Ahora no
              </Button>
            </div>
          </section>
        ) : null}

        {showFirstWelcome ? (
          <>
            <div>
              <h1 className={styles.welcomeTitle}>Descubre conexiones</h1>
              <p className={styles.welcomeLead}>
                Explora cuatro perspectivas y reconoce posibilidades que quieras llevar a la práctica.
              </p>
            </div>
            <div className={styles.heroRings}>
              <IkigaiRings size="hero" />
            </div>
            <ul className={styles.legend}>
              {RING_LEGEND.map((row) => (
                <li key={row.key} className={styles.legendItem}>
                  <span className={`${styles.legendDot} ${row.className}`} aria-hidden />
                  <span>{IKIGAI_FIELD_LABELS[row.key]}</span>
                </li>
              ))}
            </ul>
            <Button variant="primary" size="lg" block loading={busy} loadingLabel="Empezando…" onClick={() => void startNew()}>
              Empezar exploración
            </Button>
            <p className={styles.privacy}>Tu avance queda guardado y tus respuestas no se publican.</p>
          </>
        ) : null}

        {showRecurrent && primary ? (
          <div className={`${styles.layout}${hasHistory ? ` ${styles.layoutWithHistory}` : ''}`}>
            <div className={styles.primaryCol}>
              <header className={styles.recurrentHead}>
                <div>
                  <h1 className={styles.recurrentTitle}>Tu IKIGAI</h1>
                </div>
                <IkigaiRings size="compact" className={styles.compactRings} />
                <p className={styles.recurrentLead}>
                  {isOpenIkigaiStatus(primary.status)
                    ? 'Retoma tu exploración donde la dejaste.'
                    : 'Retoma lo que empezaste o consulta tus exploraciones guardadas.'}
                </p>
              </header>
              {renderPrimaryCard(primary, isMember ? 'Guardada en tu cuenta' : 'Guardada en este navegador')}
              <button
                type="button"
                className={styles.secondaryAction}
                disabled={busy}
                onClick={() => requestStartAnother()}
              >
                Empezar otra exploración
                <ChevronRight size={16} aria-hidden />
              </button>
              <p className={styles.privacy}>Tu avance queda guardado y tus respuestas no se publican.</p>
            </div>
            {renderHistory()}
          </div>
        ) : null}
      </div>

      <BottomSheet
        open={replaceOpen}
        onOpenChange={setReplaceOpen}
        title="¿Empezar otra exploración?"
        description="En este navegador solo queda guardada una exploración anónima a la vez. Si empiezas otra, la anterior dejará de ser la predeterminada en este dispositivo."
        actions={
          <>
            <Button
              variant="primary"
              size="lg"
              loading={busy}
              loadingLabel="Empezando…"
              onClick={() => {
                setReplaceOpen(false);
                void startNew();
              }}
            >
              Empezar otra exploración
            </Button>
            <Button variant="secondary" onClick={() => setReplaceOpen(false)}>
              Conservar la actual
            </Button>
          </>
        }
      />
    </IkigaiShell>
  );
}