'use client';

import { useEffect, useState } from 'react';
import { IkigaiCircles } from '@/features/ikigai/ikigai-circles';
import { ResultNextActions } from '@/features/ikigai/ResultNextActions';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField } from '@/components/ui/Field';
import { IkigaiLensMark } from '@/features/ikigai/lens-mark';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import type {
  ExperimentContext,
  IkigaiDefinition,
  IkigaiFieldKey,
  IkigaiNextExperiment,
  IkigaiResult,
} from '@/lib/ikigai-api';
import styles from './ResultNextActions.module.css';
import { trackIkigai } from '@/lib/ikigai-ui/analytics';
import {
  ANSWERS_FRAME,
  EXPERIMENT_ACTION,
  EXPERIMENT_ACTION_PLACEHOLDER,
  EXPERIMENT_FOCUS,
  EXPERIMENT_FOCUS_PLACEHOLDER,
  EXPERIMENT_HORIZON_NOTE,
  EXPERIMENT_LEAD,
  EXPERIMENT_SAVE,
  EXPERIMENT_SAVED,
  EXPERIMENT_SIGNAL,
  EXPERIMENT_SIGNAL_PLACEHOLDER,
} from '@/lib/ikigai-ui/copy';
import {
  BAND_LABELS,
  clusterSignals,
  criterionBand,
  discoveryNotes,
  FIELD_STEPS,
  fieldTitle,
  speakOfDirection,
  type SignalBlock,
} from '@/lib/ikigai-ui/format';

const EMPTY_LENSES_PREFIX = 'Todavía sin piezas:';
const UNTOUCHED_PREFIX = 'Esta dirección todavía no toca:';

function lensList(definition: IkigaiDefinition, keys: IkigaiFieldKey[]) {
  return keys.map((key) => fieldTitle(definition, key).toLowerCase()).join(', ');
}

type PieceRow = { id: string; text: string; key: IkigaiFieldKey };

function PieceRows({ definition, rows }: { definition: IkigaiDefinition; rows: PieceRow[] }) {
  return (
    <ul className="ik-rpieces">
      {rows.map((row) => (
        <li key={row.id}>
          <IkigaiLensMark field={row.key} size={16} />
          <span>
            <span className="ik-rpieces__text">{row.text}</span>
            <span className="ik-rpieces__field">{fieldTitle(definition, row.key)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function SignalList({ blocks }: { blocks: SignalBlock[] }) {
  return (
    <ul className="ik-notes">
      {blocks.map((block, index) =>
        block.kind === 'areas' ? (
          <li key={`${block.lead}-${index}`}>
            <p>{block.lead}</p>
            <div className="ik-notes__chips">
              {block.titles.map((title) => (
                <span key={title}>{title}</span>
              ))}
            </div>
          </li>
        ) : (
          <li key={block.key}>
            <p>{block.text}</p>
          </li>
        ),
      )}
    </ul>
  );
}

function OtherDirections({
  definition,
  hypotheses,
  fieldOf,
}: {
  definition: IkigaiDefinition;
  hypotheses: IkigaiResult['hypotheses'];
  fieldOf: Map<string, IkigaiFieldKey>;
}) {
  return (
    <div className="ik-others">
      {hypotheses.map((hyp) => (
        <article className="ik-other" key={hyp.id}>
          <p className="ik-other__text">{hyp.text}</p>
          <PieceRows
            definition={definition}
            rows={(hyp.linkedItems ?? []).flatMap((item) => {
              const key = fieldOf.get(item.id);
              return key ? [{ id: item.id, text: item.text, key }] : [];
            })}
          />
        </article>
      ))}
    </div>
  );
}

export function ResultView({
  sessionId,
  result,
  definition,
  experiment = { state: 'NONE' },
  sessionOwned = false,
  persisted = true,
  onReopen,
  onSaveExperiment,
  busy,
  error,
}: {
  sessionId?: string;
  result: IkigaiResult;
  revision: number;
  definition: IkigaiDefinition;
  experiment?: ExperimentContext;
  sessionOwned?: boolean;
  persisted?: boolean;
  onReopen: () => void;
  onSaveExperiment: (body: Omit<IkigaiNextExperiment, 'savedAt' | 'reviewStatus'>) => Promise<void>;
  busy?: boolean;
  error?: string | null;
}) {
  const { status } = useAuthSession();
  const isMember = status === 'authenticated';
  const usableHypotheses = result.hypotheses.filter((hyp) => hyp.text.trim());
  const initialChosen =
    (result.selectedHypothesisId
      && usableHypotheses.some((hyp) => hyp.id === result.selectedHypothesisId)
      ? result.selectedHypothesisId
      : usableHypotheses.length === 1
        ? usableHypotheses[0].id
        : null);
  const [chosenId, setChosenId] = useState<string | null>(initialChosen);
  const primary = result.selectedHypothesisId
    ? (result.hypotheses.find((hyp) => hyp.id === result.selectedHypothesisId) ?? null)
    : null;
  const chosen = usableHypotheses.find((hyp) => hyp.id === chosenId) ?? primary;
  const others = result.hypotheses.filter((hyp) => hyp.id !== primary?.id);
  const live = experiment.state === 'NONE' ? null : experiment.experiment;
  const experimentForChosen =
    live && chosen && live.hypothesisId === chosen.id ? live : null;
  const needsReview = experiment.state === 'NEEDS_REVIEW' && Boolean(experimentForChosen);
  const [focus, setFocus] = useState(experimentForChosen?.focus ?? '');
  const [horizon, setHorizon] = useState<30 | 60 | 90>(experimentForChosen?.horizonDays ?? 30);
  const [action, setAction] = useState(experimentForChosen?.action ?? '');
  const [signal, setSignal] = useState(experimentForChosen?.signal ?? '');
  const [saved, setSaved] = useState(experiment.state === 'CURRENT' && Boolean(experimentForChosen));
  const [showExperiment, setShowExperiment] = useState(Boolean(experimentForChosen));

  useEffect(() => {
    trackIkigai('result_viewed');
  }, []);

  useEffect(() => {
    const liveRow = experiment.state === 'NONE' ? null : experiment.experiment;
    const match = liveRow && chosenId && liveRow.hypothesisId === chosenId ? liveRow : null;
    setFocus(match?.focus ?? '');
    setHorizon(match?.horizonDays ?? 30);
    setAction(match?.action ?? '');
    setSignal(match?.signal ?? '');
    setSaved(experiment.state === 'CURRENT' && Boolean(match));
    setShowExperiment(Boolean(match));
  }, [chosenId, experiment]);

  const material = FIELD_STEPS.map((key) => ({
    key,
    items: result.material.fields.find((row) => row.key === key)?.items ?? [],
  }));
  const fieldOf = new Map<string, IkigaiFieldKey>(
    material.flatMap(({ key, items }) => items.map((item) => [item.id, key] as const)),
  );
  const circleCounts = {
    PASION: material.find((row) => row.key === 'PASION')?.items.length ?? 0,
    CAPACIDAD: material.find((row) => row.key === 'CAPACIDAD')?.items.length ?? 0,
    NECESIDAD: material.find((row) => row.key === 'NECESIDAD')?.items.length ?? 0,
    VALOR: material.find((row) => row.key === 'VALOR')?.items.length ?? 0,
  };
  const circleUnclear = {
    PASION: result.fieldClarity?.PASION === 'UNCLEAR' && circleCounts.PASION === 0,
    CAPACIDAD: result.fieldClarity?.CAPACIDAD === 'UNCLEAR' && circleCounts.CAPACIDAD === 0,
    NECESIDAD: result.fieldClarity?.NECESIDAD === 'UNCLEAR' && circleCounts.NECESIDAD === 0,
    VALOR: result.fieldClarity?.VALOR === 'UNCLEAR' && circleCounts.VALOR === 0,
  };
  const circleMarkers = result.hypotheses.map((hyp, index) => ({
    id: hyp.id,
    index: index + 1,
    fields: FIELD_STEPS.filter((key) => hyp.coverage[key]),
  }));
  const [focusField, setFocusField] = useState<IkigaiFieldKey | null>(null);
  const focusedMaterial = focusField ? material.find((m) => m.key === focusField) ?? null : null;
  const FIELD_ACCENTS: Record<IkigaiFieldKey, string> = {
    PASION: '#aaa0df',
    CAPACIDAD: '#82b3cf',
    NECESIDAD: '#82c7a7',
    VALOR: '#d6b478',
  };
  const circleMap = (
    <div className="ik-result-map" style={{ display: 'grid', gap: 12 }}>
      <IkigaiCircles
        definition={definition}
        counts={circleCounts}
        unclear={circleUnclear}
        markers={circleMarkers}
        activeId={result.selectedHypothesisId}
        focus={focusField}
        interactive={false}
        reached={[...FIELD_STEPS]}
      />
      <div
        role="group"
        aria-label="Perspectivas de tu IKIGAI"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}
      >
        {FIELD_STEPS.map((key) => {
          const active = focusField === key;
          const color = FIELD_ACCENTS[key];
          const count = circleCounts[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setFocusField((cur) => (cur === key ? null : key))}
              style={{
                display: 'grid',
                gap: 2,
                textAlign: 'left',
                padding: '10px 12px',
                minHeight: 48,
                borderRadius: 12,
                border: active ? `1px solid ${color}` : '1px solid rgba(255, 255, 255, 0.08)',
                background: active ? 'rgba(255, 255, 255, 0.05)' : '#14161a',
                color: '#f4f0e8',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 620, color }}>{fieldTitle(definition, key)}</span>
              <span style={{ fontSize: 11.5, color: '#a4a7b0' }}>
                {count === 0 ? 'Sin ideas registradas' : count === 1 ? '1 idea' : `${count} ideas`}
              </span>
            </button>
          );
        })}
      </div>
      <p className={styles.caption}>
        El diagrama es una herramienta visual de MK. Encontrar sentido no exige monetizar tu propósito.
      </p>
      {focusedMaterial ? (
        <div
          aria-live="polite"
          style={{
            padding: '12px 14px',
            borderRadius: 12,
            border: `1px solid ${FIELD_ACCENTS[focusedMaterial.key]}55`,
            background: '#14161a',
            display: 'grid',
            gap: 6,
          }}
        >
          <strong style={{ fontSize: 13, color: FIELD_ACCENTS[focusedMaterial.key] }}>
            {fieldTitle(definition, focusedMaterial.key)}
          </strong>
          {focusedMaterial.items.length > 0 ? (
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: '#f4f0e8' }}>
              {focusedMaterial.items.map((item) => item.text).join(' · ')}
            </p>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: '#a4a7b0' }}>
              Todavía no anotaste ideas en esta perspectiva.
            </p>
          )}
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: 12.5, color: '#a4a7b0' }}>
          Selecciona una perspectiva para consultar las ideas que anotaste.
        </p>
      )}
    </div>
  );

  if (!primary) {
    const collected = material.filter((row) => row.items.length > 0);
    const emptyKeys = material.filter((row) => row.items.length === 0).map((row) => row.key);
    const tensions = result.tensions.filter(
      (tension) =>
        !(tension.ruleId === 'T_FIELD_EMPTY' && tension.fieldKey && emptyKeys.includes(tension.fieldKey)),
    );
    const tensionTexts = new Set(tensions.map((tension) => tension.text));
    const questions = [...new Set(result.openQuestions)]
      .filter((note) => !tensionTexts.has(note))
      .map(speakOfDirection);

    return (
      <>
        <h1 className="ik-hero-title">Esto es lo que recogiste.</h1>
        <p className="font-body-md ik-support">Todavía sin dirección elegida. Eso también es información útil.</p>
        {circleMap}

        <section className="ik-rsec">
          <h2>Las piezas que recogiste</h2>
          {collected.length > 0 ? (
            <div className="ik-rcard">
              <PieceRows
                definition={definition}
                rows={collected.flatMap(({ key, items }) => items.map((item) => ({ ...item, key })))}
              />
            </div>
          ) : (
            <p className="ik-hint">Todavía no hay piezas en el mapa.</p>
          )}
          {collected.length > 0 && emptyKeys.length > 0 ? (
            <p className="ik-rsec__foot">
              {EMPTY_LENSES_PREFIX} {lensList(definition, emptyKeys)}.
            </p>
          ) : null}
        </section>

        {tensions.length ? (
          <section className="ik-rsec">
            <h2>Qué aparece al mirar el conjunto</h2>
            <SignalList blocks={clusterSignals(tensions, definition)} />
            <p className="ik-rsec__foot">Un hueco o una incertidumbre. No significa que algo esté mal.</p>
          </section>
        ) : null}

        {result.convergences.patternNote ? (
          <p className="font-body-md ik-support">{speakOfDirection(result.convergences.patternNote)}</p>
        ) : null}

        {result.hypotheses.length ? (
          <details className={styles.fold}>
            <summary>Posibilidades guardadas</summary>
            <OtherDirections definition={definition} hypotheses={result.hypotheses} fieldOf={fieldOf} />
          </details>
        ) : null}

        {questions.length ? (
          <details className={styles.fold}>
            <summary>Qué falta descubrir</summary>
            <ul className="ik-notes ik-notes--ask">
              {questions.map((note) => (
                <li key={note}>
                  <p>{note}</p>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <ResultNextActions
          sessionId={sessionId}
          sessionOwned={sessionOwned}
          isMember={isMember}
          hypotheses={usableHypotheses}
          chosenId={chosenId}
          onChoose={setChosenId}
          experiment={experiment}
          persisted={persisted}
        />

        <div className="ik-rend">
          <Button variant="primary" size="lg" block onClick={onReopen}>
            Volver a explorar
          </Button>
          <ButtonLink href="/ikigai/empezar" variant="secondary" block>
            Terminar por ahora
          </ButtonLink>
        </div>
      </>
    );
  }

  const linkedRows: PieceRow[] = (primary.linkedItems ?? []).flatMap((item) => {
    const key = fieldOf.get(item.id);
    return key ? [{ id: item.id, text: item.text, key }] : [];
  });
  const untouchedKeys = FIELD_STEPS.filter((key) => !primary.coverage[key]);

  const tensions = result.tensions.filter(
    (tension) =>
      (!tension.hypothesisId || tension.hypothesisId === primary.id) &&
      !(tension.ruleId === 'T_HYP_GAP' && tension.fieldKey && untouchedKeys.includes(tension.fieldKey)),
  );
  const tensionTexts = new Set(tensions.map((tension) => tension.text));
  const ownQuestion = (note: string) => {
    const match = /hipótesis (\d+)/i.exec(note);
    return !match || Number(match[1]) === primary.index;
  };
  const discoveries = [...new Set([...discoveryNotes(result), ...result.openQuestions.filter(ownQuestion)])]
    .filter((note) => !tensionTexts.has(note))
    .map(speakOfDirection);
  const bands = (['solid', 'uncertain', 'needs', 'unknown'] as const).map((band) => ({
    band,
    items: primary.criteria.filter((criterion) => criterionBand(criterion.value) === band),
  }));

  const canSave = Boolean(focus.trim() && action.trim() && signal.trim());

  return (
    <>
      <h1 className="ik-hero-title">Lo que empieza a tomar sentido.</h1>
      <p className="font-body-md ik-support">Una síntesis personal para explorar, no una etiqueta definitiva ni una evaluación.</p>
      {circleMap}

      <section className="ik-rsec">
        <h2>Tu síntesis personal</h2>
        <article className="ik-rcard ik-rcard--lead">
          <p className="ik-rlead" style={{ fontFamily: 'var(--font-editorial)' }}>«{primary.text}»</p>
          <h3 className="ik-rcard__label">Las ideas que conecta</h3>
          <PieceRows definition={definition} rows={linkedRows} />
          {untouchedKeys.length > 0 ? (
            <p className="ik-rcard__foot">
              {UNTOUCHED_PREFIX} {lensList(definition, untouchedKeys)}.
            </p>
          ) : null}
        </article>
      </section>

      <details className={styles.fold}>
        <summary>Cómo se ve hoy</summary>
        <p className="ik-rsec__lead">{ANSWERS_FRAME}.</p>
        <div className="ik-rcard ik-read">
          {bands.map(({ band, items }) =>
            items.length ? (
              <div className={`ik-read__band is-${band}`} key={band}>
                <h3>
                  <span className="ik-read__dot" aria-hidden />
                  {BAND_LABELS[band]}
                </h3>
                <ul>
                  {items.map((criterion) => (
                    <li key={criterion.key}>
                      <span className="ik-read__name">{criterion.label}</span>
                      <span className="ik-read__answer">{criterion.answerLabel}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      </details>

      {tensions.length ? (
        <details className={styles.fold}>
          <summary>Qué aparece al mirar el conjunto</summary>
          <SignalList blocks={clusterSignals(tensions, definition)} />
          <p className="ik-rsec__foot">Un hueco o una incertidumbre. No significa que algo esté mal.</p>
        </details>
      ) : null}

      {discoveries.length ? (
        <details className={styles.fold}>
          <summary>Qué falta descubrir</summary>
          <ul className="ik-notes ik-notes--ask">
            {discoveries.map((note) => (
              <li key={note}>
                <p>{note}</p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {others.length ? (
        <details className={styles.fold}>
          <summary>Otras direcciones que aparecieron</summary>
          <OtherDirections definition={definition} hypotheses={others} fieldOf={fieldOf} />
        </details>
      ) : null}

      {needsReview ? (
        <p className="ik-hint">
          Este experimento necesita revisión. Conservamos lo que escribiste; revísalo antes de volver a usarlo.
        </p>
      ) : null}
      {showExperiment && chosen ? (
        <section className="ik-experiment">
          <h2>Ponla a prueba</h2>
          <p className="ik-experiment__lead">{EXPERIMENT_LEAD}</p>
          <p className="ik-note">Durante</p>
          <ChoiceGroup value={String(horizon)} onValueChange={(next) => setHorizon(Number(next) as 30 | 60 | 90)} aria-label="Duración">
            {([30, 60, 90] as const).map((days) => (
              <ChoiceOption key={days} value={String(days)} title={`${days} días`} />
            ))}
          </ChoiceGroup>
          <p className="ik-experiment__note">{EXPERIMENT_HORIZON_NOTE}</p>
          <TextAreaField
            id="exp-action"
            label={EXPERIMENT_ACTION}
            maxLength={280}
            placeholder={EXPERIMENT_ACTION_PLACEHOLDER}
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
          <TextAreaField
            id="exp-focus"
            label={EXPERIMENT_FOCUS}
            maxLength={200}
            placeholder={EXPERIMENT_FOCUS_PLACEHOLDER}
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
          />
          <TextAreaField
            id="exp-signal"
            label={EXPERIMENT_SIGNAL}
            maxLength={200}
            placeholder={EXPERIMENT_SIGNAL_PLACEHOLDER}
            value={signal}
            onChange={(e) => setSignal(e.target.value)}
          />
          {error ? (
            <p className="ik-warn" role="alert">
              {error}
            </p>
          ) : null}
          {!canSave ? <p className="ik-experiment__note">Completa los tres campos para guardar.</p> : null}
          <Button
            variant="primary"
            size="lg"
            block
            disabled={!canSave || busy}
            loading={busy}
            loadingLabel="Guardando…"
            onClick={() => {
              void onSaveExperiment({
                hypothesisId: chosen.id,
                focus: focus.trim(),
                horizonDays: horizon,
                action: action.trim(),
                signal: signal.trim(),
              }).then(() => {
                setSaved(true);
                trackIkigai('experiment_saved');
              });
            }}
          >
            {EXPERIMENT_SAVE}
          </Button>
          {saved ? (
            <div className="ik-after">
              <p className="ik-hint">{EXPERIMENT_SAVED}</p>
            </div>
          ) : null}
        </section>
      ) : null}

      <ResultNextActions
        sessionId={sessionId}
        sessionOwned={sessionOwned}
        isMember={isMember}
        hypotheses={usableHypotheses}
        chosenId={chosenId}
        onChoose={setChosenId}
        experiment={experiment}
        persisted={persisted}
        onTryExperiment={() => setShowExperiment(true)}
      />

      <div className={`ik-rend${showExperiment ? '' : ' ik-rend--tight'}`}>
        <Button variant="ghost" onClick={onReopen}>
          Volver a explorar
        </Button>
      </div>
    </>
  );
}
