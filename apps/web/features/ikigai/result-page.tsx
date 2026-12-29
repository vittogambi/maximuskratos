'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ResultView } from '@/features/ikigai/result-view';
import { IkigaiShell, trackStops } from '@/features/ikigai/shell';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { ikigaiExitHref } from '@/lib/ikigai-ui/nav';
import {
  IkigaiApiError,
  ikigaiApi,
  type ExperimentContext,
  type IkigaiDefinition,
  type IkigaiNextExperiment,
  type IkigaiResult,
} from '@/lib/ikigai-api';
import { readStoredSession } from '@/lib/ikigai-ui/storage';

export function ResultPage({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [result, setResult] = useState<IkigaiResult | null>(null);
  const [experiment, setExperiment] = useState<ExperimentContext>({ state: 'NONE' });
  const [draftVersion, setDraftVersion] = useState(0);
  const [definitionSha, setDefinitionSha] = useState('');
  const [revision, setRevision] = useState(1);
  const [sessionOwned, setSessionOwned] = useState(false);
  const [definition, setDefinition] = useState<IkigaiDefinition | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stored = readStoredSession();
    const memberToken = getAccessToken();
    if (stored && stored.sessionId === sessionId) {
      setToken(stored.token);
      setAuthChecked(true);
      return;
    }
    if (memberToken) {
      setToken(null);
      setAuthChecked(true);
      return;
    }
    router.replace('/ikigai/empezar');
  }, [router, sessionId]);

  const load = useCallback(async () => {
    if (!authChecked) return;
    try {
      const [sessionRes, resultRes] = await Promise.all([
        ikigaiApi.getSession(sessionId, token),
        ikigaiApi.result(sessionId, token),
      ]);
      setAccessDenied(false);
      setDefinition(sessionRes.definition);
      setSessionOwned(Boolean(sessionRes.session.owned));
      setResult(resultRes.result);
      setExperiment(resultRes.experiment);
      setDraftVersion(sessionRes.session.draftVersion);
      setDefinitionSha(resultRes.definitionSha256);
      setRevision(resultRes.revision);
    } catch (err) {
      if (err instanceof IkigaiApiError && (err.status === 403 || err.status === 404)) {
        setAccessDenied(true);
        return;
      }
      router.replace(`/ikigai/s/${sessionId}`);
    }
  }, [authChecked, router, sessionId, token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onReopen() {
    if (!authChecked) return;
    try {
      await ikigaiApi.reopen(sessionId, token, { draftVersion, definitionSha256: definitionSha });
      router.push(`/ikigai/s/${sessionId}`);
    } catch (err) {
      setError(err instanceof IkigaiApiError ? err.message : 'No pudimos reabrir el mapa.');
    }
  }

  async function onSaveExperiment(body: Omit<IkigaiNextExperiment, 'savedAt'>) {
    if (!authChecked) return;
    setBusy(true);
    setError(null);
    try {
      const res = await ikigaiApi.nextExperiment(sessionId, token, {
        ...body,
        draftVersion,
        definitionSha256: definitionSha,
      });
      setDraftVersion(res.draftVersion);
      setExperiment({ state: 'CURRENT', experiment: res.nextExperiment });
    } catch (err) {
      setError(err instanceof IkigaiApiError ? err.message : 'No pudimos guardar el experimento.');
      throw err;
    } finally {
      setBusy(false);
    }
  }

  const exitHref = typeof window !== 'undefined' ? ikigaiExitHref() : '/ikigai';

  if (accessDenied) {
    return (
      <IkigaiShell
        moment="Síntesis"
        onExit={() => router.push(ikigaiExitHref())}
        actions={
          <Button variant="primary" size="lg" block onClick={() => router.push(ikigaiExitHref())}>
            Volver a mis exploraciones
          </Button>
        }
      >
        <p className="ik-hint" role="alert">
          No puedes consultar esta exploración desde esta cuenta.
        </p>
      </IkigaiShell>
    );
  }

  if (!result || !definition) {
    return (
      <IkigaiShell moment="Síntesis" stops={trackStops(6)} onExit={() => router.push(exitHref)}>
        <p className="ik-hint">Cargando tu síntesis…</p>
      </IkigaiShell>
    );
  }

  return (
    <IkigaiShell moment="Síntesis" stops={trackStops(6)} onExit={() => router.push(exitHref)}>
      <ResultView
        sessionId={sessionId}
        result={result}
        revision={revision}
        definition={definition}
        experiment={experiment}
        sessionOwned={sessionOwned}
        persisted
        onReopen={() => void onReopen()}
        onSaveExperiment={onSaveExperiment}
        busy={busy}
        error={error}
      />
    </IkigaiShell>
  );
}
