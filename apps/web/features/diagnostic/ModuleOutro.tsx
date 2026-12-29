'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { apiDiagnosticState, type AuditCloseDto, type DiagnosticState } from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { continuePastModule, routeDiagnosticFromState, settleModuleOutro } from '@/lib/diagnostic-continue';
import { moduleDisplayTitle } from './section-copy';
import { questionnaireStageLabel, ProgressRail } from './ProgressRail';
import { knownTerritoryIdentity } from '@/components/ui/MkIcon';
import { PlayerStage } from './PlayerStage';
import { AuditCloseScreen } from './AuditCloseScreen';
import { QuestionnaireLoad } from './QuestionnaireLoad';
import read from './QuestionnaireRead.module.css';

export function ModuleOutro() {
  const router = useRouter();
  const params = useParams<{ moduleSlug: string }>();
  const { status, refresh } = useAuthSession();
  const slug = params.moduleSlug;
  const isAuditClose = slug === 'e-aud-s6';
  const [loading, setLoading] = useState(!isAuditClose);
  const [error, setError] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const [railReady, setRailReady] = useState(false);
  const [moduleTitle, setModuleTitle] = useState<string | null>(null);
  const [moduleOrder, setModuleOrder] = useState<number | null>(null);
  const [moduleTotal, setModuleTotal] = useState<number | null>(null);
  const [passIndex, setPassIndex] = useState<number | null>(null);
  const [passTotal, setPassTotal] = useState<number | null>(null);
  const [territoryLabel, setTerritoryLabel] = useState<string | null>(null);
  const [personalDepth, setPersonalDepth] = useState(false);
  const [auditClose, setAuditClose] = useState<AuditCloseDto | null>(null);
  const [revisitQuestionId, setRevisitQuestionId] = useState<string | null>(null);
  const started = useRef(false);

  async function goNext(state: DiagnosticState) {
    if (state.nextStep.type === 'diagnostic_complete') {
      await refresh({ force: true });
    }
    routeDiagnosticFromState(state, router);
  }

  async function handleContinue() {
    const token = getAccessToken();
    if (!token || !slug) return;
    setLoading(true);
    setError(null);
    try {
      const marked = await continuePastModule(token, slug);
      const next = await settleModuleOutro(token, marked);
      setPct(next.sessionState.completionPct);
      setModuleTitle(moduleDisplayTitle(next.sessionState.currentModuleSlug, next.sessionState.currentModuleTitle));
      setModuleOrder(next.sessionState.currentModuleOrder);
      setModuleTotal(next.sessionState.totalModules);
      setPassIndex(next.sessionState.passSettledCount ?? next.sessionState.passQuestionIndex ?? null);
      setPassTotal(next.sessionState.passQuestionCount ?? null);
      setRailReady(Boolean(next.sessionState.passQuestionCount));
      setTerritoryLabel(knownTerritoryIdentity(next.sessionState.focusTerritory ?? null)?.label ?? null);
      setPersonalDepth(Boolean(next.sessionState.personalDepth));
      await goNext(next);
    } catch {
      setError('No pudimos abrir el cuestionario. Inténtalo nuevamente.');
      setLoading(false);
    }
  }

  async function handleBack() {
    if (!revisitQuestionId) return;
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const state = await apiDiagnosticState(token, { at: revisitQuestionId });
      if (state.sessionState.currentModuleSlug) {
        router.replace(`/diagnostico/modulo/${state.sessionState.currentModuleSlug}/pregunta`);
      }
    } catch {
      setError('No pudimos volver. Revisa tu conexión e intenta de nuevo.');
      setLoading(false);
    }
  }

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (started.current) return;
    started.current = true;
    const token = getAccessToken();
    if (!token) return;

    if (isAuditClose) {
      apiDiagnosticState(token)
        .then((s) => {
          setPct(s.sessionState.completionPct);
          setModuleTitle(moduleDisplayTitle(s.sessionState.currentModuleSlug, s.sessionState.currentModuleTitle));
          setModuleOrder(s.sessionState.currentModuleOrder);
          setModuleTotal(s.sessionState.totalModules);
          setPassIndex(s.sessionState.passSettledCount ?? s.sessionState.passQuestionIndex ?? null);
          setPassTotal(s.sessionState.passQuestionCount ?? null);
          setRailReady(Boolean(s.sessionState.passQuestionCount));
          setTerritoryLabel(knownTerritoryIdentity(s.sessionState.focusTerritory ?? null)?.label ?? null);
          setPersonalDepth(Boolean(s.sessionState.personalDepth));
          if (s.nextStep.type === 'module_outro' && s.nextStep.data.auditClose) {
            setAuditClose(s.nextStep.data.auditClose);
            setRevisitQuestionId(s.nextStep.data.auditClose.revisitQuestionId);
          } else {
            setError('No pudimos mostrar el cierre del cuestionario.');
          }
          setLoading(false);
        })
        .catch(() => {
          setError('No pudimos cargar el cierre. Inténtalo nuevamente.');
          setLoading(false);
        });
      return;
    }

    if (token) {
      apiDiagnosticState(token)
        .then((s) => {
          setPct(s.sessionState.completionPct);
          setModuleTitle(moduleDisplayTitle(s.sessionState.currentModuleSlug, s.sessionState.currentModuleTitle));
          setModuleOrder(s.sessionState.currentModuleOrder);
          setModuleTotal(s.sessionState.totalModules);
          setPassIndex(s.sessionState.passSettledCount ?? s.sessionState.passQuestionIndex ?? null);
          setPassTotal(s.sessionState.passQuestionCount ?? null);
          setRailReady(Boolean(s.sessionState.passQuestionCount));
          setTerritoryLabel(knownTerritoryIdentity(s.sessionState.focusTerritory ?? null)?.label ?? null);
          setPersonalDepth(Boolean(s.sessionState.personalDepth));
        })
        .catch(() => {
          setError('No pudimos abrir el cuestionario. Inténtalo nuevamente.');
        });
    }
    void handleContinue();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, slug, isAuditClose]);

  return (
    <PlayerStage
      header={railReady ? (
        <ProgressRail
          pct={pct}
          moduleTitle={moduleTitle}
          moduleOrder={moduleTotal != null && moduleTotal > 1 ? moduleOrder : null}
          moduleTotal={moduleTotal != null && moduleTotal > 1 ? moduleTotal : null}
          passIndex={passIndex}
          passTotal={passTotal}
          contextLabel={territoryLabel ?? questionnaireStageLabel(slug, { personalDepth })}
          variant="outro"
          back={isAuditClose && revisitQuestionId ? { onClick: handleBack, disabled: loading } : null}
        />
      ) : null}
      primary={{
        label: loading ? 'Cargando…' : 'Continuar',
        onClick: handleContinue,
        disabled: loading || (isAuditClose && !auditClose),
      }}
    >
      {error ? (
        <p className={read.error} role="alert">{error}</p>
      ) : isAuditClose && auditClose ? (
        <AuditCloseScreen close={auditClose} />
      ) : !isAuditClose ? (
        <QuestionnaireLoad label="Guardamos este módulo. Continuando…" />
      ) : (
        <QuestionnaireLoad />
      )}
    </PlayerStage>
  );
}
