'use client';

import { useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError } from '@/lib/journey-api';
import { designSaveError } from '@/lib/design-flow';
import { patchDesign, type DesignStrategy, type DesignView, type Template, type WorkPattern } from '@/lib/intervention-api';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption, ChoiceSummary, ChoiceToggle } from '@/components/ui/ChoiceControl';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { MkIcon, templateIconConcept } from '@/components/ui/MkIcon';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { DesignStepContext } from './DesignStepContext';

type Props = { design: DesignView; onSaved: (view: DesignView) => void };

export function StepStrategy({ design, onSaved }: Props) {
  const { context, recommendations } = design;
  const current = design.strategy;
  const [phase, setPhase] = useState<'choose' | 'configure'>(current ? 'configure' : 'choose');
  const [choice, setChoice] = useState<{ kind: 'CATALOG'; templateId: string } | { kind: 'OWN'; pattern: WorkPattern } | null>(
    current ? (current.kind === 'CATALOG' ? { kind: 'CATALOG', templateId: current.templateId } : { kind: 'OWN', pattern: current.pattern }) : null,
  );
  const [showCatalog, setShowCatalog] = useState(false);
  const [editFocus, setEditFocus] = useState(false);
  const [editStage, setEditStage] = useState(false);
  const [showOwn, setShowOwn] = useState(
    current?.kind === 'OWN' || (recommendations.basis !== 'PERSONAL' && context.catalog.length === 0),
  );
  const [focusText, setFocusText] = useState(current?.kind === 'CATALOG' ? current.focusText ?? '' : '');
  const [stageDefinition, setStageDefinition] = useState(current?.kind === 'CATALOG' ? current.stageDefinition ?? '' : '');
  const [ownTitle, setOwnTitle] = useState(current?.kind === 'OWN' ? current.title : '');
  const [approach, setApproach] = useState(current?.kind === 'OWN' ? current.approach ?? '' : '');
  const [conflict, setConflict] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const template = choice?.kind === 'CATALOG' ? context.catalog.find((row) => row.id === choice.templateId) ?? null : null;

  const strategyDirty = (() => {
    if (!choice || busy) return false;
    if (!current) return true;
    if (choice.kind === 'CATALOG') {
      return (
        current.kind !== 'CATALOG'
        || choice.templateId !== current.templateId
        || focusText.trim() !== (current.focusText ?? '').trim()
        || stageDefinition.trim() !== (current.stageDefinition ?? '').trim()
      );
    }
    return (
      current.kind !== 'OWN'
      || choice.pattern !== current.pattern
      || ownTitle.trim() !== current.title.trim()
      || approach.trim() !== (current.approach ?? '').trim()
    );
  })();
  useLeaveGuard(strategyDirty);

  function chooseTemplate(next: Template) {
    setChoice({ kind: 'CATALOG', templateId: next.id });
    setConflict(null);
    setEditFocus(false);
    setEditStage(false);
    if (next.focusPrompt && !focusText.trim()) setFocusText(design.change.text.slice(0, 140));
    if (next.stagePrompt && !stageDefinition.trim() && design.result.mode === 'RESULT') setStageDefinition(design.result.criterion ?? '');
  }

  function openChoose() {
    setPhase('choose');
    setShowCatalog(false);
    setShowOwn(false);
    setEditFocus(false);
    setEditStage(false);
  }

  function choosePattern(pattern: WorkPattern) {
    setChoice({ kind: 'OWN', pattern });
    setShowOwn(true);
    setConflict(null);
  }

  async function save(resolution?: 'KEEP' | 'REPLACE' | 'ADD') {
    const token = getAccessToken();
    if (!token || !choice) return;
    if (template?.focusPrompt && !focusText.trim()) {
      setError(template.focusPrompt);
      return;
    }
    if (template?.stagePrompt && !stageDefinition.trim()) {
      setError(template.stagePrompt);
      return;
    }
    const strategy: DesignStrategy = choice.kind === 'CATALOG'
      ? { kind: 'CATALOG', templateId: choice.templateId, focusText: focusText.trim() || null, stageDefinition: stageDefinition.trim() || null }
      : { kind: 'OWN', pattern: choice.pattern, title: ownTitle.trim(), approach: approach.trim() || null };
    setBusy(true);
    setError(null);
    setSaveFailed(false);
    try {
      onSaved(await patchDesign(token, design.territory, design.planId, { section: 'strategy', strategy, ...(resolution ? { actionsResolution: resolution } : {}) }));
    } catch (err) {
      if (err instanceof JourneyApiError && err.code === 'ACTIONS_EDITED') {
        setConflict(design.actions.length);
      } else {
        setSaveFailed(true);
        setError(designSaveError(err, 'No se pudo guardar la estrategia.'));
        window.requestAnimationFrame(() => document.getElementById('design-save-error')?.focus());
      }
    } finally {
      setBusy(false);
    }
  }

  const groups = context.goals
    .map((goal) => ({ goal, templates: context.catalog.filter((row) => row.goal === goal.id) }))
    .filter((row) => row.templates.length);

  function selectedTitle(): string {
    if (!choice) return '';
    if (choice.kind === 'CATALOG') {
      return context.catalog.find((row) => row.id === choice.templateId)?.title ?? 'Estrategia del catálogo';
    }
    const pattern = context.patterns.find((row) => row.id === choice.pattern);
    return ownTitle.trim() || pattern?.label || 'Tu estrategia';
  }

  function selectedLine(): string {
    if (!choice) return '';
    if (choice.kind === 'CATALOG') {
      return context.catalog.find((row) => row.id === choice.templateId)?.action ?? '';
    }
    const pattern = context.patterns.find((row) => row.id === choice.pattern);
    return approach.trim() || pattern?.description || '';
  }

  const configureFields = phase === 'configure' ? (
    <>
      {template?.focusPrompt ? (
        focusText.trim() && !editFocus ? (
          <p className="mk-ds-help">
            {focusText}{' '}
            <Button variant="ghost" onClick={() => setEditFocus(true)}>Ajustar foco</Button>
          </p>
        ) : (
          <TextField
            label={template.focusPrompt}
            hint="Viene de tu cambio. Ajústalo si quieres."
            maxLength={140}
            value={focusText}
            onChange={(event) => setFocusText(event.target.value)}
          />
        )
      ) : null}
      {template?.stagePrompt ? (
        stageDefinition.trim() && !editStage ? (
          <p className="mk-ds-help">
            {stageDefinition}{' '}
            <Button variant="ghost" onClick={() => setEditStage(true)}>Ajustar etapa</Button>
          </p>
        ) : (
          <TextAreaField
            label={template.stagePrompt}
            hint={design.result.mode === 'RESULT' ? 'Viene de cómo reconocerás el resultado.' : undefined}
            rows={2}
            maxLength={500}
            value={stageDefinition}
            onChange={(event) => setStageDefinition(event.target.value)}
          />
        )
      ) : null}
      {choice?.kind === 'OWN' ? (
        <>
          <TextField label="Nombre de tu estrategia (opcional)" maxLength={120} value={ownTitle} onChange={(event) => setOwnTitle(event.target.value)} />
          <TextAreaField label="¿Por qué crees que te va a servir? (opcional)" rows={2} maxLength={500} value={approach} onChange={(event) => setApproach(event.target.value)} />
        </>
      ) : null}
      {template?.notes.length ? template.notes.map((note) => <p key={note} className="mk-ds-help">{note}</p>) : null}
    </>
  ) : null;

  const recommendedTemplateIds = new Set(
    recommendations.basis === 'PERSONAL'
      ? recommendations.items
          .filter((row): row is Extract<typeof row, { kind: 'CATALOG' }> => row.kind === 'CATALOG')
          .map((row) => row.templateId)
      : [],
  );
  const recommendedPatternIds = new Set(
    recommendations.basis === 'PERSONAL'
      ? recommendations.items
          .filter((row): row is Extract<typeof row, { kind: 'OWN' }> => row.kind === 'OWN')
          .map((row) => row.pattern)
      : [],
  );
  const dedupedGroups = groups
    .map(({ goal, templates }) => ({
      goal,
      templates: templates.filter((item) => !recommendedTemplateIds.has(item.id)),
    }))
    .filter((entry) => entry.templates.length > 0);
  const dedupedPatterns = context.patterns.filter((p) => !recommendedPatternIds.has(p.id));
  const needsConfigureStep = Boolean(
    choice?.kind === 'OWN' || template?.focusPrompt || template?.stagePrompt,
  );

  return (
    <div className="mk-ds-proposal">
      <div>
        <h2 className="mk-ds-question">
          {phase === 'choose'
            ? 'Elige cómo empezar'
            : template?.focusPrompt || template?.stagePrompt || 'Ajusta tu enfoque'}
        </h2>
        <p className="mk-ds-help">
          {phase === 'choose'
            ? 'Escoge un enfoque práctico para trabajar este cambio según tu realidad.'
            : 'Personaliza estos datos antes de definir tus acciones.'}
        </p>
      </div>

      <DesignStepContext design={design} showResult />

      {phase === 'choose' ? (
        <>
          {recommendations.basis === 'PERSONAL' ? (
            <section className="mk-dp-group" aria-label="Una forma de empezar">
              <p className="mk-dp-legend" style={{ margin: '0 0 4px' }}>Una forma de empezar</p>
              {recommendations.items.map((row) => {
                if (row.kind === 'OWN') {
                  const pattern = context.patterns.find((item) => item.id === row.pattern)!;
                  const selected = choice?.kind === 'OWN' && choice.pattern === row.pattern;
                  return (
                    <ChoiceToggle
                      key={row.pattern}
                      icon={<MkIcon concept="tool.estrategia" size={18} />}
                      title={pattern.label}
                      description={pattern.description}
                      selected={selected}
                      onSelect={() => choosePattern(row.pattern)}
                    >
                      {row.reasons.length ? row.reasons.map((reason) => <span key={reason} className="mk-m-muted">{reason}</span>) : null}
                    </ChoiceToggle>
                  );
                }
                const item = context.catalog.find((t) => t.id === row.templateId);
                return item ? (
                  <ChoiceToggle
                    key={row.templateId}
                    icon={<MkIcon concept={templateIconConcept(item.id)} size={18} />}
                    title={item.title}
                    description={item.seeks}
                    selected={choice?.kind === 'CATALOG' && choice.templateId === item.id}
                    onSelect={() => chooseTemplate(item)}
                  >
                    <span className="mk-m-muted">Qué vas a hacer: {item.action}</span>
                    {row.reasons.length ? row.reasons.map((reason) => <span key={reason} className="mk-m-muted">{reason}</span>) : null}
                  </ChoiceToggle>
                ) : null;
              })}
            </section>
          ) : (
            <p className="mk-ds-help">
              Explora ideas que puedes adaptar a tu objetivo o diseña tu propio enfoque.
            </p>
          )}

          <div className="mk-dp-strategy__more">
            {dedupedGroups.length > 0 ? (
              <Button aria-expanded={showCatalog} onClick={() => setShowCatalog((value) => !value)}>
                {showCatalog
                  ? 'Ocultar otras ideas'
                  : recommendations.items.length > 0
                    ? 'Ver otras ideas'
                    : 'Explorar ideas'}
              </Button>
            ) : null}
            <Button aria-expanded={showOwn} onClick={() => setShowOwn((value) => !value)}>
              {showOwn ? 'Cerrar' : 'Diseñar mi propio enfoque'}
            </Button>
          </div>

          {showCatalog
            ? dedupedGroups.map(({ goal, templates }) => (
                <details key={goal.id} className="mk-mx-disclosure" open>
                  <summary>
                    <span>{goal.label}</span>
                  </summary>
                  <section className="mk-dp-group" aria-label={goal.label}>
                    {templates.map((item) => (
                      <ChoiceToggle
                        key={item.id}
                        icon={<MkIcon concept={templateIconConcept(item.id)} size={18} />}
                        title={item.title}
                        description={item.seeks}
                        selected={choice?.kind === 'CATALOG' && choice.templateId === item.id}
                        onSelect={() => chooseTemplate(item)}
                      >
                        <span className="mk-m-muted">Qué vas a hacer: {item.action}</span>
                      </ChoiceToggle>
                    ))}
                  </section>
                </details>
              ))
            : null}

          {showOwn ? (
            <details className="mk-mx-disclosure" open>
              <summary>
                <span>Tu propio enfoque</span>
              </summary>
              <section className="mk-dp-context" aria-labelledby="mk-dp-own">
                <h3 id="mk-dp-own" className="mk-dp-context__title">Tu propio enfoque</h3>
                <p id="mk-dp-own-how" className="mk-dp-legend">¿Cómo quieres trabajarlo?</p>
                <ChoiceGroup
                  name="own-pattern"
                  aria-labelledby="mk-dp-own-how"
                  value={choice?.kind === 'OWN' ? choice.pattern : null}
                  onValueChange={(value) => choosePattern(value as WorkPattern)}
                >
                  {(dedupedPatterns.length > 0 ? dedupedPatterns : context.patterns).map((pattern) => (
                    <ChoiceOption
                      key={pattern.id}
                      value={pattern.id}
                      icon={<MkIcon concept="tool.estrategia" size={18} />}
                      title={pattern.label}
                      description={pattern.description}
                    />
                  ))}
                </ChoiceGroup>
              </section>
            </details>
          ) : null}

        </>
      ) : (
        <>
          <section className="mk-dp-group" aria-label="Estrategia elegida">
            <ChoiceSummary
              icon={<MkIcon concept={choice?.kind === 'CATALOG' ? templateIconConcept(choice.templateId) : 'tool.estrategia'} size={18} />}
              title={selectedTitle()}
              description={selectedLine() || undefined}
            />
            <Button variant="ghost" onClick={openChoose}>
              Cambiar enfoque
            </Button>
          </section>
          {configureFields}
        </>
      )}

      {conflict != null ? (
        <section className="mk-m-callout" role="alertdialog" aria-labelledby="mk-dp-conflict">
          <p id="mk-dp-conflict"><strong>Ya ajustaste {conflict === 1 ? 'una acción' : `${conflict} acciones`}.</strong></p>
          <p className="mk-m-muted">No se borra nada si no lo pides.</p>
          <div className="mk-ds-actions mk-dp-stack">
            <Button variant="primary" block disabled={busy} onClick={() => void save('KEEP')}>Mantener mis acciones</Button>
            <Button block disabled={busy} onClick={() => void save('ADD')}>Sumar las sugeridas</Button>
            <Button block disabled={busy} onClick={() => void save('REPLACE')}>Reemplazarlas por las sugeridas</Button>
            <Button variant="ghost" block onClick={() => setConflict(null)}>Cancelar</Button>
          </div>
        </section>
      ) : null}

      {saveFailed && error ? <p id="design-save-error" className="mk-ds-error" role="alert" tabIndex={-1}>{error}</p> : error ? <p className="mk-ds-error" role="alert">{error}</p> : null}

      <div className="mk-ds-foot mk-ds-foot--after-content">
        {phase === 'choose' && !choice ? <p className="mk-ds-foot__hint">Elige una forma de empezar para continuar.</p> : null}
        {phase === 'choose' ? (
          <Button
            variant="primary"
            size="lg"
            block
            loading={busy}
            loadingLabel="Guardando…"
            disabled={!choice || conflict != null}
            onClick={() => {
              if (needsConfigureStep) {
                setPhase('configure');
              } else {
                void save();
              }
            }}
          >
            Continuar
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            block
            loading={busy}
            loadingLabel="Guardando…"
            disabled={!choice || conflict != null}
            onClick={() => void save()}
          >
            {saveFailed ? 'Reintentar' : 'Continuar'}
          </Button>
        )}
      </div>
    </div>
  );
}
