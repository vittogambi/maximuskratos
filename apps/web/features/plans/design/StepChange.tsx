'use client';

import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  clearDesignResume,
  readDesignResume,
  writeDesignResume,
} from '@/lib/design-resume';
import {
  dismissDirectionExploreHandoff,
  isDirectionExploreHandoffDismissed,
  readDirectionExploreHandoff,
  resolveDirectionExploreHandoff,
  type DirectionExploreHandoff,
} from '@/lib/direction-explore-handoff';
import { designSaveError, territoryLabel } from '@/lib/design-flow';
import {
  createDesign,
  newCommandKey,
  patchDesign,
  type DesignContext,
  type DesignView,
  type Reading,
} from '@/lib/intervention-api';
import {
  changeFieldPlaceholder,
  changePhraseExamples,
  exploreTerritoryAction,
  exploreTerritoryHelp,
  LINK_OPTIONS,
  type ChangePhraseExample,
} from '@/lib/plan-design';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { SelectField, TextAreaField } from '@/components/ui/Field';
import { MkIcon, goalIconConcept, territoryIconConcept } from '@/components/ui/MkIcon';
import styles from './StepChange.module.css';
import chrome from './DesignStepChrome.module.css';

type Props = {
  territory: string;
  context: DesignContext;
  design: DesignView | null;
  onSaved: (view: DesignView, meta?: { advance?: boolean; leaveTo?: string }) => void;
};

function isOriented(reading: Reading): boolean {
  return reading.recognition === 'REPRESENTS' || reading.recognition === 'PARTIAL';
}

function answerLine(declared: string): string {
  const scale = declared.match(/marcaste (\d) de 5/);
  const answer = declared.match(/respondiste «([^»]+)»/);
  if (scale) return `Marcaste ${scale[1]} de 5.`;
  if (answer) return `Respondiste ${answer[1].toLowerCase()}.`;
  return declared;
}

export function StepChange({ territory, context, design, onSaved }: Props) {
  const router = useRouter();
  const label = territoryLabel(context.territory);
  const [change, setChange] = useState(design?.change.text ?? '');
  const [why, setWhy] = useState(design?.change.why ?? '');
  const [goal, setGoal] = useState<string | null>(design?.change.goal ?? null);
  const [readingIds, setReadingIds] = useState<string[]>(design?.change.contextReadingIds ?? []);
  const [linked, setLinked] = useState(Boolean(design?.change.purposeRevisionId));
  const [linkKind, setLinkKind] = useState(design?.change.linkKind ?? '');
  const [whyOpen, setWhyOpen] = useState(Boolean(design?.change.why));
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [answersOpen, setAnswersOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [fromExploration, setFromExploration] = useState(false);
  const [ikigaiHandoff, setIkigaiHandoff] = useState<DirectionExploreHandoff | null>(null);
  const [usedIkigai, setUsedIkigai] = useState(false);
  const keyRef = useRef<string | null>(null);
  const changeRef = useRef<HTMLTextAreaElement>(null);
  const savedText = design?.change.text ?? '';
  const savedWhy = design?.change.why ?? '';
  const dirty = change.trim() !== savedText.trim() || why.trim() !== savedWhy.trim();
  useLeaveGuard(dirty);

  const phraseExamples = changePhraseExamples(context.territory, goal);
  const written = change.trim();
  const visibleExamples = phraseExamples.filter((row) => row.phrase.trim() !== written);
  const placeholder = changeFieldPlaceholder(context.territory, goal);
  const goalLabel = goal ? context.goals.find((row) => row.id === goal)?.label ?? null : null;
  const hasChangeText = Boolean(change.trim());
  const exploreAction = exploreTerritoryAction(context.territory);
  const exploreHelp = exploreTerritoryHelp(context.territory);
  const orientedReadings = context.readings.filter(isOriented);
  const consultReadings = context.readings;
  const activePlans = context.priorPlans.filter((row) => row.stage === 'ACTIVE' || row.stage === 'MAINTENANCE');
  const direction = context.direction;

  useEffect(() => {
    if (design) return;
    const resume = readDesignResume();
    if (resume?.territory === territory) {
      if (resume.change) setChange((current) => current || resume.change);
      if (resume.why) {
        setWhy((current) => current || resume.why);
        setWhyOpen(true);
      }
      if (resume.goal) setGoal((current) => current || resume.goal);
    }
    let cancelled = false;
    const token = getAccessToken();
    if (!token) return;
    void resolveDirectionExploreHandoff(token, 'DESIGN').then((handoff) => {
      if (cancelled || !handoff) return;
      if (handoff.sourceKind === 'IKIGAI') {
        setIkigaiHandoff(handoff);
        return;
      }
      const brought = handoff.trialWhat?.trim() || '';
      if (brought) {
        setChange((current) => current || brought);
        setFromExploration(true);
      }
    });
    return () => { cancelled = true; };
  }, [design, territory]);

  function snapshotResume(planId: string | null) {
    writeDesignResume({
      planId,
      territory: context.territory,
      paso: 1,
      goal,
      change,
      why,
    });
  }

  function focusChangeField() {
    requestAnimationFrame(() => changeRef.current?.focus());
  }

  function applyExample(row: ChangePhraseExample) {
    setGoal(row.goalId);
    setError(null);
    if (!change.trim()) {
      setChange(row.phrase);
      setExamplesOpen(false);
      focusChangeField();
    }
  }

  function applyReading(reading: Reading) {
    if (!goal) setGoal(reading.goal);
    if (!change.trim()) {
      setChange(reading.interpretation.slice(0, 180));
      focusChangeField();
    }
    if (isOriented(reading) && !readingIds.includes(reading.id)) {
      setReadingIds((ids) => [...ids, reading.id]);
    }
  }

  async function persist(): Promise<DesignView | null> {
    const token = getAccessToken();
    if (!token) return null;
    if (!change.trim()) {
      setError('Escribe qué te gustaría cambiar.');
      return null;
    }
    const body = {
      change: change.trim(),
      why: why.trim() || null,
      goal,
      contextReadingIds: readingIds,
      purposeRevisionId: linked && direction?.purposeRevisionId ? (design?.change.purposeRevisionId ?? direction.purposeRevisionId) : null,
      linkKind: linked && linkKind ? linkKind : null,
    };
    setBusy(true);
    setError(null);
    setSaveFailed(false);
    try {
      if (design) {
        return await patchDesign(token, territory, design.planId, { section: 'change', ...body });
      }
      keyRef.current = keyRef.current ?? newCommandKey('design');
      const activeHandoff = isDirectionExploreHandoffDismissed() ? null : readDirectionExploreHandoff('DESIGN');
      const attachOrigin = Boolean(
        activeHandoff?.origin
        && (activeHandoff.sourceKind !== 'IKIGAI' || usedIkigai),
      );
      return await createDesign(token, territory, {
        ...body,
        commandKey: keyRef.current,
        ...(attachOrigin && activeHandoff?.origin ? { origin: activeHandoff.origin } : {}),
      });
    } catch (err) {
      setSaveFailed(true);
      setError(designSaveError(err));
      window.requestAnimationFrame(() => document.getElementById('design-save-error')?.focus());
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const view = await persist();
    if (!view) return;
    clearDesignResume();
    onSaved(view, { advance: true });
  }

  async function saveAndExplore() {
    snapshotResume(design?.planId ?? null);
    const leaveTo = `/ambito/${context.territory}?fase=descubre`;
    if (!change.trim()) {
      setExploreOpen(false);
      router.push(leaveTo);
      return;
    }
    const view = await persist();
    if (!view) return;
    snapshotResume(view.planId);
    setExploreOpen(false);
    onSaved(view, { advance: false, leaveTo });
  }

  const showUnclearHelp = !hasChangeText && !context.hasAnswers;
  const showAnswersHelp = !hasChangeText && consultReadings.length > 0;

  return (
    <div className={`mk-ds-proposal mk-ds-step1 ${styles.step}`}>
      <div className={`mk-ds-step1__body ${styles.body}`}>
        <Button
          variant="ghost"
          className={styles.selector}
          aria-haspopup="dialog"
          aria-expanded={focusOpen}
          aria-label={`Ámbito ${label}${goalLabel ? `, ${goalLabel}` : ''}. Cambiar enfoque`}
          onClick={() => setFocusOpen(true)}
        >
          <span className={styles.selectorIcon} aria-hidden="true">
            <MkIcon concept={goal ? goalIconConcept(goal, context.territory) : territoryIconConcept(context.territory)} size={18} />
          </span>
          <span className={styles.selectorText}>
            <span className={styles.selectorTitle}>{label}</span>
            <span className={styles.selectorGoal}>{goalLabel ?? 'Elige el enfoque'}</span>
          </span>
          <ChevronDown size={18} className={styles.selectorChev} aria-hidden="true" />
        </Button>

        <header className={`mk-ds-step1__intro ${styles.intro} ${chrome.intro}`}>
          <h2 id="design-change-question" className={`mk-ds-question ${styles.question} ${chrome.question}`}>¿Qué quieres cambiar?</h2>
          <p className={`mk-ds-help ${styles.support} ${chrome.support}`}>
            Describe una situación concreta que quieras cambiar.
          </p>
        </header>

        {ikigaiHandoff && (ikigaiHandoff.sourceExcerpt?.trim() || ikigaiHandoff.statement.trim()) ? (
          <aside className={styles.ikigaiOrigin} aria-label="Desde mi IKIGAI">
            <p className={styles.ikigaiEyebrow}>Desde mi IKIGAI</p>
            <p className={styles.ikigaiQuote}>«{(ikigaiHandoff.sourceExcerpt || ikigaiHandoff.statement).trim()}»</p>
            <p className={styles.note}>Puedes usarla como inspiración. No se convierte sola en una acción.</p>
            {!change.trim() ? (
              <Button
                onClick={() => {
                  const text = (ikigaiHandoff.sourceExcerpt || ikigaiHandoff.statement).trim().slice(0, 180);
                  setChange(text);
                  setUsedIkigai(true);
                  setFromExploration(true);
                  focusChangeField();
                }}
              >
                Usar como punto de partida
              </Button>
            ) : null}
            {ikigaiHandoff.trialWhat?.trim() ? (
              <div className={styles.ikigaiExperiment}>
                <p className={styles.note}>Experimento vigente: {ikigaiHandoff.trialWhat.trim()}</p>
                {ikigaiHandoff.trialDiscover?.trim() ? (
                  <p className={styles.note}>Foco: {ikigaiHandoff.trialDiscover.trim()}</p>
                ) : null}
                {ikigaiHandoff.trialObserve?.trim() ? (
                  <p className={styles.note}>Señal: {ikigaiHandoff.trialObserve.trim()}</p>
                ) : null}
                {!change.trim() ? (
                  <Button
                    onClick={() => {
                      setChange(ikigaiHandoff.trialWhat!.trim().slice(0, 180));
                      setUsedIkigai(true);
                      setFromExploration(true);
                      focusChangeField();
                    }}
                  >
                    Usar la acción del experimento
                  </Button>
                ) : null}
              </div>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => {
                dismissDirectionExploreHandoff();
                setIkigaiHandoff(null);
                setUsedIkigai(false);
              }}
            >
              Descartar esta referencia
            </Button>
          </aside>
        ) : null}

        <div className={`mk-ds-field ${styles.field}`}>
          <TextAreaField
            ref={changeRef}
            id="design-change"
            label="El cambio que buscas"
            hideLabel
            error={error === 'Escribe qué te gustaría cambiar.' ? error : undefined}
            aria-describedby={fromExploration && change.trim() ? 'design-change-explore' : undefined}
            rows={4}
            grow
            value={change}
            maxLength={180}
            placeholder={placeholder}
            onChange={(event) => {
              setChange(event.target.value);
              if (error === 'Escribe qué te gustaría cambiar.') setError(null);
            }}
          />
          {fromExploration && change.trim() ? (
            <p id="design-change-explore" className={`mk-ds-help ${styles.note}`}>
              {usedIkigai ? 'Desde mi IKIGAI. Puedes editarlo.' : 'Viene de tu exploración. Puedes editarlo.'}
            </p>
          ) : null}
        </div>

        {visibleExamples.length ? (
          <div className={styles.inspire}>
            <Button
              variant="ghost"
              className={styles.inspireToggle}
              aria-expanded={examplesOpen}
              data-open={examplesOpen ? 'true' : 'false'}
              onClick={() => setExamplesOpen((open) => !open)}
            >
              <MkIcon concept="tool.idea" size={16} />
              Necesito inspiración
              <ChevronDown size={16} className={styles.inspireChev} aria-hidden="true" />
            </Button>
            {examplesOpen ? (
              <div className="mk-ds-step1-examples-panel" role="region" aria-label="Ejemplos de cambio">
                <ul className={styles.inspireList}>
                  {visibleExamples.map((row) => (
                    <li key={row.goalId}>
                      <Button
                        className={styles.inspireItem}
                        aria-label={hasChangeText ? `Ver ejemplo: ${row.phrase}` : `Usar: ${row.phrase}`}
                        onClick={() => applyExample(row)}
                      >
                        {row.phrase}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {why.trim() || whyOpen ? (
          <TextAreaField
            id="design-why"
            label="¿Por qué es importante para mí?"
            hint="Opcional"
            rows={2}
            grow
            value={why}
            maxLength={1000}
            onChange={(event) => setWhy(event.target.value)}
          />
        ) : (
          <Button variant="ghost" className={styles.whyToggle} onClick={() => setWhyOpen(true)}>
            <span className={styles.whyLabel}>
              <Plus size={16} aria-hidden="true" />
              ¿Por qué es importante para mí?
            </span>
            <span className={styles.whyOptional}>Opcional</span>
          </Button>
        )}

        {showUnclearHelp ? (
          <details className={`${styles.fold} ${chrome.fold}`}>
            <summary className={chrome.foldTitle}>¿Todavía no tienes claro qué cambiar?</summary>
            <div className={`${styles.foldBody} ${chrome.foldBody}`}>
              <p className={styles.helpBody}>{exploreHelp}</p>
              <Button variant="ghost" className={styles.helpAction} onClick={() => setExploreOpen(true)}>
                {exploreAction}
                <ChevronRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </details>
        ) : null}

        {showAnswersHelp ? (
          <details className={`${styles.fold} ${chrome.fold}`} open={answersOpen || undefined} onToggle={(event) => setAnswersOpen((event.target as HTMLDetailsElement).open)}>
            <summary className={chrome.foldTitle}>
              {orientedReadings.length ? 'Usar una lectura como inspiración' : 'Consultar lo que ya respondí'}
            </summary>
            <div className={`${styles.foldBody} ${chrome.foldBody}`}>
              {orientedReadings.length ? (
                <p className="mk-m-muted">Solo entra al plan si la eliges. No sustituye un texto que ya escribiste.</p>
              ) : null}
              {consultReadings.map((reading) => (
                <article key={reading.id} className={styles.reading}>
                  <p className={styles.readingClaim}>{reading.interpretation}</p>
                  <p className={styles.readingFact}>{reading.declared.map(answerLine).join(' ')}</p>
                  {isOriented(reading) ? (
                    <Button onClick={() => applyReading(reading)}>Usar como punto de partida</Button>
                  ) : null}
                </article>
              ))}
            </div>
          </details>
        ) : null}

        {direction && !hasChangeText ? (
          <details className={`${styles.fold} ${chrome.fold}`}>
            <summary className={chrome.foldTitle}>Tu dirección personal{linked ? ', vinculada' : ''}</summary>
            <div className={`${styles.foldBody} ${chrome.foldBody}`}>
              {direction.statement ? <p>{direction.statement}</p> : null}
              {direction.desiredChange ? <p className="mk-m-muted">{direction.desiredChange}</p> : null}
              {direction.desiredChange && !change.trim() ? (
                <Button onClick={() => setChange(direction.desiredChange ?? '')}>Partir de este cambio</Button>
              ) : null}
              <CheckboxField checked={linked} onCheckedChange={setLinked} label="Vincular este plan a mi dirección" />
              {linked ? (
                <SelectField label="¿Cómo se conecta este cambio con tu dirección? (opcional)" value={linkKind} onChange={(event) => setLinkKind(event.target.value)}>
                  <option value="">Prefiero no decirlo</option>
                  {LINK_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </SelectField>
              ) : null}
            </div>
          </details>
        ) : null}

        {activePlans.length ? (
          <p className={`mk-ds-need ${styles.caution}`}>Ya tienes un plan en marcha. Cuida que todo quepa en tu semana.</p>
        ) : null}
      </div>

      <div className={`mk-ds-foot mk-ds-foot--step1 mk-ds-foot--after-content ${styles.foot}`}>
        {saveFailed && error ? <p id="design-save-error" className="mk-ds-error" role="alert" tabIndex={-1}>{error}</p> : null}
        {!change.trim() ? <p className={`mk-ds-foot__hint ${chrome.hint}`}>Describe el cambio que quieres lograr para continuar.</p> : null}
        <Button
          variant="primary"
          size="lg"
          block
          loading={busy}
          loadingLabel="Guardando…"
          disabled={!change.trim()}
          onClick={() => void save()}
        >
          {saveFailed ? 'Reintentar' : 'Continuar'}
        </Button>
      </div>

      <BottomSheet
        open={focusOpen}
        onOpenChange={setFocusOpen}
        title="Elige el enfoque"
        description={`Ámbito: ${label}. Puedes cambiarlo si este no es el plan que quieres diseñar.`}
      >
        <div className={styles.sheetGoals}>
          {context.goals.length ? (
            <ChoiceGroup
              name="design-goal"
              aria-label="Tipo de cambio"
              value={goal}
              onValueChange={(value) => {
                setGoal(value);
                setFocusOpen(false);
              }}
            >
              {context.goals.map((row) => (
                <ChoiceOption
                  key={row.id}
                  value={row.id}
                  icon={<MkIcon concept={goalIconConcept(row.id, context.territory)} size={18} />}
                  title={row.label}
                />
              ))}
            </ChoiceGroup>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => {
              setFocusOpen(false);
              router.push('/disenar?elegir=1');
            }}
          >
            Cambiar ámbito
          </Button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={exploreOpen}
        onOpenChange={setExploreOpen}
        title="Puedes guardar y volver"
        description={
          change.trim()
            ? 'Guardamos este borrador, el ámbito y el enfoque. Cuando termines de explorar, puedes seguir diseñando este mismo plan.'
            : 'Conservamos el ámbito, el enfoque y lo que hayas escrito. El plan se crea cuando describas el cambio. Puedes volver a Diseñar y seguir aquí.'
        }
        actions={(
          <>
            <Button variant="primary" block loading={busy} loadingLabel="Guardando…" onClick={() => void saveAndExplore()}>
              Guardar y explorar
            </Button>
            <Button variant="ghost" block onClick={() => setExploreOpen(false)}>
              Seguir diseñando
            </Button>
          </>
        )}
      />
    </div>
  );
}
