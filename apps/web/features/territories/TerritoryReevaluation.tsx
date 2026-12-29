'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, Check, RefreshCw } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  abandonTerritoryReevaluation,
  confirmTerritoryReevaluation,
  fetchTerritoryReevaluation,
  JourneyApiError,
  saveTerritoryAnswer,
  type TerritoryReevaluationView,
} from '@/lib/journey-api';
import { MemberPage } from '@/components/member/MemberPage';
import { Button, ButtonLink } from '@/components/ui/Button';
import { savedDateLabel } from '@/lib/direction-ui';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField } from '@/components/ui/Field';
import styles from './TerritoryReevaluation.module.css';

const TERRITORIES = [
  { id: 'MENTALIDAD', title: 'Mentalidad' },
  { id: 'RELACIONES', title: 'Relaciones' },
  { id: 'FINANZAS', title: 'Finanzas' },
  { id: 'SALUD_FISICA', title: 'Salud física' },
] as const;

const EXCEPTION_LABEL: Record<string, string> = {
  UNKNOWN: 'No lo sé',
  NOT_APPLICABLE: 'No aplica',
  DECLINED: 'Prefiero no responder',
  PENDING: 'Lo dejo pendiente',
};

type QuestionItem = TerritoryReevaluationView['questions'][number];

function formatAnswerDisplay(
  question: QuestionItem,
  state: { value: string | null; values?: string[]; exception: string | null } | null,
): string {
  if (!state) return 'Sin respuesta';
  if (state.exception) return EXCEPTION_LABEL[state.exception] ?? state.exception;
  if (question.mode === 'MULTI') {
    const vals = state.values?.length ? state.values : [];
    if (vals.length === 0) return 'Sin respuesta';
    return vals
      .map((v) => question.options.find((o) => o.value === v)?.text ?? v)
      .join(', ');
  }
  if (!state.value) return 'Sin respuesta';
  if (question.mode === 'SINGLE') {
    const opt = question.options.find((o) => o.value === state.value);
    if (opt) return opt.text;
  }
  return state.value;
}

function isQuestionChanged(question: QuestionItem): boolean {
  if (!question.draft) return false;
  const next = question.draft.exception ?? question.draft.value;
  const prior = question.prior.exception ?? question.prior.value;
  return next !== prior;
}

export function TerritoryReevaluation() {
  const [territory, setTerritory] = useState<string | null>(null);
  const [view, setView] = useState<TerritoryReevaluationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const params = useSearchParams();
  const seeded = useRef(false);

  useEffect(() => {
    if (view) headingRef.current?.focus();
  }, [view]);

  useEffect(() => {
    if (seeded.current) return;
    const requested = params.get('territorio');
    if (!requested || !TERRITORIES.some((item) => item.id === requested)) return;
    seeded.current = true;
    setTerritory(requested);
    void load(requested);
  }, [params]);

  const load = async (nextTerritory: string) => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para revisar un ámbito.');
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      setView(await fetchTerritoryReevaluation(token, nextTerritory));
      setReviewing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar el ámbito.');
    } finally {
      setBusy(false);
    }
  };

  const saveQuestion = async (payload: {
    sourceRef: string;
    value: string | null;
    values: string[] | null;
    exception: string | null;
    expectedRevision: number | null;
  }): Promise<{ ok: boolean; conflict?: boolean; message?: string }> => {
    const token = getAccessToken();
    if (!token || !view) return { ok: false, message: 'Sesión no disponible.' };
    setBusy(true);
    setStatus(null);
    try {
      await saveTerritoryAnswer(token, view.territory, payload);
      setView(await fetchTerritoryReevaluation(token, view.territory));
      setStatus('Respuesta guardada en el borrador. La lectura confirmada no cambió.');
      return { ok: true };
    } catch (err) {
      const conflict = err instanceof JourneyApiError && err.status === 409;
      const message = err instanceof Error ? err.message : 'No pudimos guardar la respuesta.';
      setStatus(message);
      return { ok: false, conflict, message };
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    const token = getAccessToken();
    if (!token || !view) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await confirmTerritoryReevaluation(token, view.territory);
      setView(await fetchTerritoryReevaluation(token, view.territory));
      setReviewing(false);
      setStatus(
        result.repeated
          ? 'Ese registro de evolución ya estaba confirmado.'
          : result.appliedToQuestionnaire
            ? 'Registro de evolución guardado. La respuesta anterior quedó en el historial. No hay un puntaje nuevo del ámbito.'
            : 'Registro de evolución guardado como evidencia de este ámbito. No había un cuestionario abierto que actualizar.',
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No pudimos guardar tu evolución.');
    } finally {
      setBusy(false);
    }
  };

  const abandon = async () => {
    const token = getAccessToken();
    if (!token || !view) return;
    setBusy(true);
    try {
      await abandonTerritoryReevaluation(token, view.territory);
      setView(await fetchTerritoryReevaluation(token, view.territory));
      setReviewing(false);
      setStatus('Borrador abandonado. La lectura confirmada sigue igual.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No pudimos abandonar el borrador.');
    } finally {
      setBusy(false);
    }
  };

  const changes = view?.questions.filter(isQuestionChanged) ?? [];

  return (
    <MemberPage title="Actualizar mi lectura personal">
      <div className={styles.stack}>
        <section className={styles.card} aria-labelledby="reeval-choose">
          <div className={styles.cardHead}>
            <h2 id="reeval-choose" className={styles.sectionTitle}>Selecciona un ámbito</h2>
            <p className={styles.body}>
              Actualiza solo las preguntas de un ámbito sin repetir todo el cuestionario. Puedes guardar un borrador y retomarlo después.
            </p>
          </div>
          <ChoiceGroup
            value={territory}
            onValueChange={(next) => {
              setTerritory(next);
              void load(next);
            }}
            aria-label="Ámbito a revisar"
          >
            {TERRITORIES.map((item) => (
              <ChoiceOption key={item.id} value={item.id} title={item.title} />
            ))}
          </ChoiceGroup>
          <div className={styles.actions}>
            <ButtonLink variant="secondary" href="/explorar">Volver a Mi vida</ButtonLink>
            <ButtonLink variant="ghost" href="/memoria">Ver Mi recorrido</ButtonLink>
          </div>
          {error ? <p className={styles.alert} role="alert">{error}</p> : null}
        </section>

        {view ? (
          <section className={styles.card} aria-labelledby="reeval-work">
            <div className={styles.workHeader}>
              <div>
                <p className={styles.eyebrow}>Ámbito en revisión</p>
                <h2 id="reeval-work" ref={headingRef} tabIndex={-1} className={styles.sectionTitle}>
                  {view.label}
                </h2>
              </div>
              <div className={styles.draftMeta}>
                <span className={changes.length > 0 ? styles.badgeGold : styles.badgeMuted}>
                  {changes.length === 0
                    ? 'Sin cambios en borrador'
                    : `${changes.length} cambio${changes.length === 1 ? '' : 's'} en borrador`}
                </span>
              </div>
            </div>

            <p className={styles.body}>
              Puedes volver a explorar este ámbito. Las respuestas anteriores se conservan. El borrador no cambia la lectura vigente hasta que guardes tu evolución.
            </p>
            {view.latestCut?.createdAt ? (
              <p className={styles.body}>Última actualización de este ámbito: {savedDateLabel(view.latestCut.createdAt)}.</p>
            ) : (
              <p className={styles.body}>Todavía no hay una actualización guardada de este ámbito.</p>
            )}
            {view.draft ? (
              <p className={styles.body}>Tienes un borrador en curso. Puedes retomarlo aquí.</p>
            ) : (
              <p className={styles.body}>Al guardar una respuesta se abre un borrador. Consultar este ámbito no crea una reevaluación nueva.</p>
            )}
            {view.canApplyToQuestionnaire === false ? (
              <div className={styles.notice} role="note">
                <AlertCircle size={16} aria-hidden />
                <div>
                  <p className={styles.noticeTitle}>Sin sesión de cuestionario vigente</p>
                  <p className={styles.body}>
                    Guardar tu evolución conservará este ámbito como evidencia sin modificar una lectura global. Si quieres abrir el cuestionario completo, hazlo desde{' '}
                    <a className={styles.inlineLink} href="/diagnostico?alcance=general">Cuestionario</a>.
                  </p>
                </div>
              </div>
            ) : null}

            <details className={styles.disclosure}>
              <summary>Alcance y límites de esta revisión</summary>
              <div className={styles.disclosureBody}>
                <p className={styles.body}>{view.why}</p>
                <p className={styles.body}>{view.limits}</p>
              </div>
            </details>

            {view.questions.length === 0 ? (
              <p className={styles.body}>Este ámbito no tiene preguntas en el catálogo actual.</p>
            ) : (
              <div className={styles.questionList}>
                {view.questions.map((question, index) => (
                  <QuestionEditor
                    key={`${view.territory}:${question.sourceRef}`}
                    index={index + 1}
                    total={view.questions.length}
                    question={question}
                    disabled={busy}
                    onSave={saveQuestion}
                    onReload={() => void load(view.territory)}
                  />
                ))}
              </div>
            )}

            {status ? (
              <p className={styles.statusBanner} role="status">
                {status}
              </p>
            ) : null}

            <div className={styles.confirmBar}>
              <div className={styles.actions}>
                <Button variant="secondary" disabled={!view.draft} onClick={() => setReviewing((prev) => !prev)}>
                  {reviewing ? 'Ocultar resumen' : 'Revisar cambios'}
                </Button>
                <Button variant="primary" disabled={changes.length === 0} loading={busy} onClick={() => void confirm()}>
                  Guardar mi lectura actual
                </Button>
                <Button variant="ghost" disabled={!view.draft} onClick={() => void abandon()}>
                  Abandonar borrador
                </Button>
              </div>

              {reviewing ? (
                <div className={styles.reviewPanel}>
                  <p className={styles.reviewTitle}>
                    {changes.length === 0
                      ? 'Todavía no hay cambios respecto de la lectura actual.'
                      : `${changes.length} respuesta${changes.length === 1 ? '' : 's'} distinta${changes.length === 1 ? '' : 's'} listas para confirmar.`}
                  </p>
                  {changes.length > 0 ? (
                    <ul className={styles.diffList}>
                      {changes.map((question) => (
                        <li key={question.sourceRef} className={styles.diffItem}>
                          <p className={styles.diffQuestion}>{question.text}</p>
                          <div className={styles.diffValues}>
                            <span className={styles.diffFrom}>Antes: {formatAnswerDisplay(question, question.prior)}</span>
                            <span className={styles.diffTo}>Nuevo: {formatAnswerDisplay(question, question.draft)}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {view.comparison.allowed === false && view.comparison.reason ? (
                    <p className={styles.body}>{view.comparison.reason}</p>
                  ) : null}
                  {view.comparison.allowed && view.comparison.signals ? (
                    <p className={styles.body}>
                      Hay {view.comparison.signals.length} señales comparables. Es una diferencia entre dos registros de evolución, no una tendencia.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </MemberPage>
  );
}

function QuestionEditor({
  index,
  total,
  question,
  disabled,
  onSave,
  onReload,
}: {
  index: number;
  total: number;
  question: QuestionItem;
  disabled: boolean;
  onSave: (payload: {
    sourceRef: string;
    value: string | null;
    values: string[] | null;
    exception: string | null;
    expectedRevision: number | null;
  }) => Promise<{ ok: boolean; conflict?: boolean; message?: string }>;
  onReload: () => void;
}) {
  const serverSingle = question.draft?.value ?? (question.prior.exception ? '' : question.prior.value ?? '');
  const serverMulti = question.draft
    ? (question.draft.exception ? [] : question.draft.values ?? [])
    : (question.prior.exception ? [] : question.prior.values ?? []);
  const serverException = question.draft?.exception ?? question.prior.exception ?? '';

  const [value, setValue] = useState(serverSingle ?? '');
  const [multiValues, setMultiValues] = useState<string[]>(serverMulti);
  const [exception, setException] = useState(serverException ?? '');
  const [localError, setLocalError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);

  const serverRevision = question.draft?.revision ?? null;
  const lastRevisionRef = useRef<number | null>(serverRevision);

  useEffect(() => {
    if (lastRevisionRef.current !== serverRevision) {
      lastRevisionRef.current = serverRevision;
      setValue(serverSingle ?? '');
      setMultiValues(serverMulti);
      setException(serverException ?? '');
      setLocalError(null);
      setHasConflict(false);
    }
  }, [serverRevision, serverSingle, serverMulti, serverException]);

  const changed = isQuestionChanged(question);
  const isScale = question.mode === 'SINGLE' && (question.questionType === 'SCALE_1_5' || (question.options.length === 5 && question.options.every((o, i) => o.value === String(i + 1))));

  if (question.mode === 'READ_ONLY') {
    return (
      <article className={styles.questionCard}>
        <div className={styles.questionMeta}>
          <span className={styles.questionCounter}>Pregunta {index} de {total}</span>
          <span className={styles.badgeMuted}>Solo lectura</span>
        </div>
        <p className={styles.questionText}>{question.text}</p>
        <p className={styles.priorLine}>Se conserva: {formatAnswerDisplay(question, question.prior)}.</p>
      </article>
    );
  }

  const toggleMulti = (optionValue: string) => {
    setException('');
    setLocalError(null);
    setMultiValues((prev) => {
      if (prev.includes(optionValue)) {
        return prev.filter((item) => item !== optionValue);
      }
      if (question.maxSelections != null && prev.length >= question.maxSelections) {
        setLocalError(`Puedes elegir hasta ${question.maxSelections} opciones.`);
        return prev;
      }
      return [...prev, optionValue];
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    setHasConflict(false);

    if (!exception) {
      if (question.mode === 'MULTI' && multiValues.length === 0) {
        setLocalError('Elige al menos una opción o una excepción.');
        return;
      }
      if (question.mode === 'SINGLE' && !value) {
        setLocalError('Elige una opción o una excepción.');
        return;
      }
      if (question.mode === 'TEXT' && !value.trim()) {
        setLocalError('Escribe una respuesta o elige una excepción.');
        return;
      }
    }

    const res = await onSave({
      sourceRef: question.sourceRef,
      value: exception ? null : question.mode === 'MULTI' ? null : value,
      values: exception ? null : question.mode === 'MULTI' ? multiValues : null,
      exception: exception || null,
      expectedRevision: question.draft?.revision ?? null,
    });
    if (!res.ok) {
      setLocalError(res.message ?? 'No pudimos guardar esta respuesta.');
      if (res.conflict) setHasConflict(true);
    }
  };

  return (
    <form className={`${styles.questionCard} ${changed ? styles.questionCardChanged : ''}`} onSubmit={(e) => void handleSubmit(e)}>
      <div className={styles.questionMeta}>
        <span className={styles.questionCounter}>Pregunta {index} de {total}</span>
        {changed ? (
          <span className={styles.badgeGold}>Cambiada en borrador</span>
        ) : question.draft ? (
          <span className={styles.badgeMuted}>Guardada en borrador</span>
        ) : null}
      </div>

      <p className={styles.questionText}>{question.text}</p>

      <div className={styles.priorStrip}>
        <span className={styles.priorLabel}>Lectura anterior:</span>
        <span className={styles.priorValue}>{formatAnswerDisplay(question, question.prior)}</span>
      </div>

      {question.mode === 'TEXT' ? (
        <TextAreaField
          label="Tu respuesta actualizada"
          value={exception ? '' : value}
          onChange={(event) => {
            setException('');
            setValue(event.target.value);
          }}
        />
      ) : question.mode === 'MULTI' ? (
        <div className={styles.multiWrap}>
          <div className={styles.multiHead}>
            <span className={styles.helperText}>
              {question.maxSelections != null
                ? `Elige hasta ${question.maxSelections} opciones`
                : 'Puedes elegir más de una opción'}
            </span>
            <span className={styles.multiCount}>
              {exception
                ? 'Excepción activa'
                : question.maxSelections != null
                  ? `${multiValues.length} de ${question.maxSelections}`
                  : `${multiValues.length} elegida${multiValues.length === 1 ? '' : 's'}`}
            </span>
          </div>
          <div className={styles.optionStack} role="group" aria-label={question.text}>
            {question.options.map((option) => {
              const checked = !exception && multiValues.includes(option.value);
              const limitReached =
                !checked && question.maxSelections != null && multiValues.length >= question.maxSelections;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={disabled || limitReached}
                  className={`${styles.multiOption} ${checked ? styles.multiOptionSelected : ''}`}
                  onClick={() => toggleMulti(option.value)}
                >
                  <span className={styles.checkBox} aria-hidden>
                    {checked ? <Check size={14} strokeWidth={2.5} /> : null}
                  </span>
                  <span className={styles.optionLabel}>{option.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : isScale ? (
        <div className={styles.scaleWrap} role="radiogroup" aria-label={question.text}>
          <div className={styles.scaleRow}>
            {question.options.map((option) => {
              const selected = !exception && value === option.value;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  className={`${styles.scaleBtn} ${selected ? styles.scaleBtnSelected : ''}`}
                  onClick={() => {
                    setException('');
                    setValue(option.value);
                    setLocalError(null);
                  }}
                >
                  {option.value}
                </button>
              );
            })}
          </div>
          <div className={styles.scaleAnchors}>
            <span>{question.options[0]?.text}</span>
            <span>{question.options[question.options.length - 1]?.text}</span>
          </div>
        </div>
      ) : (
        <ChoiceGroup
          value={exception ? null : value || null}
          onValueChange={(next) => {
            setException('');
            setValue(next);
            setLocalError(null);
          }}
          aria-label={question.text}
        >
          {question.options.map((option) => (
            <ChoiceOption key={option.id} value={option.value} title={option.text} />
          ))}
        </ChoiceGroup>
      )}

      {question.exceptions.length > 0 ? (
        <details className={styles.exceptionFold} open={Boolean(exception)}>
          <summary>
            {exception ? `Excepción elegida: ${EXCEPTION_LABEL[exception] ?? exception}` : 'Prefiero otra opción o excepción'}
          </summary>
          <div className={styles.exceptionPills}>
            {question.exceptions.map((item) => {
              const active = exception === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  disabled={disabled}
                  className={`${styles.exceptionPill} ${active ? styles.exceptionPillActive : ''}`}
                  onClick={() => {
                    setException(active ? '' : item);
                    setLocalError(null);
                  }}
                >
                  {EXCEPTION_LABEL[item] ?? item}
                </button>
              );
            })}
          </div>
        </details>
      ) : null}

      {localError ? (
        <div className={styles.localError} role="alert">
          <span>{localError}</span>
          {hasConflict ? (
            <Button type="button" variant="ghost" onClick={onReload}>
              <RefreshCw size={14} aria-hidden /> Recargar ámbito
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className={styles.questionFoot}>
        <Button type="submit" variant="secondary" disabled={disabled}>
          Guardar en el borrador
        </Button>
      </div>
    </form>
  );
}
