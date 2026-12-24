'use client';

import { useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { clearDirectionExploreHandoff, resolveDirectionExploreHandoff } from '@/lib/direction-explore-handoff';
import { designSaveError } from '@/lib/design-flow';
import { patchDesign, type DesignView, type ResultMode } from '@/lib/intervention-api';
import { HORIZON_OPTIONS, weeksLabel } from '@/lib/plan-design';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { MkIcon } from '@/components/ui/MkIcon';
import { DesignStepContext } from './DesignStepContext';
import styles from './StepResult.module.css';

type Props = { design: DesignView; onSaved: (view: DesignView) => void };

type ExploreHandoff = {
  trialDiscover?: string | null;
  trialObserve?: string | null;
};

type ModeDrafts = {
  RESULT: { sought: string; criterion: string; evidence: string };
  EXPLORATION: { sought: string; criterion: string };
};

export function StepResult({ design, onSaved }: Props) {
  const saved = design.result;
  const [mode, setMode] = useState<ResultMode | null>(saved.saved ? saved.mode : null);
  const [drafts, setDrafts] = useState<ModeDrafts>(() => ({
    RESULT: {
      sought: saved.mode === 'RESULT' ? (saved.soughtOutcome ?? '') : '',
      criterion: saved.mode === 'RESULT' ? (saved.criterion ?? '') : '',
      evidence: saved.mode === 'RESULT' ? (saved.evidenceHint ?? '') : '',
    },
    EXPLORATION: {
      sought: saved.mode === 'EXPLORATION' ? (saved.soughtOutcome ?? '') : '',
      criterion: saved.mode === 'EXPLORATION' ? (saved.criterion ?? '') : '',
    },
  }));
  const [horizon, setHorizon] = useState(saved.horizonWeeks);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: 'sought' | 'criterion'; text: string } | null>(null);
  const exploreHandoff = useRef<ExploreHandoff | null>(null);

  const activeSought = mode === 'EXPLORATION' ? drafts.EXPLORATION.sought : drafts.RESULT.sought;
  const activeCriterion = mode === 'EXPLORATION' ? drafts.EXPLORATION.criterion : drafts.RESULT.criterion;
  const activeEvidence = drafts.RESULT.evidence;

  const dirty =
    mode !== (saved.saved ? saved.mode : null)
    || activeSought.trim() !== (saved.soughtOutcome ?? '').trim()
    || activeCriterion.trim() !== (saved.criterion ?? '').trim()
    || (mode === 'RESULT' && activeEvidence.trim() !== (saved.evidenceHint ?? '').trim())
    || horizon !== saved.horizonWeeks;
  useLeaveGuard(dirty && !busy);

  useEffect(() => {
    if (saved.saved) return;
    let cancelled = false;
    const token = getAccessToken();
    if (!token) return;
    void resolveDirectionExploreHandoff(token, 'DESIGN').then((handoff) => {
      if (cancelled || !handoff?.trialDiscover?.trim()) return;
      exploreHandoff.current = {
        trialDiscover: handoff.trialDiscover,
        trialObserve: handoff.trialObserve,
      };
    });
    return () => { cancelled = true; };
  }, [saved.saved]);

  function applyExploreHandoff() {
    const handoff = exploreHandoff.current;
    if (!handoff?.trialDiscover?.trim()) return;
    setDrafts((prev) => ({
      ...prev,
      EXPLORATION: {
        sought: prev.EXPLORATION.sought || handoff.trialDiscover!.trim(),
        criterion: prev.EXPLORATION.criterion || handoff.trialObserve?.trim() || '',
      },
    }));
  }

  function choose(next: ResultMode) {
    if (next === mode) return;
    setMode(next);
    setFieldError(null);
    setError(null);
    setSaveFailed(false);
    if (next === 'EXPLORATION') applyExploreHandoff();
  }

  async function save() {
    const token = getAccessToken();
    if (!token || !mode) return;
    const exploring = mode === 'EXPLORATION';
    const sought = exploring ? drafts.EXPLORATION.sought : drafts.RESULT.sought;
    const criterion = exploring ? drafts.EXPLORATION.criterion : drafts.RESULT.criterion;
    if (!sought.trim()) {
      setFieldError({ field: 'sought', text: exploring ? 'Describe qué te gustaría explorar.' : 'Describe qué resultado te gustaría alcanzar en este ciclo.' });
      document.getElementById('design-sought')?.focus();
      return;
    }
    if (!criterion.trim()) {
      setFieldError({ field: 'criterion', text: exploring ? 'Escribe qué te gustaría aprender al terminar el ciclo.' : 'Explica cómo sabrás que alcanzaste ese resultado.' });
      document.getElementById('design-criterion')?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    setSaveFailed(false);
    setFieldError(null);
    try {
      const view = await patchDesign(token, design.territory, design.planId, {
        section: 'result',
        mode,
        soughtOutcome: sought.trim(),
        criterion: criterion.trim(),
        evidenceHint: exploring ? null : drafts.RESULT.evidence.trim() || null,
        horizonWeeks: horizon,
      });
      clearDirectionExploreHandoff();
      onSaved(view);
    } catch (err) {
      setSaveFailed(true);
      setError(designSaveError(err));
      window.requestAnimationFrame(() => document.getElementById('design-save-error')?.focus());
    } finally {
      setBusy(false);
    }
  }

  const fieldError_ = (field: 'sought' | 'criterion') => (fieldError?.field === field ? fieldError.text : undefined);
  const clearError = (field: 'sought' | 'criterion') => {
    if (fieldError?.field === field) setFieldError(null);
  };

  return (
    <div className="mk-ds-proposal mk-dp-result mk-ds-step2">
      <div className={`mk-dp-result__change-card ${styles.changeContext}`}>
        <p className={`mk-dp-result__change-kicker ${styles.changeKicker}`}>Tu cambio</p>
        <p className={`mk-dp-result__change-text ${styles.changeText}`}>{design.change.text}</p>
      </div>

      <header className="mk-ds-step2__intro">
        <h2 className="mk-ds-question">¿Qué quieres que sea distinto?</h2>
        <p className="mk-ds-help">Define un resultado concreto para reconocer tu avance, o prueba algo para aprender.</p>
      </header>

      <ChoiceGroup
        name="result-mode"
        aria-label="Resultado o exploración"
        value={mode}
        onValueChange={(value) => choose(value as ResultMode)}
      >
        <ChoiceOption
          value="RESULT"
          icon={<MkIcon concept="tool.resultado" size={18} />}
          title="Quiero lograr algo concreto"
          description="Define un resultado observable y cómo sabrás que ocurrió."
        />
        <ChoiceOption
          value="EXPLORATION"
          icon={<MkIcon concept="tool.aprendizaje" size={18} />}
          title="Quiero probar algo y aprender"
          description="Define qué quieres probar y qué observarás."
        />
      </ChoiceGroup>

      {mode === 'RESULT' ? (
        <div className="mk-dp-result__fields">
          <TextAreaField
            id="design-sought"
            label="¿Qué sería distinto al terminar?"
            error={fieldError_('sought')}
            rows={2}
            grow
            maxLength={500}
            value={drafts.RESULT.sought}
            onChange={(event) => {
              const value = event.target.value;
              setDrafts((prev) => ({ ...prev, RESULT: { ...prev.RESULT, sought: value } }));
              clearError('sought');
            }}
            placeholder="En pocas semanas. Si la meta es grande, el primer tramo."
          />
          <TextAreaField
            id="design-criterion"
            label="¿Cómo sabrás que ocurrió?"
            error={fieldError_('criterion')}
            rows={2}
            grow
            maxLength={500}
            value={drafts.RESULT.criterion}
            onChange={(event) => {
              const value = event.target.value;
              setDrafts((prev) => ({ ...prev, RESULT: { ...prev.RESULT, criterion: value } }));
              clearError('criterion');
            }}
            placeholder="Algo que puedas ver o contar."
          />
          <TextField
            label="Cómo podrías comprobarlo (opcional)"
            maxLength={500}
            value={drafts.RESULT.evidence}
            onChange={(event) => {
              const value = event.target.value;
              setDrafts((prev) => ({ ...prev, RESULT: { ...prev.RESULT, evidence: value } }));
            }}
            placeholder="Una foto, un mensaje, lo que te diga otra persona"
          />
          <p className="mk-ds-help">Completar las acciones no demuestra el resultado.</p>
        </div>
      ) : null}

      {mode === 'EXPLORATION' ? (
        <div className="mk-dp-result__fields">
          <TextAreaField
            id="design-sought"
            label="¿Qué quieres explorar?"
            error={fieldError_('sought')}
            rows={2}
            grow
            maxLength={500}
            value={drafts.EXPLORATION.sought}
            onChange={(event) => {
              const value = event.target.value;
              setDrafts((prev) => ({ ...prev, EXPLORATION: { ...prev.EXPLORATION, sought: value } }));
              clearError('sought');
            }}
            placeholder="Una pregunta concreta."
          />
          <TextAreaField
            id="design-criterion"
            label="¿Qué quieres aprender?"
            error={fieldError_('criterion')}
            rows={2}
            grow
            maxLength={500}
            value={drafts.EXPLORATION.criterion}
            onChange={(event) => {
              const value = event.target.value;
              setDrafts((prev) => ({ ...prev, EXPLORATION: { ...prev.EXPLORATION, criterion: value } }));
              clearError('criterion');
            }}
            placeholder="Qué te quedaría claro."
          />
          <p className="mk-ds-help">Al revisar anotas lo aprendido, no un resultado conseguido.</p>
        </div>
      ) : null}

      {mode ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
            ¿Cuándo lo revisas?
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="radiogroup" aria-label="¿Cuándo lo revisas?">
            {HORIZON_OPTIONS.map((weeks) => {
              const active = horizon === weeks;
              return (
                <button
                  key={weeks}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setHorizon(weeks)}
                  style={{
                    minHeight: 44,
                    padding: '8px 14px',
                    borderRadius: 12,
                    border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                    background: active ? 'rgba(221,184,120,0.16)' : '#14161a',
                    color: active ? '#f8e5bf' : '#f3f1ed',
                    font: 'inherit',
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {`En ${weeksLabel(weeks)}`}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <DesignStepContext design={design} omitChange />

      <div className={`mk-ds-foot mk-ds-foot--step1 mk-ds-foot--after-content ${styles.footReserve}`}>
        {saveFailed && error ? <p id="design-save-error" className="mk-ds-error" role="alert" tabIndex={-1}>{error}</p> : null}
        {!mode ? <p className="mk-ds-foot__hint">Elige cómo quieres avanzar.</p> : null}
        <Button variant="primary" size="lg" block loading={busy} loadingLabel="Guardando…" disabled={!mode} onClick={() => void save()}>
          {saveFailed ? 'Reintentar' : 'Continuar'}
        </Button>
      </div>
    </div>
  );
}
