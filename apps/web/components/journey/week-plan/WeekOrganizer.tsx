'use client';

import { ChevronLeft } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addIsoDays } from '@/lib/week-agenda';
import {
  JourneyApiError,
  WeekPlanStaleError,
  WeekPlanApiError,
  confirmWeekPlan,
  conflictPayloadSummary,
  emptyWeekPlanPayload,
  fetchWeekPlanDraft,
  normalizePayload,
  saveWeekPlanDraft,
  type PlanTerritory,
  type WeekPlanDraftView,
  type WeekPlanPayload,
} from '@/lib/week-plan-api';
import { getAccessToken } from '@/lib/auth-storage';
import { WEEK_ORGANIZE_PAGE_TITLE, WEEK_ORGANIZE_SAVE_NOTE } from '@/lib/mk-product-copy';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { ActionsStep } from './ActionsStep';
import { CommitmentsEditor } from './CommitmentsEditor';
import { FocusStep } from './FocusStep';
import { RestEditor } from './RestEditor';
import { WeekAgenda } from './WeekAgenda';
import { WeekChooser } from './WeekChooser';
import { WeekSteps, weekStepTitle } from './WeekSteps';
import { WeekSummary } from './WeekSummary';
import { ConfirmStep, parseConfirmApiError, type ConfirmActionMarks } from './ConfirmStep';
import { catalogForWeek } from './week-plan-ui';
import planStyles from './WeekPlan.module.css';
import styles from './WeekOrganizer.module.css';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type ConfirmState = 'idle' | 'confirming' | 'error';

function parsePaso(raw: string | null): 1 | 2 | 3 | 4 {
  if (raw === '2') return 2;
  if (raw === '3') return 3;
  if (raw === '4') return 4;
  return 1;
}

export function WeekOrganizer() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paso = parsePaso(searchParams.get('paso'));

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<WeekPlanDraftView | null>(null);
  const [weekStart, setWeekStart] = useState('');
  const [revision, setRevision] = useState(0);
  const [payload, setPayload] = useState<WeekPlanPayload>(emptyWeekPlanPayload());
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [conflict, setConflict] = useState<WeekPlanDraftView['draft'] | null>(null);
  const [staleBanner, setStaleBanner] = useState(false);
  const [agendaCollapsed, setAgendaCollapsed] = useState(false);
  const [acknowledgeChanged, setAcknowledgeChanged] = useState<string[]>([]);
  const [territory, setTerritory] = useState<PlanTerritory | null>(null);
  const [reviewOn, setReviewOn] = useState('');
  const [reviewTime, setReviewTime] = useState('');
  const [reviewDurationMin, setReviewDurationMin] = useState(15);
  const [continuePlanId, setContinuePlanId] = useState<string | null>(null);
  const [newPriority, setNewPriority] = useState(false);
  const [actionMarks, setActionMarks] = useState<ConfirmActionMarks[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState>('idle');
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [clarifyScope, setClarifyScope] = useState<'HEALTH' | 'CONVERSATION' | null>(null);
  const [openEditor, setOpenEditor] = useState<'commitments' | 'rest' | null>(null);
  const savingRef = useRef(false);
  const commandKeyRef = useRef<string | null>(null);
  const onCommitmentsEditing = useCallback((open: boolean) => {
    setOpenEditor((current) => (open ? 'commitments' : current === 'commitments' ? null : current));
  }, []);
  const onRestEditing = useCallback((open: boolean) => {
    setOpenEditor((current) => (open ? 'rest' : current === 'rest' ? null : current));
  }, []);

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setLoadError(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const data = await fetchWeekPlanDraft(token);
      setView(data);
      const draft = data.draft;
      setWeekStart(draft?.weekStart ?? data.suggestedWeekStart);
      setRevision(draft?.revision ?? 0);
      setPayload(normalizePayload(draft?.payload));
      setStaleBanner(Boolean(draft?.stale));
      setReviewOn(data.defaultReviewOn);
      setTerritory(data.suggestedTerritory);
      if (data.continuablePlan && !(draft?.payload.newActions?.length)) {
        setContinuePlanId(data.continuablePlan.id);
      }
      setActionMarks(
        (draft?.payload.newActions ?? []).map((row) => ({
          key: row.key,
          contentTags: [],
        })),
      );
      setDirty(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setSaveState('idle');
  }, [paso]);

  useEffect(() => {
    setActionMarks((prev) => {
      const byKey = new Map(prev.map((row) => [row.key, row]));
      return payload.newActions.map((row) => byKey.get(row.key) ?? { key: row.key, contentTags: [] });
    });
  }, [payload.newActions]);

  useEffect(() => {
    if (paso === 4 && !territory && view?.suggestedTerritory) {
      setTerritory(view.suggestedTerritory);
    }
  }, [paso, territory, view?.suggestedTerritory]);

  useLeaveGuard(dirty || Boolean(openEditor));

  const daysLeftThisWeek = view ? countDaysLeftInWeek(view.today, view.currentWeekStart) : 0;

  const catalog = useMemo(
    () => (view ? catalogForWeek(view, weekStart) : { available: [], references: [] }),
    [view, weekStart],
  );

  const referenceTitles = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of catalog.available) map.set(row.actionId, row.title);
    for (const row of catalog.references) {
      if (row.title) map.set(row.actionId, row.title);
    }
    return map;
  }, [catalog]);

  const goPaso = (next: 1 | 2 | 3 | 4) => {
    router.replace(`/semana/organizar?paso=${next}`);
  };

  const save = async (opts: { andReturn?: boolean; andAdvance?: boolean; weekStart?: string } = {}) => {
    if (savingRef.current) return false;
    const token = getAccessToken();
    if (!token || !view) return false;
    const targetWeekStart = opts.weekStart ?? weekStart;
    savingRef.current = true;
    setSaveState('saving');
    setConflict(null);
    try {
      const data = await saveWeekPlanDraft(token, {
        weekStart: targetWeekStart,
        expectedRevision: revision,
        commitments: payload.commitments,
        rest: payload.rest,
        focus: payload.focus,
        result: payload.result,
        actions: { newActions: payload.newActions, references: payload.references },
        spaces: payload.spaces,
        obstacles: payload.obstacles,
        acknowledgeChanged: acknowledgeChanged.length ? acknowledgeChanged : undefined,
      });
      setView(data);
      setWeekStart(data.draft?.weekStart ?? targetWeekStart);
      setRevision(data.draft?.revision ?? 0);
      setPayload(normalizePayload(data.draft?.payload));
      setStaleBanner(false);
      setDirty(false);
      setSaveState('saved');
      setAcknowledgeChanged([]);
      if (opts.andReturn) router.push('/semana');
      return true;
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setConflict(err.draft);
        setRevision(err.currentRevision);
        setSaveState('error');
      } else if (err instanceof JourneyApiError) {
        if (err.code === 'WEEK_PASSED' && view) {
          setWeekStart(view.currentWeekStart);
          setStaleBanner(true);
        } else {
          setSaveState('error');
        }
      } else {
        setSaveState('error');
      }
      return false;
    } finally {
      savingRef.current = false;
    }
  };

  const continueStep = async () => {
    const ok = await save();
    if (!ok) return;
    if (paso === 1) goPaso(2);
    else if (paso === 2) goPaso(3);
    else if (paso === 3) goPaso(4);
  };

  const confirm = async () => {
    const token = getAccessToken();
    if (!token || !view) return;
    if (!commandKeyRef.current) commandKeyRef.current = crypto.randomUUID();
    setConfirmState('confirming');
    setConfirmError(null);
    try {
      if (dirty) {
        const saved = await save();
        if (!saved) {
          setConfirmState('error');
          return;
        }
      }
      await confirmWeekPlan(token, {
        expectedRevision: revision,
        commandKey: commandKeyRef.current,
        territory: territory ?? undefined,
        reviewOn,
        reviewTime: reviewTime.trim() || null,
        reviewDurationMin: reviewTime.trim() ? reviewDurationMin : null,
        continuePlanId: continuePlanId ?? undefined,
        newPriority: newPriority || undefined,
        actions: actionMarks.map((row) => ({
          key: row.key,
          contentTags: row.contentTags,
          healthLimit: row.healthLimit,
          conversation: row.conversation,
        })),
        acknowledgeChanged: acknowledgeChanged.length ? acknowledgeChanged : undefined,
      });
      commandKeyRef.current = null;
      router.push('/semana');
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setConflict(err.draft);
        setRevision(err.currentRevision);
      }
      const parsed = parseConfirmApiError(err);
      setConfirmError(parsed.message);
      setClarifyScope(parsed.clarify);
      if (err instanceof WeekPlanApiError && err.code === 'WEEK_PLAN_CONFIRMED') {
        router.push('/semana');
        return;
      }
      setConfirmState('error');
    } finally {
      setConfirmState('idle');
    }
  };

  const adoptServerDraft = () => {
    if (conflict) {
      setPayload(normalizePayload(conflict.payload));
      setWeekStart(conflict.weekStart);
      setRevision(conflict.revision);
      setConflict(null);
      setDirty(false);
    }
  };

  const replaceWithLocal = async () => {
    if (conflict) {
      setRevision(conflict.revision);
      await save();
    }
  };

  const useCurrentWeek = async () => {
    if (!view) return;
    const nextWeek = view.currentWeekStart;
    setWeekStart(nextWeek);
    setStaleBanner(false);
    setDirty(true);
    await save({ weekStart: nextWeek });
  };

  const backLink = (
    <ButtonLink variant="ghost" className={planStyles.alignStart} href="/semana">
      <ChevronLeft size={18} aria-hidden />
      Volver a Semana
    </ButtonLink>
  );

  if (loading) {
    return (
      <MemberPage back={backLink} title={WEEK_ORGANIZE_PAGE_TITLE}>
        <MemberLoading label="Cargando tu semana" />
      </MemberPage>
    );
  }

  if (loadError || !view) {
    return (
      <MemberPage back={backLink} title={WEEK_ORGANIZE_PAGE_TITLE}>
        <MemberNote tone="error" actions={<Button variant="primary" onClick={() => void load()}>Reintentar</Button>}>
          <p>No pudimos abrir tu semana.</p>
        </MemberNote>
      </MemberPage>
    );
  }

  const busy = saveState === 'saving' || confirmState === 'confirming';
  const footBlocked = Boolean(openEditor);
  const effectText = paso < 4 ? WEEK_ORGANIZE_SAVE_NOTE : null;
  const describedBy = [footBlocked ? 'mk-wp-foot-blocked' : null, effectText ? 'mk-wp-foot-effect' : null].filter(Boolean).join(' ') || undefined;

  return (
    <MemberPage bare title={WEEK_ORGANIZE_PAGE_TITLE} className={styles.pageFlow}>
      <div className={styles.top}>
        <WeekSteps paso={paso} />
        <header className={styles.bar}>
          {paso === 1 ? (
            <ButtonLink variant="ghost" className={styles.back} href="/semana">
              <ChevronLeft size={18} className={styles.backIcon} aria-hidden />
              Atrás
            </ButtonLink>
          ) : (
            <Button variant="ghost" className={styles.back} disabled={busy} onClick={() => goPaso((paso - 1) as 1 | 2 | 3)}>
              <ChevronLeft size={18} className={styles.backIcon} aria-hidden />
              Atrás
            </Button>
          )}
          <div className={styles.titles}>
            <p className={styles.step}>{weekStepTitle(paso)}</p>
            <div className={styles.titleline}>
              <h1 className={styles.title}>{WEEK_ORGANIZE_PAGE_TITLE}</h1>
              {dirty ? <span className={styles.dot} role="img" aria-label="Hay cambios por guardar" /> : null}
            </div>
          </div>
          {paso < 4 ? (
            <Button variant="ghost" className={styles.save} disabled={busy || footBlocked} onClick={() => void save()}>
              {saveState === 'saving' ? 'Guardando…' : 'Guardar'}
            </Button>
          ) : (
            <span className={styles.spacer} aria-hidden />
          )}
        </header>
      </div>
      <div className={planStyles.layout}>
        <div className={planStyles.main}>
          {paso === 1 ? (
            <WeekChooser
              weekStart={weekStart}
              currentWeekStart={view.currentWeekStart}
              nextWeekStart={view.nextWeekStart}
              allowedWeekStarts={view.allowedWeekStarts}
              daysLeftThisWeek={daysLeftThisWeek}
              onChange={(next) => {
                setWeekStart(next);
                setDirty(true);
              }}
            />
          ) : paso < 4 ? (
            <div className={styles.weekline}>
              <p>{`${weekStart === view.currentWeekStart ? 'Esta semana' : 'Próxima semana'}, ${formatShortWeek(weekStart)} – ${formatShortWeek(addIsoDays(weekStart, 6))}.`}</p>
              <Button variant="ghost" onClick={() => goPaso(1)}>Cambiar semana</Button>
            </div>
          ) : null}

          {staleBanner && view.draft && weekStart !== view.currentWeekStart ? (
            <p className={planStyles.hint} role="status">
              {`Los avisos de acciones existentes miran la semana del ${formatShortWeek(view.currentWeekStart)}, y este borrador sigue en la del ${formatShortWeek(weekStart)}.`}
            </p>
          ) : null}

          {staleBanner && view.draft ? (
            <div className={planStyles.banner} role="status">
              <p>{`Lo que anotaste era para la semana del ${formatShortWeek(view.draft.weekStart)}. ¿Lo usamos para esta semana?`}</p>
              <div className={planStyles.actions}>
                <Button variant="primary" onClick={() => void useCurrentWeek()}>Usar en esta semana</Button>
                <Button
                  onClick={() => {
                    setPayload(emptyWeekPlanPayload());
                    setStaleBanner(false);
                    setDirty(true);
                  }}
                >
                  Empezar de cero
                </Button>
              </div>
            </div>
          ) : null}

          {paso === 3 ? (
            <Button variant="ghost" className={planStyles.alignStart} disabled={busy} onClick={() => void save({ andReturn: true })}>
              Guardar y volver a Semana
            </Button>
          ) : null}

          {paso === 1 ? (
            <div className={planStyles.groups}>
              <CommitmentsEditor
                value={payload.commitments}
                locked={openEditor === 'rest'}
                onEditingChange={onCommitmentsEditing}
                onChange={(next) => {
                  setPayload((p) => ({ ...p, commitments: next }));
                  setDirty(true);
                }}
              />
              <RestEditor
                value={payload.rest}
                locked={openEditor === 'commitments'}
                onEditingChange={onRestEditing}
                onChange={(next) => {
                  setPayload((p) => ({ ...p, rest: next }));
                  setDirty(true);
                }}
              />
            </div>
          ) : (
            <div className={planStyles.form}>
              {paso === 2 ? (
                <FocusStep
                  focus={payload.focus}
                  result={payload.result}
                  onFocusChange={(focus) => {
                    setPayload((p) => ({ ...p, focus }));
                    setDirty(true);
                  }}
                  onResultChange={(result) => {
                    setPayload((p) => ({ ...p, result }));
                    setDirty(true);
                  }}
                />
              ) : null}
              {paso === 4 ? (
                <ConfirmStep
                  view={view}
                  payload={payload}
                  weekStart={weekStart}
                  catalogAvailable={catalog.available}
                  draftReferences={catalog.references}
                  referenceTitles={referenceTitles}
                  continuePlanId={continuePlanId}
                  newPriority={newPriority}
                  territory={territory}
                  reviewOn={reviewOn}
                  reviewTime={reviewTime}
                  reviewDurationMin={reviewDurationMin}
                  actionMarks={actionMarks}
                  confirmError={confirmError}
                  clarifyScope={clarifyScope}
                  onContinuePlanId={setContinuePlanId}
                  onNewPriority={setNewPriority}
                  onTerritory={(value) => setTerritory(value)}
                  onReviewOn={setReviewOn}
                  onReviewTime={setReviewTime}
                  onReviewDurationMin={setReviewDurationMin}
                  onActionMarks={setActionMarks}
                  onClarify={setClarifyScope}
                />
              ) : null}
              {paso === 3 ? (
                <>
                  <ActionsStep
                    payload={payload}
                    available={catalog.available}
                    draftReferences={catalog.references}
                    today={view.today}
                    weekStart={weekStart}
                    acknowledgeChanged={acknowledgeChanged}
                    onAcknowledge={setAcknowledgeChanged}
                    onChange={(patch) => {
                      setPayload((p) => ({ ...p, ...patch }));
                      setDirty(true);
                    }}
                    onEditorOpen={setAgendaCollapsed}
                  />
                  <WeekSummary payload={payload} referenceTitles={referenceTitles} />
                </>
              ) : null}
            </div>
          )}

          {conflict ? (
            <div className={planStyles.banner} role="alert">
              <p>Esta semana cambió en otra pestaña.</p>
              <p>{`La versión guardada tiene: ${conflictPayloadSummary(normalizePayload(conflict.payload))}.`}</p>
              <div className={planStyles.actions}>
                <Button onClick={adoptServerDraft}>Usar la versión guardada</Button>
                <Button variant="primary" onClick={() => void replaceWithLocal()}>Reemplazar con lo que tengo aquí</Button>
              </div>
            </div>
          ) : null}

          <div className={cn(planStyles.foot, styles.footFlow)}>
            {footBlocked ? <p id="mk-wp-foot-blocked" className={planStyles.visuallyHidden}>Cierra el editor para seguir.</p> : null}
            <div>
              {paso < 3 ? (
                <Button
                  variant="primary"
                  size="lg"
                  block
                  disabled={busy || footBlocked}
                  aria-describedby={describedBy}
                  onClick={() => void continueStep()}
                >
                  Continuar
                </Button>
              ) : null}
              {paso === 3 ? (
                <Button
                  variant="primary"
                  size="lg"
                  block
                  disabled={busy}
                  aria-describedby={describedBy}
                  onClick={() => void continueStep()}
                >
                  Revisar y confirmar
                </Button>
              ) : null}
              {paso === 4 ? (
                <Button
                  variant="primary"
                  size="lg"
                  block
                  disabled={busy}
                  loading={confirmState === 'confirming'}
                  loadingLabel="Confirmando…"
                  onClick={() => void confirm()}
                >
                  Confirmar semana
                </Button>
              ) : null}
            </div>
            {effectText ? <p id="mk-wp-foot-effect" className={planStyles.footEffect}>{effectText}</p> : null}
            <div className={styles.status} aria-live="polite">
              {saveState === 'saving' ? 'Guardando…' : saveState === 'error' ? (
                <>
                  <span>No se guardó. Lo que anotaste sigue aquí.</span>
                  <Button variant="ghost" onClick={() => void save()}>Reintentar</Button>
                </>
              ) : saveState === 'saved' && !dirty ? 'Guardado.' : null}
            </div>
          </div>
        </div>

        {paso === 1 ? null : (
          <WeekAgenda
            payload={payload}
            weekStart={weekStart}
            today={view.today}
            catalog={catalog}
            mobileCollapsed={agendaCollapsed}
          />
        )}
      </div>
    </MemberPage>
  );
}

function formatShortWeek(weekStart: string): string {
  const start = new Date(`${weekStart}T12:00:00.000Z`);
  const fmt = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' });
  return `${fmt.format(start)}`;
}

function countDaysLeftInWeek(today: string, weekStart: string): number {
  const end = addIsoDays(weekStart, 6);
  let d = today < weekStart ? weekStart : today;
  let n = 0;
  while (d <= end) {
    n += 1;
    d = addIsoDays(d, 1);
  }
  return n;
}
