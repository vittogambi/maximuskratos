'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { writeDirectionExploreHandoff } from '@/lib/direction-explore-handoff';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import {
  confirmDirectionExploration,
  fetchDirectionExploration,
  saveDirectionExploration,
  type ConfirmableSource,
  type DirectionExplorationDraft,
  type ExplorationStep,
  type ExplorationView,
} from '@/lib/journey-api';
import { ChevronLeft } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { cn } from '@/lib/utils/cn';
import styles from './Direction.module.css';
import expStyles from './DirectionExplorationWizard.module.css';
import { DirectionUnknownWelcome } from './DirectionUnknownWelcome';

type Learning = ExplorationView['learning'];

const STEP_LABELS: Record<ExplorationStep, string> = {
  intro: 'Inicio',
  sources: 'Ideas que ya compartiste',
  experience: 'Una experiencia',
  important: 'Lo importante',
  contribution: 'Tu aporte',
  connection: 'La conexión',
  synthesis: 'Lo que compartiste',
  trial: 'Una prueba',
  done: 'Listo',
};

const ALT_PROMPTS = {
  keep: {
    title: '¿Qué te gustaría conservar en tu vida?',
    help: 'Puede ser una rutina, una relación o algo que te da sentido.',
    placeholder: 'Por ejemplo: tiempo de calidad con mi familia los domingos',
  },
  miss: {
    title: '¿Qué echas de menos?',
    help: 'No hace falta una historia larga. Basta con nombrarlo.',
    placeholder: 'Por ejemplo: sentir que aporto algo concreto en el trabajo',
  },
  improve: {
    title: '¿Qué situación te gustaría mejorar?',
    help: 'Piensa en algo pequeño y real, no en resolverlo todo.',
    placeholder: 'Por ejemplo: cómo me organizo cuando hay mucha presión',
  },
} as const;

export type DirectionExplorationSavedKind = 'published' | 'card';

type Props = {
  onExit: () => void;
  onSavedDirection: (kind: DirectionExplorationSavedKind) => void;
  /** When true, skip the welcome intro and open the first exploration step. */
  skipIntro?: boolean;
};

function explorationHasProgress(draft: DirectionExplorationDraft): boolean {
  if (draft.step !== 'intro') return true;
  return Boolean(
    draft.experience?.trim()
    || draft.whyImportant?.trim()
    || draft.contribution?.trim()
    || draft.connection?.trim()
    || draft.provisionalDirection?.trim()
    || draft.synthesisEdit?.trim()
    || draft.questionAccepted?.trim(),
  );
}

function progressIndex(step: ExplorationStep, hasSources: boolean): number {
  const order: ExplorationStep[] = hasSources
    ? ['intro', 'sources', 'experience', 'important', 'contribution', 'connection', 'synthesis', 'trial']
    : ['intro', 'experience', 'important', 'contribution', 'connection', 'synthesis', 'trial'];
  const idx = order.indexOf(step);
  return idx >= 0 ? idx + 1 : 1;
}

function progressTotal(hasSources: boolean): number {
  return hasSources ? 8 : 7;
}

function canAdvance(step: ExplorationStep, draft: DirectionExplorationDraft, sources: ConfirmableSource[]): boolean {
  if (step === 'intro') return true;
  if (step === 'sources') {
    return sources.every((row) => {
      const choice = draft.sourceConfirmations?.[row.id];
      return choice === 'yes' || choice === 'edit' || choice === 'skip';
    });
  }
  if (step === 'experience') return Boolean(draft.experience?.trim());
  if (step === 'important') return true;
  if (step === 'contribution') return Boolean(draft.contribution?.trim());
  if (step === 'connection') return true;
  if (step === 'synthesis') return Boolean(draft.provisionalDirection?.trim());
  if (step === 'trial') return true;
  return true;
}

const BLOCKED_HINT: Partial<Record<ExplorationStep, string>> = {
  sources: 'Elige una opción en cada respuesta para continuar.',
  experience: 'Escribe algo, aunque sea breve, para continuar.',
  contribution: 'Escribe qué te gustaría aportar o cuidar, aunque sea en una frase breve.',
};

const RECOGNITION_OPTIONS = [
  { value: 'represents', label: 'Esta conexión tiene sentido para mí' },
  { value: 'partial', label: 'Tiene sentido en parte' },
  { value: 'unseen', label: 'No veo esta conexión' },
  { value: 'reword', label: 'Quiero expresarlo de otra manera' },
] as const;

type Recognition = (typeof RECOGNITION_OPTIONS)[number]['value'];

function SynthesisStep({
  draft,
  synthesis,
  busy,
  onPatch,
  onPersist,
  onSaveCard,
}: {
  draft: DirectionExplorationDraft;
  synthesis: ExplorationView['synthesis'] | undefined;
  busy: boolean;
  onPatch: (patch: Partial<DirectionExplorationDraft>) => void;
  onPersist: (patch: Partial<DirectionExplorationDraft>, next?: ExplorationStep) => void | Promise<void>;
  onSaveCard: (publishDirection: boolean) => void;
}) {
  const recognition = draft.recognition ?? null;
  const pair = synthesis?.pair ?? null;
  const own = synthesis?.ownConnection ?? null;
  const askPair = Boolean(pair && !own && !draft.connectionRejected);
  const phrase = draft.provisionalDirection ?? '';
  const writing = recognition === 'represents' || recognition === 'partial' || recognition === 'reword' || (!askPair && recognition !== 'unseen');
  const contribution = pair?.to.id === 'contribution' ? pair.to.text : '';
  const sharedRows = (synthesis?.shared ?? []).filter((row) => !(own && row.text.trim() === own.trim()));

  function choose(value: Recognition) {
    void onPersist({
      recognition: value,
      ...(value === 'unseen' ? { provisionalDirection: '', synthesisEdit: '', partialNote: '' } : {}),
    });
  }

  return (
    <section className={cn('mk-dir-exp__panel', expStyles.panel)} aria-labelledby="dir-exp-shared-title">
      <h2 id="dir-exp-shared-title" className={expStyles.question}>Lo que compartiste</h2>
      {sharedRows.length ? (
        <ul className="mk-dir-exp__supports">
          {sharedRows.map((row) => (
            <li key={row.id}>
              <span className="mk-m-muted">{row.label}</span>
              <p className="mk-plans-body">{row.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mk-plans-body">Todavía no escribiste respuestas en esta exploración.</p>
      )}

      {own ? (
        <div className="mk-dir-exp__finish-block">
          <h3 className="mk-dir-exp__finish-label">La relación que viste</h3>
          <p className="mk-plans-body">{own}</p>
          <p className="mk-m-field-help">La escribiste tú. No hace falta que la confirmes.</p>
        </div>
      ) : null}

      {askPair && pair ? (
        <div className="mk-dir-exp__finish-block">
          <h3 className="mk-dir-exp__finish-label">Una posible conexión para revisar</h3>
          <p className="mk-plans-body">«{pair.from.text}»</p>
          <p className="mk-plans-body">«{pair.to.text}»</p>
          <p className="mk-m-field-help">{pair.rule}</p>
          <fieldset className="mk-dir-exp__recognition">
            <legend className="mk-m-label">¿Qué te parece?</legend>
            <div className="mk-m-actions">
              {RECOGNITION_OPTIONS.map((row) => (
                <Button
                  key={row.value}
                  aria-pressed={recognition === row.value}
                  disabled={busy}
                  onClick={() => choose(row.value)}
                >
                  {row.label}
                </Button>
              ))}
            </div>
          </fieldset>
        </div>
      ) : null}

      {!own && !askPair ? (
        <p className="mk-m-callout mk-plans-body">
          {synthesis?.reason === 'REJECTED'
            ? 'Dijiste que no ves relación entre esas respuestas, así que no guardamos ninguna conexión como tuya. Puedes escribir una dirección con tus palabras o volver a las preguntas.'
            : 'Con lo que escribiste todavía no hay una conexión que proponerte. Puedes escribir una dirección con tus palabras o volver a las preguntas.'}
        </p>
      ) : null}

      {recognition === 'unseen' && askPair ? (
        <div className="mk-dir-exp__finish-block">
          <p className="mk-plans-body">Está bien. Esta conexión no queda guardada como tuya.</p>
          <Button variant="ghost" disabled={busy} onClick={() => choose('reword')}>
            Escribir una dirección con mis palabras
          </Button>
        </div>
      ) : null}

      {recognition === 'partial' ? (
        <TextAreaField
          label={<>¿Qué parte sí tiene sentido y qué parte no? <span className={styles.optional}>Opcional</span></>}
          rows={2}
          value={draft.partialNote ?? ''}
          onChange={(e) => onPatch({ partialNote: e.target.value })}
        />
      ) : null}

      {writing ? (
        <div className="mk-dir-exp__finish-block">
          <TextAreaField
            id="dir-exp-phrase"
            label="Si quieres, escribe con tus palabras la dirección que te gustaría explorar"
            rows={3}
            value={phrase}
            onChange={(e) => onPatch({ provisionalDirection: e.target.value, synthesisEdit: e.target.value })}
          />
          {contribution && !phrase.trim() ? (
            <Button variant="ghost" onClick={() => onPatch({ provisionalDirection: contribution, synthesisEdit: contribution })}>
              Partir de lo que escribiste sobre lo que te gustaría aportar
            </Button>
          ) : null}
          <p className="mk-m-field-help">Puede ser breve. Queda como dirección en exploración, no como una conclusión.</p>
        </div>
      ) : null}

      {recognition || !askPair ? (
        <TextAreaField
          label={<>Una duda que quieras seguir <span className={styles.optional}>Opcional</span></>}
          rows={2}
          value={draft.openDoubt ?? ''}
          onChange={(e) => onPatch({ openDoubt: e.target.value })}
        />
      ) : null}

      <div className={cn('mk-dir-exp__actions', expStyles.actions)}>
        {phrase.trim() ? (
          <Button variant="primary" size="lg" block disabled={busy} onClick={() => onSaveCard(true)}>
            Guardar como dirección en exploración
          </Button>
        ) : null}
        {phrase.trim() || draft.openDoubt?.trim() ? (
          <Button
            disabled={busy}
            onClick={() => void onPersist({
              provisionalDirection: phrase.trim(),
              recognition: recognition ?? 'reword',
              synthesisChoice: recognition === 'represents' ? 'accept' : 'edit',
            }, 'trial')}
          >
            Pensar en una prueba pequeña
          </Button>
        ) : null}
        <Button disabled={busy} onClick={() => onSaveCard(false)}>
          Guardar sin dirección
        </Button>
        <Button variant="ghost" className={styles.textAction} disabled={busy} onClick={() => void onPersist({ recognition: null }, 'experience')}>
          Volver a las preguntas
        </Button>
      </div>
    </section>
  );
}

function nextStep(step: ExplorationStep, hasSources: boolean): ExplorationStep {
  const order: ExplorationStep[] = hasSources
    ? ['intro', 'sources', 'experience', 'important', 'contribution', 'connection', 'synthesis', 'trial', 'done']
    : ['intro', 'experience', 'important', 'contribution', 'connection', 'synthesis', 'trial', 'done'];
  const idx = order.indexOf(step);
  return order[Math.min(idx + 1, order.length - 1)] ?? 'done';
}

function prevStep(step: ExplorationStep, hasSources: boolean): ExplorationStep {
  const order: ExplorationStep[] = hasSources
    ? ['intro', 'sources', 'experience', 'important', 'contribution', 'connection', 'synthesis', 'trial']
    : ['intro', 'experience', 'important', 'contribution', 'connection', 'synthesis', 'trial'];
  const idx = order.indexOf(step);
  return order[Math.max(idx - 1, 0)] ?? 'intro';
}

function TrialStep({
  draft,
  learning,
  busy,
  onPatch,
  onPersist,
  onSaveCard,
}: {
  draft: DirectionExplorationDraft;
  learning: Learning | null;
  busy: boolean;
  onPatch: (patch: Partial<DirectionExplorationDraft>) => void;
  onPersist: (patch: Partial<DirectionExplorationDraft>, next?: ExplorationStep) => void | Promise<void>;
  onSaveCard: () => void;
  onDesign: () => void;
}) {
  const recognized = learning?.recognized;
  const doubt = draft.openDoubt?.trim() || '';
  const accepted = draft.questionAccepted?.trim() || '';
  const [editingQuestion, setEditingQuestion] = useState(false);
  const [ownQuestion, setOwnQuestion] = useState(false);
  const [questionText, setQuestionText] = useState(accepted || doubt || learning?.question || '');
  const [editingTrial, setEditingTrial] = useState(false);
  const [trialText, setTrialText] = useState(draft.trialAccepted || learning?.trial || '');
  const [observeText, setObserveText] = useState(draft.observeAccepted || learning?.observe || '');

  if (!recognized && !doubt) {
    return (
      <section className={cn('mk-dir-exp__panel', expStyles.panel)} aria-labelledby="dir-exp-trial-empty">
        <h2 id="dir-exp-trial-empty" className={expStyles.question}>Todavía no hay una prueba que proponer</h2>
        <p className="mk-plans-body">
          Para proponerte una prueba hace falta algo que hayas reconocido como importante. Puedes volver al paso anterior o guardar tu exploración tal como está.
        </p>
        <div className="mk-dir-exp__actions">
          <Button variant="primary" disabled={busy} onClick={onSaveCard}>Guardar por ahora</Button>
          <Button disabled={busy} onClick={() => void onPersist({}, 'synthesis')}>Volver al paso anterior</Button>
        </div>
      </section>
    );
  }

  return (
    <section className={cn('mk-dir-exp__panel', expStyles.panel)} aria-label="Qué quieres comprender">
      <div className={expStyles.finishBlock}>
        <h3 className={expStyles.finishLabel}>Lo que reconociste como importante</h3>
        <p className="mk-plans-body">{recognized || doubt}</p>
      </div>
      {!accepted ? (
        <>
          <h2 className={expStyles.question}>¿Qué te gustaría descubrir al darle un poco de espacio?</h2>
          {doubt ? (
            <>
              <p className="mk-plans-body">{doubt}</p>
              <div className="mk-dir-exp__actions">
                <Button variant="primary" disabled={busy} onClick={() => void onPersist({ questionAccepted: doubt, openDoubt: doubt })}>
                  Usar esta duda
                </Button>
              </div>
            </>
          ) : null}
          {!doubt && learning?.question ? (
            <>
              <p className="mk-dir-mode__source-label">Una propuesta de MK</p>
              {editingQuestion || ownQuestion ? (
                <TextAreaField
                  label={ownQuestion ? 'Tu pregunta' : 'Edita la pregunta'}
                  rows={3}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                />
              ) : (
                <p className="mk-plans-body">{learning.question}</p>
              )}
              <div className="mk-dir-exp__actions">
                <Button variant="primary" disabled={busy || ((editingQuestion || ownQuestion) && !questionText.trim())} onClick={() => void onPersist({ questionSuggested: learning.question, questionAccepted: editingQuestion || ownQuestion ? questionText.trim() : learning.question })}>
                  {editingQuestion || ownQuestion ? 'Usar esta versión' : 'Usar esta pregunta'}
                </Button>
                {!editingQuestion ? (
                  <Button onClick={() => { setEditingQuestion(true); setOwnQuestion(false); setQuestionText(learning.question || ''); }}>
                    Editarla
                  </Button>
                ) : null}
                {!ownQuestion ? (
                  <Button onClick={() => { setOwnQuestion(true); setEditingQuestion(false); setQuestionText(''); }}>
                    Escribir otra
                  </Button>
                ) : null}
                <Button variant="ghost" className={styles.textAction} disabled={busy} onClick={onSaveCard}>Guardar por ahora</Button>
              </div>
            </>
          ) : null}
          {!doubt && !learning?.question && learning?.contextual ? (
            <>
              <p className="mk-plans-body">{learning.contextual}</p>
              <TextAreaField label="Tu pregunta" rows={3} value={questionText} onChange={(e) => setQuestionText(e.target.value)} />
              <div className="mk-dir-exp__actions">
                <Button variant="primary" disabled={busy || questionText.trim().length < 12} onClick={() => void onPersist({ questionAccepted: questionText.trim() })}>
                  Usar lo que escribí
                </Button>
                {questionText.trim().length < 12 ? <p className="mk-m-field-help">Escribe una frase un poco más larga para usarla.</p> : null}
                <Button variant="ghost" className={styles.textAction} disabled={busy} onClick={onSaveCard}>Guardar por ahora</Button>
              </div>
            </>
          ) : null}
        </>
      ) : (
        <>
          <h2 className="mk-dir-exp__question">Una prueba pequeña, si quieres</h2>
          <div className="mk-dir-exp__finish-block">
            <h3 className="mk-dir-exp__finish-label">Qué quiero comprender</h3>
            <p className="mk-plans-body">{accepted}</p>
          </div>
          {learning?.trial || editingTrial || trialText.trim() ? (
            editingTrial || !learning?.trial ? (
              <>
                <TextAreaField
                  label="Qué podría probar"
                  rows={3}
                  value={trialText}
                  onChange={(e) => setTrialText(e.target.value)}
                />
                <TextAreaField
                  label="Qué observaré después"
                  rows={2}
                  value={observeText}
                  onChange={(e) => setObserveText(e.target.value)}
                />
              </>
            ) : (
              <>
                <div className="mk-dir-exp__finish-block">
                  <h3 className="mk-dir-exp__finish-label">Qué podría probar</h3>
                  <p className="mk-plans-body">{trialText || learning.trial}</p>
                  <p className="mk-m-field-help">Es una propuesta. Solo cuenta si la aceptas.</p>
                </div>
                <div className="mk-dir-exp__finish-block">
                  <h3 className="mk-dir-exp__finish-label">Qué observaré después</h3>
                  <p className="mk-plans-body">{observeText || learning.observe}</p>
                </div>
              </>
            )
          ) : (
            <p className="mk-m-callout mk-plans-body">
              De lo que escribiste no sale una prueba concreta. Puedes describir una tú o seguir sin ella.
            </p>
          )}
          <TextField
            label={<>Cuándo quiero volver a mirarlo <span className={styles.optional}>Opcional</span></>}
            value={draft.returnWhen ?? ''}
            onChange={(e) => onPatch({ returnWhen: e.target.value })}
            placeholder="Por ejemplo: en dos semanas"
          />
          <div className="mk-dir-exp__actions">
            <Button
              variant="primary"
              disabled={busy || !(editingTrial ? trialText.trim() : (trialText || learning?.trial || '').trim())}
              onClick={() => void onPersist({
                questionSuggested: learning?.question ?? draft.questionSuggested,
                questionAccepted: accepted,
                trialSuggested: learning?.trial ?? null,
                trialAccepted: (editingTrial ? trialText : (trialText || learning?.trial || '')).trim(),
                observeSuggested: learning?.observe ?? null,
                observeAccepted: (editingTrial ? observeText : (observeText || learning?.observe || '')).trim(),
                returnWhen: draft.returnWhen,
                trialChoice: 'accepted',
                trialWhat: (editingTrial ? trialText : (trialText || learning?.trial || '')).trim(),
                trialDiscover: accepted,
                trialObserve: (editingTrial ? observeText : (observeText || learning?.observe || '')).trim(),
              }, 'done')}
            >
              Quiero probarlo
            </Button>
            {!editingTrial ? (
              <Button onClick={() => { setEditingTrial(true); setTrialText(trialText || learning?.trial || ''); setObserveText(observeText || learning?.observe || ''); }}>
                {learning?.trial ? 'Cambiar la propuesta' : 'Escribir una prueba'}
              </Button>
            ) : null}
            <Button variant="ghost" className={styles.textAction} disabled={busy} onClick={() => void onPersist({ questionAccepted: accepted, trialChoice: 'skipped' }, 'done')}>
              Guardar sin probar
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function SavedExploration({
  draft,
  busy,
  onPatch,
  onPersist,
  onDirection,
  onDesign,
}: {
  draft: DirectionExplorationDraft;
  busy: boolean;
  onPatch: (patch: Partial<DirectionExplorationDraft>) => void;
  onPersist: (patch: Partial<DirectionExplorationDraft>, next?: ExplorationStep) => void | Promise<void>;
  onDirection: () => void;
  onDesign: () => void;
}) {
  const tried = draft.trialChoice === 'accepted';
  const answered = [draft.experience, draft.whyImportant, draft.contribution].filter(Boolean);
  const directionLine = draft.provisionalDirection?.trim() || null;
  const recognitionLine = draft.recognition === 'represents'
    ? 'Dijiste que la conexión entre tus respuestas tiene sentido para ti.'
    : draft.recognition === 'partial'
      ? `Dijiste que la conexión tiene sentido en parte.${draft.partialNote?.trim() ? ` ${draft.partialNote.trim()}` : ''}`
      : draft.recognition === 'unseen'
        ? 'Dijiste que no ves la conexión que pusimos lado a lado. No quedó guardada como tuya.'
        : null;
  return (
    <section className={cn('mk-dir-exp__finish', expStyles.panel, expStyles.finishPanel)} aria-label="Resumen de tu exploración">
      <h2 className={expStyles.question}>Tu exploración</h2>
      <p className={expStyles.lead}>
        Esto es lo que quedó guardado. Puedes llevarlo a Diseñar, ajustarlo o explorar otra duda.
      </p>

      {answered.length > 0 ? (
        <div className={expStyles.finishBlock}>
          <h3 className={expStyles.finishLabel}>Lo que respondiste</h3>
          <ul className={expStyles.finishList}>
            {answered.map((line) => (
              <li key={line} className={expStyles.finishQuote}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {recognitionLine ? <p className={expStyles.lead}>{recognitionLine}</p> : null}

      {directionLine ? (
        <div className={expStyles.finishBlock}>
          <h3 className={expStyles.finishLabel}>{draft.directionPublished ? 'La dirección que guardaste' : 'Una frase que escribiste'}</h3>
          <p className={expStyles.finishQuote}>{directionLine}</p>
          <p className="mk-m-field-help">
            {draft.directionPublished
              ? 'Quedó como dirección en exploración, no como una etiqueta definitiva sobre quién eres.'
              : 'Todavía no la guardaste como dirección.'}
          </p>
        </div>
      ) : (
        <div className={expStyles.finishBlock}>
          <h3 className={expStyles.finishLabel}>Tu dirección</h3>
          <p className={expStyles.lead}>Todavía no escribiste una dirección en palabras. No hace falta para seguir.</p>
        </div>
      )}

      {draft.questionAccepted || draft.openDoubt ? (
        <div className={expStyles.finishBlock}>
          <h3 className={expStyles.finishLabel}>Lo que aún quieres explorar</h3>
          <p className={expStyles.finishQuote}>{draft.questionAccepted || draft.openDoubt}</p>
        </div>
      ) : null}

      {tried ? (
        <div className={expStyles.finishBlock}>
          <h3 className={expStyles.finishLabel}>La prueba que aceptaste</h3>
          <p className={expStyles.finishQuote}>{draft.trialAccepted || draft.trialWhat}</p>
          <h3 className={expStyles.finishLabel}>Qué observarás</h3>
          <p className={expStyles.finishQuote}>{draft.observeAccepted || draft.trialObserve}</p>
          {draft.returnWhen ? <p className="mk-m-field-help">Vuelves a mirarlo: {draft.returnWhen}</p> : null}
          <p className="mk-m-label mk-dir-exp__followup-label" id="dir-exp-followup">¿Cómo te fue?</p>
          <div className="mk-dir-exp__followup" role="group" aria-labelledby="dir-exp-followup">
            <Button aria-pressed={draft.trialFollowup === 'tried'} disabled={busy} onClick={() => onPersist({ trialFollowup: 'tried' })}>La probé</Button>
            <Button aria-pressed={draft.trialFollowup === 'adapted'} disabled={busy} onClick={() => onPersist({ trialFollowup: 'adapted' })}>La adapté</Button>
            <Button aria-pressed={draft.trialFollowup === 'not_tried'} disabled={busy} onClick={() => onPersist({ trialFollowup: 'not_tried' })}>No la probé</Button>
          </div>
          {draft.trialFollowup ? (
            <>
              <TextAreaField
                label="Qué ocurrió"
                rows={2}
                value={draft.trialHappened ?? ''}
                onChange={(e) => onPatch({ trialHappened: e.target.value })}
              />
              <TextAreaField
                label="Qué quieres conservar o cambiar"
                rows={2}
                value={draft.trialKeep ?? ''}
                onChange={(e) => onPatch({ trialKeep: e.target.value })}
              />
              {draft.trialFollowup === 'not_tried' ? <p className="mk-m-field-help">No haberla probado no es un fracaso ni una deuda.</p> : null}
              <Button disabled={busy} onClick={() => onPersist({ step: 'done' })}>Guardar lo que anotaste</Button>
            </>
          ) : null}
        </div>
      ) : (
        <p className="mk-m-field-help">Guardaste la exploración sin una prueba.</p>
      )}
      <div className={cn('mk-dir-exp__actions', expStyles.actions)}>
        <Button variant="primary" size="lg" block disabled={busy} onClick={onDesign}>Llevar a Diseñar</Button>
        {directionLine && !draft.directionPublished ? (
          <Button disabled={busy} onClick={onDirection}>Guardar como dirección en exploración</Button>
        ) : null}
        {tried ? (
          <Button variant="ghost" className={styles.textAction} disabled={busy} onClick={() => onPersist({ step: 'trial', trialChoice: null })}>Ajustar la prueba</Button>
        ) : null}
        <Button variant="ghost" className={styles.textAction} disabled={busy} onClick={() => onPersist({ step: 'experience', recognition: null, questionAccepted: null, trialChoice: null, provisionalDirection: '', synthesisEdit: '', directionPublished: false, connection: '', connectionRejected: false })}>Explorar otra duda</Button>
      </div>
    </section>
  );
}

export function DirectionExplorationWizard({ onExit, onSavedDirection, skipIntro = false }: Props) {
  const router = useRouter();
  const [view, setView] = useState<ExplorationView | null>(null);
  const [draft, setDraft] = useState<DirectionExplorationDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const draftRef = useRef<DirectionExplorationDraft | null>(null);
  const skipIntroStarted = useRef(false);
  const [autoStarting, setAutoStarting] = useState(false);

  const load = useCallback(() => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para explorar tu dirección.');
      return;
    }
    fetchDirectionExploration(token)
      .then((data) => {
        setView(data);
        setDraft(data.draft);
      })
      .catch(() => setError('No pudimos cargar la exploración. Inténtalo nuevamente.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sources = view?.sources ?? [];
  const hasSources = sources.length > 0;
  const step = draft?.step ?? 'intro';
  const synthesis = view?.synthesis;
  draftRef.current = draft;
  const wizardDirty = Boolean(draft && explorationHasProgress(draft) && step !== 'done');
  useLeaveGuard(wizardDirty && !busy);

  function patchDraft(patch: Partial<DirectionExplorationDraft>) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      draftRef.current = next;
      return next;
    });
  }

  const experiencePrompt = useMemo(() => {
    if (draft?.altEntry === 'keep') return ALT_PROMPTS.keep;
    if (draft?.altEntry === 'miss') return ALT_PROMPTS.miss;
    if (draft?.altEntry === 'improve') return ALT_PROMPTS.improve;
    return {
      title: 'Recuerda un momento en que sentiste que lo que hacías valía la pena. ¿Qué estabas haciendo?',
      help: 'Empieza por algo concreto. No hace falta que suene a propósito.',
      placeholder: 'Por ejemplo: ayudé a un compañero a entender un problema',
    };
  }, [draft?.altEntry]);

  async function persist(patch: Partial<DirectionExplorationDraft>, next?: ExplorationStep) {
    const token = getAccessToken();
    const base = draftRef.current;
    if (!token || !base) return;
    setBusy(true);
    setError(null);
    setSavedNotice(null);
    try {
      const merged = { ...base, ...patch, ...(next ? { step: next } : {}) };
      const data = await saveDirectionExploration(token, merged);
      setView(data);
      setDraft(data.draft);
      draftRef.current = data.draft;
      setSavedNotice('Progreso guardado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  async function goNext() {
    const current = draftRef.current;
    if (!current) return;
    if (step === 'important' && !current.whyImportant?.trim()) {
      await persist({ whyImportant: '' }, nextStep(step, hasSources));
      return;
    }
    if (step === 'synthesis') return;
    await persist({}, nextStep(step, hasSources));
  }

  async function goBack() {
    if (!draft || step === 'intro') return;
    await persist({}, prevStep(step, hasSources));
  }

  async function startExploring() {
    const next = hasSources ? 'sources' : 'experience';
    await persist({ step: next, altEntry: null });
  }

  useEffect(() => {
    if (!skipIntro || !draft || draft.step !== 'intro' || skipIntroStarted.current) return;
    skipIntroStarted.current = true;
    setAutoStarting(true);
    void startExploring().finally(() => setAutoStarting(false));
  }, [skipIntro, draft]);

  function requestExit() {
    const current = draftRef.current;
    if (current && explorationHasProgress(current)) {
      setExitOpen(true);
      return;
    }
    onExit();
  }

  async function saveExplorationCard(publishDirection: boolean) {
    const token = getAccessToken();
    if (!token || !draft) return;
    setBusy(true);
    setError(null);
    try {
      if (publishDirection) {
        const statement = draft.provisionalDirection?.trim() ?? '';
        if (!statement) {
          setError('Escribe con tus palabras la dirección que quieres guardar.');
          return;
        }
        await confirmDirectionExploration(token, {
          statement,
          commandKey: crypto.randomUUID(),
          draft: { ...draft, provisionalDirection: statement, recognition: draft.recognition ?? 'reword' },
        });
        setSavedNotice('Guardamos tu dirección en exploración.');
      }
      await persist({
        step: 'done',
        openDoubt: draft.openDoubt,
        partialNote: draft.partialNote,
        provisionalDirection: draft.provisionalDirection?.trim() ?? '',
        directionPublished: publishDirection,
        ...(publishDirection ? { recognition: draft.recognition ?? 'reword' } : {}),
      });
      if (publishDirection) {
        onSavedDirection('published');
      } else {
        setSavedNotice('Guardamos tu exploración. Puedes retomarla cuando quieras.');
        onSavedDirection('card');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  function goToDesign() {
    writeDirectionExploreHandoff({
      statement: '',
      desiredChange: draft?.questionAccepted?.trim() || null,
      trialWhat: draft?.trialAccepted?.trim() || draft?.trialWhat?.trim(),
      trialDiscover: draft?.questionAccepted?.trim(),
      trialObserve: draft?.observeAccepted?.trim() || draft?.trialObserve?.trim(),
    }, 'DESIGN');
    router.push('/disenar');
  }

  if (error && !view) {
    return <MemberError title="Exploración" message={error} onRetry={load} />;
  }

  if (!view || !draft) {
    return <MemberLoading label="Cargando exploración…" lines={3} />;
  }

  const progress = progressIndex(step, hasSources);
  const total = progressTotal(hasSources);

  return (
    <div className={`mk-m-page mk-dir-exp ${expStyles.shell}`}>
      <header className={`mk-dir-exp__header ${expStyles.header}`}>
        {step !== 'intro' ? (
          <div className={styles.back}>
            <Button variant="ghost" onClick={requestExit}>
              <ChevronLeft size={18} aria-hidden="true" />
              Cambiar forma de empezar
            </Button>
          </div>
        ) : null}
        {step === 'intro' ? (
          <h1 className={expStyles.wizardTitle}>Tu dirección</h1>
        ) : step === 'done' ? (
          <p className="mk-m-eyebrow">Exploración guiada</p>
        ) : (
          <>
            <p className="mk-m-eyebrow">Exploración guiada</p>
            <p className={expStyles.progressMeta} aria-live="polite">
              Paso {progress} de {total}:{' '}
              <span className={expStyles.progressStep}>{STEP_LABELS[step]}</span>
            </p>
            <div className={expStyles.progressBar} aria-hidden>
              <span
                className={expStyles.progressFill}
                style={{ width: `${Math.round((progress / total) * 100)}%` }}
              />
            </div>
          </>
        )}
      </header>

      {step === 'intro' ? (
        skipIntro && autoStarting ? (
          <div className={expStyles.boot} aria-busy="true">
            <p className="mk-m-muted">Preparando la exploración…</p>
          </div>
        ) : (
          <DirectionUnknownWelcome
            variant="wizard"
            busy={busy}
            onPrimary={() => void startExploring()}
            onSecondary={requestExit}
          />
        )
      ) : null}

      {step === 'sources' ? (
        <section className={cn('mk-dir-exp__panel', expStyles.panel)}>
          <h2 className={expStyles.question}>¿Sigue representándote?</h2>
          <p className="mk-m-field-help">
            Vienen de respuestas que ya guardaste. Para cada una, elige si la usas, la ajustas o la dejas fuera.
          </p>
          <ul className="mk-dir-exp__sources">
            {sources.map((row) => {
              const choice = draft.sourceConfirmations?.[row.id];
              const editing = choice === 'edit';
              return (
                <li key={row.id} className="mk-dir-exp__source">
                  <p className="mk-dir-mode__source-label">{row.origin}</p>
                  <p className="mk-plans-body">{row.text}</p>
                  <div className="mk-dir-exp__source-actions">
                    <Button
                      aria-pressed={choice === 'yes'}
                      onClick={() => setDraft((prev) => prev && ({
                        ...prev,
                        sourceConfirmations: { ...prev.sourceConfirmations, [row.id]: 'yes' },
                      }))}
                    >
                      Sí, me representa
                    </Button>
                    <Button
                      aria-pressed={choice === 'edit'}
                      onClick={() => setDraft((prev) => prev && ({
                        ...prev,
                        sourceConfirmations: { ...prev.sourceConfirmations, [row.id]: 'edit' },
                        sourceEdits: { ...prev.sourceEdits, [row.id]: prev.sourceEdits?.[row.id] ?? row.text },
                      }))}
                    >
                      Quiero cambiarla
                    </Button>
                    <Button
                      aria-pressed={choice === 'skip'}
                      onClick={() => setDraft((prev) => prev && ({
                        ...prev,
                        sourceConfirmations: { ...prev.sourceConfirmations, [row.id]: 'skip' },
                      }))}
                    >
                      Dejarla fuera
                    </Button>
                  </div>
                  {editing ? (
                    <TextAreaField
                      label={`Tu versión de: ${row.origin}`}
                      rows={2}
                      value={draft.sourceEdits?.[row.id] ?? row.text}
                      onChange={(e) => setDraft((prev) => prev && ({
                        ...prev,
                        sourceEdits: { ...prev.sourceEdits, [row.id]: e.target.value },
                      }))}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {step === 'experience' ? (
        <section className={cn(expStyles.panel, expStyles.stepPanel)} aria-labelledby="dir-exp-experience-title">
          <div className={expStyles.promptBlock}>
            <h2 id="dir-exp-experience-title" className={expStyles.question}>
              {experiencePrompt.title}
            </h2>
            <p className={expStyles.lead}>{experiencePrompt.help}</p>
          </div>
          <TextAreaField
            className={expStyles.compose}
            label={experiencePrompt.title}
            hideLabel
            rows={4}
            value={draft.experience ?? ''}
            placeholder={experiencePrompt.placeholder}
            onChange={(e) => patchDraft({ experience: e.target.value })}
          />
          <div className={expStyles.altCard}>
            <p className={expStyles.altLabel} id="dir-exp-alt-label">
              ¿No te viene ningún momento? Prueba con otra pregunta
            </p>
            <div className={expStyles.segments} role="group" aria-labelledby="dir-exp-alt-label">
              {(['keep', 'miss', 'improve'] as const).map((kind) => (
                <Button
                  key={kind}
                  className={
                    draft.altEntry === kind
                      ? `${expStyles.segment} ${expStyles.segmentActive}`
                      : expStyles.segment
                  }
                  aria-pressed={draft.altEntry === kind}
                  onClick={() => {
                    if (draft.altEntry === kind) return;
                    setDraft((prev) => prev && { ...prev, altEntry: kind, experience: '' });
                  }}
                >
                  {kind === 'keep' ? 'Algo que conservar' : kind === 'miss' ? 'Algo que echo de menos' : 'Algo que quiero mejorar'}
                </Button>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {step === 'important' ? (
        <section className={cn('mk-dir-exp__panel', expStyles.panel)}>
          {draft.experience?.trim() ? (
            <p className="mk-dir-exp__recall">
              <span className="mk-dir-exp__recall-label">Lo que escribiste</span>
              {draft.experience}
            </p>
          ) : null}
          <h2 className={expStyles.question}>¿Qué hizo que ese momento fuera importante para ti?</h2>
          <p className={expStyles.lead}>Identifica qué valoraste, no lo que “deberías” sentir.</p>
          <TextAreaField
            className={expStyles.writeField}
            label="¿Qué hizo que ese momento fuera importante para ti?"
            hideLabel
            rows={3}
            value={draft.whyImportant ?? ''}
            placeholder="Por ejemplo: me importó que después pudiera resolverlo solo"
            onChange={(e) => patchDraft({ whyImportant: e.target.value })}
          />
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void persist({ whyImportant: '' }, nextStep(step, hasSources))}
          >
            Prefiero no responder ahora
          </Button>
        </section>
      ) : null}

      {step === 'contribution' ? (
        <section className={cn('mk-dir-exp__panel', expStyles.panel)}>
          {draft.experience?.trim() ? (
            <p className="mk-dir-exp__recall">
              <span className="mk-dir-exp__recall-label">Lo que escribiste</span>
              {draft.experience}
            </p>
          ) : null}
          <h2 className={expStyles.question}>
            ¿Qué te gustaría aportar, cuidar o hacer posible para otras personas o tu entorno?
          </h2>
          <TextAreaField
            className={expStyles.writeField}
            label="¿Qué te gustaría aportar, cuidar o hacer posible para otras personas o tu entorno?"
            hideLabel
            rows={3}
            value={draft.contribution ?? ''}
            placeholder="Por ejemplo: querría hacer eso con personas que están empezando"
            onChange={(e) => patchDraft({ contribution: e.target.value })}
          />
        </section>
      ) : null}

      {step === 'connection' ? (
        <section className={cn('mk-dir-exp__panel', expStyles.panel)}>
          <h2 className={expStyles.question}>
            ¿Qué relación encuentras entre lo que viviste y lo que te gustaría aportar?
          </h2>
          {synthesis?.pair ? (
            <ul className="mk-dir-exp__supports">
              <li>
                <span className="mk-m-muted">{synthesis.pair.from.label}</span>
                <p className="mk-plans-body">{synthesis.pair.from.text}</p>
              </li>
              <li>
                <span className="mk-m-muted">{synthesis.pair.to.label}</span>
                <p className="mk-plans-body">{synthesis.pair.to.text}</p>
              </li>
            </ul>
          ) : (
            <p className="mk-m-field-help">Todavía no hay dos respuestas que poner lado a lado. Puedes escribir igual lo que veas o continuar.</p>
          )}
          <TextAreaField
            id="dir-exp-connection"
            className={expStyles.writeField}
            label={<>Si ves una relación, escríbela con tus palabras <span className={styles.optional}>Opcional</span></>}
            rows={3}
            value={draft.connection ?? ''}
            onChange={(e) => patchDraft({ connection: e.target.value, connectionRejected: false })}
          />
          {synthesis?.pair ? (
            <Button
              aria-pressed={Boolean(draft.connectionRejected)}
              onClick={() => patchDraft({ connection: '', connectionRejected: !draft.connectionRejected })}
            >
              No veo relación entre estas respuestas
            </Button>
          ) : null}
        </section>
      ) : null}

      {step === 'synthesis' ? (
        <SynthesisStep
          draft={draft}
          synthesis={synthesis}
          busy={busy}
          onPatch={patchDraft}
          onPersist={(patch, next) => persist(patch, next)}
          onSaveCard={(publish) => void saveExplorationCard(publish)}
        />
      ) : null}

      {step === 'trial' ? (
        <TrialStep
          draft={draft}
          learning={view?.learning ?? null}
          busy={busy}
          onPatch={patchDraft}
          onPersist={(patch, next) => persist(patch, next)}
          onSaveCard={() => void saveExplorationCard(false)}
          onDesign={() => goToDesign()}
        />
      ) : null}

      {step === 'done' ? (
        <SavedExploration
          draft={draft}
          busy={busy}
          onPatch={patchDraft}
          onPersist={(patch, next) => persist(patch, next)}
          onDirection={() => void saveExplorationCard(true)}
          onDesign={() => goToDesign()}
        />
      ) : null}

      {error ? <p className="mk-m-error" role="alert">{error}</p> : null}

      {step !== 'intro' && step !== 'synthesis' && step !== 'trial' && step !== 'done' ? (
        <div className={expStyles.foot}>
          <div className={expStyles.savedRow} aria-live="polite">
            {savedNotice ? (
              <p className={expStyles.savedPill} role="status">{savedNotice}</p>
            ) : null}
          </div>
          <div className={styles.nav} role="navigation" aria-label="Pasos de la exploración">
            {!busy && !canAdvance(step, draftRef.current ?? draft, sources) && BLOCKED_HINT[step] ? (
              <p id="dir-exp-continue-hint" className={styles.navHint}>{BLOCKED_HINT[step]}</p>
            ) : null}
            <Button disabled={busy} onClick={() => void goBack()}>
              Anterior
            </Button>
            <Button
              variant="primary"
              size="lg"
              block
              className={styles.navNext}
              loading={busy}
              loadingLabel="Guardando…"
              disabled={!canAdvance(step, draftRef.current ?? draft, sources)}
              aria-describedby={!busy && !canAdvance(step, draftRef.current ?? draft, sources) && BLOCKED_HINT[step] ? 'dir-exp-continue-hint' : undefined}
              onClick={() => void goNext()}
            >
              Continuar
            </Button>
          </div>
        </div>
      ) : null}

      {step === 'synthesis' || step === 'trial' || step === 'done' ? (
        savedNotice ? <p className="mk-m-success" role="status">{savedNotice}</p> : null
      ) : null}

      <BottomSheet
        open={exitOpen}
        onOpenChange={(next) => { if (!next) setExitOpen(false); }}
        title="¿Cambiar la forma de empezar?"
        description="Tu avance queda guardado hasta el último paso que completaste. Lo que escribiste en este paso sin continuar no se guarda."
        actions={(
          <>
            <Button variant="primary" block onClick={() => { setExitOpen(false); onExit(); }}>
              Cambiar forma de empezar
            </Button>
            <Button block onClick={() => setExitOpen(false)}>
              Seguir explorando
            </Button>
          </>
        )}
      />

    </div>
  );
}
