'use client';

import { ChevronLeft } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField } from '@/components/ui/Field';
import { ReviewSummaryWidget, type ReviewSummaryEntry } from '@/components/widgets';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { designSaveError } from '@/lib/design-flow';
import { JourneyApiError } from '@/lib/journey-api';
import { addDays, formatWeekRange } from '@/lib/week-screen';
import { buildWeekAgenda } from '@/lib/life/week-agenda';
import { formatDurationLabel } from '@/lib/dates/calendar-clock';
import { computeWeekTimeDistribution } from '@/lib/dates/day-timeline';
import {
  fetchWeekPlanWeek,
  saveWeekOrganizationReview,
  type OrganizationReviewInput,
  type WeekPlanWeekView,
} from '@/lib/week-plan-api';
import styles from './OrganizationReview.module.css';

const OBSERVATIONS: { value: NonNullable<OrganizationReviewInput['resultObservation']>; label: string }[] = [
  { value: 'ACHIEVED', label: 'Sí, noté el resultado' },
  { value: 'PARTIAL', label: 'En parte' },
  { value: 'NOT', label: 'No esta vez' },
  { value: 'UNSURE', label: 'Todavía no lo sé' },
];

const PREPARE_NEXT: { value: NonNullable<OrganizationReviewInput['prepareNext']>; label: string }[] = [
  { value: 'CONTINUE', label: 'Seguir con la misma prioridad la semana siguiente' },
  { value: 'NEW_PRIORITY', label: 'Cambiar de prioridad' },
  { value: 'DESIGN', label: 'Llevar el cambio a Diseñar' },
];

function labelFor<T extends string>(rows: { value: T; label: string }[], value: T | null | undefined): string | null {
  if (!value) return null;
  return rows.find((row) => row.value === value)?.label ?? value;
}

export function OrganizationReviewScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const weekStart = searchParams.get('semana') ?? '';
  const [view, setView] = useState<WeekPlanWeekView | null>(null);
  const [loading, setLoading] = useState(Boolean(weekStart));
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [livedError, setLivedError] = useState('');
  const [obsError, setObsError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState<OrganizationReviewInput>({
    lived: null,
    improved: null,
    adjust: null,
    resultObservation: null,
    prepareNext: null,
  });

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !weekStart) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchWeekPlanWeek(token, weekStart);
      setView(data);
      const stored = data.organization?.organizationReview as OrganizationReviewInput | null;
      if (stored) {
        setReview(stored);
        setEditing(false);
      } else {
        setEditing(true);
      }
    } catch (err) {
      setLoadError(designSaveError(err, 'No pudimos abrir la revisión. Inténtalo nuevamente.'));
    } finally {
      setLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    void load();
  }, [load]);

  const weekHref = weekStart ? `/semana?semana=${encodeURIComponent(weekStart)}` : '/semana';
  const rangeLabel = weekStart ? formatWeekRange(weekStart, addDays(weekStart, 6)) : '';
  const outcome = view?.organization?.payload.result?.outcome?.trim() || null;
  const requiresResult = Boolean(
    outcome && ((view?.organization?.payload.newActions.length ?? 0) > 0 || view?.organization?.planId),
  );
  const alreadySaved = Boolean(view?.organization?.reviewCompletedAt);
  const hasOptionalNotes = Boolean(review.improved?.trim() || review.adjust?.trim());
  const weekEvidence = view?.organization
    ? (() => {
        const agenda = buildWeekAgenda(
          view.organization.payload,
          view.weekStart,
          view.today,
          view.catalog,
          view.previousWeekPayload,
        );
        return computeWeekTimeDistribution(agenda);
      })()
    : null;

  const save = async () => {
    const token = getAccessToken();
    if (!token || !weekStart) return;
    setError('');
    setSaveFailed(false);
    setLivedError('');
    setObsError('');

    if (requiresResult && !review.resultObservation) {
      setObsError('Elige cómo ves tu resultado para guardar la revisión.');
      document.getElementById('mk-or-observation')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (!review.lived?.trim()) {
      setLivedError('Escribe brevemente qué pudiste hacer esta semana.');
      document.getElementById('mk-or-lived')?.focus();
      return;
    }

    setSaving(true);
    try {
      await saveWeekOrganizationReview(token, weekStart, {
        review,
        prepareDraft: review.prepareNext === 'CONTINUE',
      });
      if (review.prepareNext === 'DESIGN') router.push('/disenar');
      else if (review.prepareNext === 'NEW_PRIORITY') router.push('/semana/organizar?paso=2');
      else router.push(weekHref);
    } catch (err) {
      if (err instanceof JourneyApiError) {
        if (err.code === 'MISSING_LIVED') {
          setLivedError('Escribe brevemente qué pudiste hacer esta semana.');
          document.getElementById('mk-or-lived')?.focus();
          return;
        }
        if (err.code === 'MISSING_RESULT_OBSERVATION') {
          setObsError('Elige cómo ves tu resultado para guardar la revisión.');
          document.getElementById('mk-or-observation')?.scrollIntoView({ block: 'center' });
          return;
        }
      }
      setSaveFailed(true);
      setError(designSaveError(err, 'No pudimos guardar. Tus respuestas siguen aquí.'));
      window.requestAnimationFrame(() => document.getElementById('org-review-error')?.focus());
    } finally {
      setSaving(false);
    }
  };

  if (!weekStart) {
    return (
      <MemberPage bare title="Revisa tu organización">
        <div className={styles.flow}>
          <header className={styles.head}>
            <ButtonLink variant="ghost" className={styles.back} href="/semana" aria-label="Volver a Semana">
              <ChevronLeft size={18} aria-hidden />
              Semana
            </ButtonLink>
            <h1 className={styles.title}>Revisa tu organización</h1>
          </header>
          <p className={styles.body}>Elige una semana desde Semana.</p>
          <ButtonLink href="/semana" className={styles.alignStart}>Volver a Semana</ButtonLink>
        </div>
      </MemberPage>
    );
  }

  return (
    <MemberPage bare title="Revisa tu organización">
      <div className={styles.flow}>
        <header className={styles.head}>
          <ButtonLink variant="ghost" className={styles.back} href={weekHref} aria-label="Volver a Semana">
            <ChevronLeft size={18} aria-hidden />
            Semana
          </ButtonLink>
          <h1 className={styles.title}>Revisa tu organización</h1>
          {rangeLabel ? <p className={styles.range}>{rangeLabel}</p> : null}
        </header>

        {loading ? <MemberLoading label="Cargando la revisión" lines={2} /> : null}

        {!loading && loadError ? (
          <div className={styles.section}>
            <p className={styles.error} role="alert">{loadError}</p>
            <Button variant="primary" className={styles.alignStart} onClick={() => void load()}>Reintentar</Button>
          </div>
        ) : null}

        {!loading && !loadError && !view?.organization ? (
          <div className={styles.section}>
            <p className={styles.body}>Esta semana no tiene una organización confirmada para revisar.</p>
            <ButtonLink href={weekHref} className={styles.alignStart}>Volver a Semana</ButtonLink>
          </div>
        ) : null}

        {!loading && !loadError && view?.organization ? (
          <>
            {outcome ? (
              <section className={styles.datum} aria-label="Lo que querías lograr">
                <p className={styles.eyebrow}>Lo que querías lograr</p>
                <p className={styles.datumText}>{outcome}</p>
              </section>
            ) : null}

            {weekEvidence && weekEvidence.occupiedMinutes > 0 ? (
              <section className={styles.datum} aria-label="Resumen de la agenda de esta semana">
                <p className={styles.eyebrow}>Evidencia de tu semana</p>
                <p className={styles.meta}>
                  {formatDurationLabel(weekEvidence.occupiedMinutes)} anotados en {weekEvidence.daysWithBlocks} {weekEvidence.daysWithBlocks === 1 ? 'día' : 'días'}
                  {weekEvidence.hasOverlaps ? `, con cruces en ${weekEvidence.overlapDaysCount} ${weekEvidence.overlapDaysCount === 1 ? 'día' : 'días'} (sin doble conteo)` : ''}
                  {weekEvidence.untimedBlocksCount > 0 ? `, más ${weekEvidence.untimedBlocksCount} ${weekEvidence.untimedBlocksCount === 1 ? 'bloque flexible' : 'bloques flexibles'}` : ''}.
                </p>
              </section>
            ) : null}

            {alreadySaved && !editing ? (
              <ReviewSummaryWidget
                decisions={[
                  review.resultObservation && labelFor(OBSERVATIONS, review.resultObservation)
                    ? { label: 'Resultado', value: labelFor(OBSERVATIONS, review.resultObservation)! }
                    : null,
                  review.prepareNext && labelFor(PREPARE_NEXT, review.prepareNext)
                    ? { label: 'Próxima semana', value: labelFor(PREPARE_NEXT, review.prepareNext)! }
                    : null,
                ].filter((item): item is ReviewSummaryEntry => item !== null)}
                reflections={[
                  review.lived ? { label: 'Qué pudiste hacer', value: review.lived } : null,
                  review.improved ? { label: 'Qué mejoró o sigue sin saberse', value: review.improved } : null,
                  review.adjust ? { label: 'Qué quieres ajustar', value: review.adjust } : null,
                ].filter((item): item is ReviewSummaryEntry => item !== null)}
                onEdit={() => setEditing(true)}
                footer={(
                  <ButtonLink href={weekHref} className={styles.alignStart}>
                    Volver a Semana
                  </ButtonLink>
                )}
              />
            ) : (
              <div className={styles.form}>
                {outcome ? (
                  <section className={styles.fields} aria-labelledby="mk-or-observation">
                    <h2 id="mk-or-observation" className={styles.sectionTitle}>¿Cómo ves tu resultado?</h2>
                    <ChoiceGroup
                      name="resultObservation"
                      aria-labelledby="mk-or-observation"
                      value={review.resultObservation}
                      onValueChange={(value) => {
                        setReview((r) => ({ ...r, resultObservation: value as OrganizationReviewInput['resultObservation'] }));
                        if (obsError) setObsError('');
                      }}
                    >
                      {OBSERVATIONS.map((row) => (
                        <ChoiceOption key={row.value} value={row.value} title={row.label} />
                      ))}
                    </ChoiceGroup>
                    {obsError ? <p className={styles.error} role="alert">{obsError}</p> : null}
                  </section>
                ) : null}

                <section className={styles.fields} aria-labelledby="mk-or-prepare">
                  <h2 id="mk-or-prepare" className={styles.sectionTitle}>¿Qué quieres hacer con tu prioridad?</h2>
                  <ChoiceGroup
                    name="prepareNext"
                    aria-labelledby="mk-or-prepare"
                    value={review.prepareNext}
                    onValueChange={(value) => setReview((r) => ({ ...r, prepareNext: value as OrganizationReviewInput['prepareNext'] }))}
                  >
                    {PREPARE_NEXT.map((row) => (
                      <ChoiceOption key={row.value} value={row.value} title={row.label} />
                    ))}
                  </ChoiceGroup>
                </section>

                <section className={styles.section} aria-labelledby="mk-or-reflection">
                  <h2 id="mk-or-reflection" className={styles.sectionTitle}>Qué pasó y qué cambiarías</h2>
                  <TextAreaField
                    id="mk-or-lived"
                    label="¿Qué pudiste hacer esta semana?"
                    rows={2}
                    maxLength={2000}
                    error={livedError || undefined}
                    value={review.lived ?? ''}
                    onChange={(e) => {
                      setReview((r) => ({ ...r, lived: e.target.value || null }));
                      if (livedError) setLivedError('');
                    }}
                  />
                  <details className={styles.fold} open={hasOptionalNotes}>
                    <summary className={styles.foldSummary}>
                      <span>Añadir más notas</span>
                      <span className={styles.optionalTag}>Opcional</span>
                    </summary>
                    <div className={styles.foldBody}>
                      <TextAreaField
                        id="mk-or-improved"
                        label="¿Qué mejoró o sigue sin saberse?"
                        rows={2}
                        maxLength={2000}
                        value={review.improved ?? ''}
                        onChange={(e) => setReview((r) => ({ ...r, improved: e.target.value || null }))}
                      />
                      <TextAreaField
                        id="mk-or-adjust"
                        label="¿Qué quieres ajustar?"
                        rows={2}
                        maxLength={2000}
                        value={review.adjust ?? ''}
                        onChange={(e) => setReview((r) => ({ ...r, adjust: e.target.value || null }))}
                      />
                    </div>
                  </details>
                </section>

                {view.planningBaseline ? (
                  <details className={styles.fold}>
                    <summary className={styles.foldSummary}>Por qué comparamos con el plan original</summary>
                    <p className={styles.meta}>
                      La revisión usa lo que tenías al confirmar la organización, aunque después ajustes acciones en la semana.
                    </p>
                  </details>
                ) : null}

                <div className={styles.foot}>
                  <p className={styles.meta}>
                    No cambia el resultado de tus planes ni marca acciones como hechas.
                  </p>
                  {error ? (
                    <p id="org-review-error" className={styles.error} role="alert" tabIndex={-1}>
                      {error}
                    </p>
                  ) : null}
                  <div className={styles.actions}>
                    <Button variant="primary" size="lg" block loading={saving} loadingLabel="Guardando…" onClick={() => void save()}>
                      {saveFailed ? 'Reintentar' : 'Guardar revisión'}
                    </Button>
                    {alreadySaved ? (
                      <Button variant="ghost" block onClick={() => setEditing(false)}>Cancelar</Button>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </MemberPage>
  );
}
