'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CircleX, Flag, HeartPulse, ShieldAlert, Target, UserCheck } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { cn } from '@/lib/cn';
import { getAccessToken } from '@/lib/auth-storage';
import { JourneyApiError, fetchPlanSummary } from '@/lib/journey-api';
import { activateInterventionPlan, newCommandKey, type DesignView } from '@/lib/intervention-api';
import { getLife } from '@/lib/life-client';
import { toInventoryActivity } from '@/app/prototipos/vida/present';
import type { TemplateResponse } from '@/app/prototipos/vida/life-types';
import { suggestPlanSlots, type SuggestedSlot } from '@/lib/plan-slot-suggestions';
import { savePlanPlacements, type PlanPlacement } from '@/lib/plan-placements-api';
import { DAY_LABEL } from '@/app/prototipos/vida/v4/model';
import { mondayOf } from '@/lib/life-week';
import { invalidatePlansListCache } from '@/lib/plans-cache';
import {
  DESIGN_STEPS,
  MARK_LABELS,
  TRIGGER_LOAD_NOTE,
  displayProtectNote,
  isNothingToProtect,
  loadLine,
  planHasTriggerActions,
  scheduleLabel,
  substantiveActionCount,
  weeksLabel,
} from '@/lib/plan-design';
import styles from './StepReview.module.css';

type Props = { design: DesignView; onGo: (step: number) => void; onReload: () => void };

export function StepReview({ design, onGo, onReload }: Props) {
  const { context, result, strategy, template } = design;
  const exploring = result.mode === 'EXPLORATION';
  const [health, setHealth] = useState<'NO_CURRENT_LIMIT' | 'CURRENT_LIMIT' | ''>('');
  const [conversation, setConversation] = useState<'VIABLE' | 'UNSAFE' | ''>('');
  const [direction, setDirection] = useState<'draft' | 'current' | 'none' | ''>('');
  const [minimumOk, setMinimumOk] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  const [tpl, setTpl] = useState<TemplateResponse | null>(null);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [draftSlots, setDraftSlots] = useState<Record<string, { day: number; start: string } | null>>({});
  const [confirmedNext, setConfirmedNext] = useState<{ title: string; label: string } | null>(null);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [retryingPlace, setRetryingPlace] = useState(false);
  const keyRef = useRef<string | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    void getLife(token, '/life/template').then((res) => {
      if (cancelled || res.unknown || res.status >= 400) return;
      setTpl(res.body as unknown as TemplateResponse);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentWeekStart = tpl ? mondayOf(tpl.today) : null;
  const habitualActivities = useMemo(
    () => (tpl?.activities ?? []).filter((r) => !r.archivedAt).map(toInventoryActivity).filter((a) => a.incorporation === 'INCORPORATED'),
    [tpl],
  );
  const suggestedSlotsByKey = useMemo(() => {
    const out: Record<string, SuggestedSlot[]> = {};
    if (!tpl || !currentWeekStart) return out;
    for (const act of design.actions) {
      const dur = act.schedule.minutesPerOccasion ?? 15;
      out[act.key] = suggestPlanSlots({
        activities: habitualActivities,
        weekStart: currentWeekStart,
        todayIso: tpl.today,
        durationMinutes: dur,
        maxSlots: 3,
      });
    }
    return out;
  }, [tpl, currentWeekStart, habitualActivities, design.actions]);

  const plannedCount = Object.values(draftSlots).filter(Boolean).length;

  async function applyDraftPlacements(token: string) {
    const entries = Object.entries(draftSlots).filter(
      (item): item is [string, { day: number; start: string }] => Boolean(item[1]),
    );
    if (entries.length === 0 || !currentWeekStart) return;
    setPlacementError(null);
    try {
      const summary = await fetchPlanSummary(token, design.planId);
      const persistedActions = summary.actions ?? [];
      let firstLabel: { title: string; label: string } | null = null;
      for (const [draftKey, slot] of entries) {
        const draftIdx = design.actions.findIndex((a) => a.key === draftKey);
        const draftAct = draftIdx >= 0 ? design.actions[draftIdx] : null;
        const target =
          (draftIdx >= 0 ? persistedActions[draftIdx] : undefined) ??
          persistedActions.find((a) => draftAct && a.title === draftAct.title);
        if (!target) continue;
        const placement: PlanPlacement = {
          id: `init-${target.id.slice(0, 8)}-${slot.day}-${slot.start.replace(':', '')}`,
          day: slot.day,
          time: { kind: 'AT', start: slot.start },
        };
        const saved = await savePlanPlacements(token, currentWeekStart, {
          commandKey: newCommandKey(`place-${target.id}`),
          actionId: target.id,
          placements: [placement],
        });
        if (!saved.ok) {
          setPlacementError(saved.message ?? 'Tu plan está en marcha, pero no pudimos guardar uno de los horarios.');
          return;
        }
        if (!firstLabel) {
          firstLabel = { title: target.title, label: `${DAY_LABEL[slot.day]} a las ${slot.start}` };
        }
      }
      if (firstLabel) setConfirmedNext(firstLabel);
    } catch {
      setPlacementError('Tu plan ya está en marcha, pero no pudimos confirmar los horarios en Semana. Puedes reintentar o ubicarlos en Semana.');
    }
  }

  const resultIndicators = template?.indicators.filter((row) => row.role === 'RESULT') ?? [];
  const strategyTitle = strategy?.kind === 'CATALOG' ? template?.title ?? 'Estrategia del catálogo' : strategy?.title ?? '';
  const pattern = strategy?.kind === 'OWN' ? context.patterns.find((row) => row.id === strategy.pattern) : null;
  const currentDirection = context.direction;
  const directionChoice = Boolean(design.directionAtDraft && currentDirection?.purposeRevisionId && design.directionAtDraft.purposeRevisionId !== currentDirection.purposeRevisionId);
  const needsMinimumConfirm = design.minimum && Boolean(design.protectNote?.trim()) && !isNothingToProtect(design.protectNote);
  const missing = design.readiness.missing;
  const first = design.actions[0];

  async function activate() {
    const token = getAccessToken();
    if (!token) return;
    if (design.safety.health && !health) return setError('Indica si hay un límite de salud que el plan pueda contradecir.');
    if (design.safety.conversation && !conversation) return setError('Indica si puedes tener esa conversación de forma segura.');
    if (directionChoice && !direction) return setError('Elige qué dirección queda vinculada.');
    if (needsMinimumConfirm && !minimumOk) return setError('Confirma que la carga mínima no contradice lo que necesitas cuidar.');
    keyRef.current = keyRef.current ?? newCommandKey(`activate-${design.planId}`);
    setBusy(true);
    setError(null);
    try {
      await activateInterventionPlan(token, design.territory, design.planId, {
        confirmed: true,
        commandKey: keyRef.current,
        ...(health ? { healthLimit: health } : {}),
        ...(conversation ? { conversation } : {}),
        ...(needsMinimumConfirm ? { minimumLoadConfirmed: true } : {}),
        ...(direction === 'current' && currentDirection?.purposeRevisionId ? { purposeRevisionId: currentDirection.purposeRevisionId } : {}),
        ...(direction === 'none' ? { keepDraftPurposeRevision: false } : {}),
      });
      invalidatePlansListCache();
      await applyDraftPlacements(token);
      setActive(true);
    } catch (err) {
      keyRef.current = null;
      const alternatives = err instanceof JourneyApiError && err.alternatives.length ? ` Puedes: ${err.alternatives.join(', ').toLowerCase()}.` : '';
      setError(err instanceof JourneyApiError && err.code === 'ACTIVATION_INCOMPLETE'
        ? 'Todavía falta completar información antes de activar tu plan. Revisa las indicaciones de arriba.'
        : err instanceof JourneyApiError
          ? `${err.message}${alternatives}`
          : 'No se pudo activar tu plan. El borrador sigue guardado en preparación.');
      if (err instanceof JourneyApiError && err.code === 'ACTIVATION_INCOMPLETE') onReload();
    } finally {
      setBusy(false);
    }
  }

  if (active) {
    return (
      <section className="mk-ds-proposal" aria-live="polite" data-testid="plan-activated-view">
        <h2 className="mk-ds-question">Tu plan está en marcha</h2>
        {confirmedNext ? (
          <p>
            Tu próxima acción: <strong>{confirmedNext.title}</strong>, {confirmedNext.label}.
          </p>
        ) : first ? (
          <p>Elige cuándo hacer tu primera acción ({first.title}) o déjala flexible para registrarla cuando ocurra.</p>
        ) : null}
        <p className="mk-m-muted">
          Podrás registrar tus acciones cuando las hagas. El {exploring ? 'aprendizaje' : 'resultado'} se revisa por separado.
        </p>
        {placementError ? (
          <div className={cn(cardClassName({ tone: 'raised', padded: true }))} role="alert" style={{ display: 'grid', gap: 8 }}>
            <p style={{ margin: 0, fontSize: 13.5 }}>{placementError}</p>
            <Button
              variant="secondary"
              loading={retryingPlace}
              onClick={() => {
                const token = getAccessToken();
                if (!token) return;
                setRetryingPlace(true);
                void applyDraftPlacements(token).finally(() => setRetryingPlace(false));
              }}
            >
              Reintentar guardar horarios
            </Button>
          </div>
        ) : null}
        <div className={styles.actions}>
          <ButtonLink variant="primary" size="lg" block href={`/semana?planId=${design.planId}`}>
            {confirmedNext ? 'Ver mi semana' : 'Organizar en Semana'}
          </ButtonLink>
          <ButtonLink block href={`/planes/${design.planId}`}>Ver el plan</ButtonLink>
        </div>
      </section>
    );
  }

  return (
    <div className="mk-ds-proposal">
      <article className="mk-plan-sheet">
        <header className="mk-plan-sheet__head">
          <div className="mk-plan-sheet__row">
            <p className="mk-plan-sheet__eyebrow">Tu plan listo para revisar</p>
            <Button variant="ghost" aria-label={"Editar tu cambio"} onClick={() => onGo(1)}>Editar</Button>
          </div>
          <h2 className={styles.changeTitle}>{design.change.text}</h2>
          {design.change.why ? <p className="mk-ds-help">{design.change.why}</p> : null}
          {design.directionAtDraft?.statement ? <p className={styles.directionQuote}>{design.directionAtDraft.statement}</p> : null}
        </header>

        {missing.length ? (
          <section className={cn(cardClassName({ tone: 'raised', padded: true }), styles.missing)} aria-labelledby="mk-dp-missing">
            <p id="mk-dp-missing" className={styles.missingTitle}>Falta algo antes de activar</p>
            <ul className={styles.missingList}>
              {missing.map((row) => (
                <li key={`${row.code}-${row.actionKey ?? ''}`} className={styles.missingItem}>
                  <span>{row.message}</span>
                  <Button variant="ghost" aria-label={`Completar en ${DESIGN_STEPS[row.step - 1]}`} onClick={() => onGo(row.step)}>Completar</Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="mk-plan-sheet__meta">
          {exploring ? 'Aprender' : 'Conseguir'} en {weeksLabel(result.horizonWeeks)}
          {design.actions.length
            ? `, ${loadLine(design.load.byWeek, { substantiveActionCount: substantiveActionCount(design.actions) })}`
            : ''}
          {design.loadConfirmed ? '. Confirmaste que puedes dedicar ese tiempo' : ''}
        </p>

        {result.soughtOutcome ? (
          <section className="mk-plan-sheet__block">
            <div className="mk-plan-sheet__row">
              <h3>{exploring ? 'Aprendizaje' : 'Resultado'}</h3>
              <Button variant="ghost" aria-label={"Editar el resultado"} onClick={() => onGo(2)}>Editar</Button>
            </div>
            <p className="mk-plan-sheet__result">{result.soughtOutcome}</p>
            {result.criterion ? <p className="mk-plan-sheet__note">{result.criterion}</p> : null}
          </section>
        ) : null}

        <section className="mk-plan-sheet__block">
          <div className="mk-plan-sheet__row">
            <h3>{strategyTitle || 'Qué vas a hacer'}</h3>
            <Button variant="ghost" aria-label={"Editar la estrategia"} onClick={() => onGo(3)}>Editar</Button>
          </div>
          {strategy?.kind === 'OWN' && strategy.approach ? <p className="mk-plan-sheet__note">{strategy.approach}</p> : null}
          {pattern && pattern.label !== strategyTitle ? <p className="mk-plan-sheet__note">{pattern.label}</p> : null}
          {template?.notes.map((note) => <p key={note} className="mk-ds-help">{note}</p>)}
          {design.actions.length ? (
            <>
              <div className="mk-plan-sheet__row">
                <span className="mk-m-muted">Acciones</span>
                <Button variant="ghost" aria-label={"Editar las acciones"} onClick={() => onGo(4)}>Editar</Button>
              </div>
              <ul className="mk-plan-sheet__actions">
                {design.actions.map((row) => (
                  <li key={row.key}>
                    <strong>{row.title || 'Acción sin describir'}</strong>
                    {row.doneWhen ? <span>{row.doneWhen}</span> : null}
                    <span>{row.cue ? `${scheduleLabel(row.schedule)}. ${row.cue}` : scheduleLabel(row.schedule)}</span>
                    {row.contentTags.length ? <span>{row.contentTags.map((tag) => MARK_LABELS[tag]).join(', ')}</span> : null}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Button variant="ghost" aria-label={"Editar las acciones"} onClick={() => onGo(4)}>Editar</Button>
          )}
        </section>

        {design.origin ? (
          <section className="mk-plan-sheet__block" aria-label="Origen de este cambio">
            <div className="mk-plan-sheet__row">
              <h3>Este cambio nace de</h3>
              <span className="mk-m-muted" style={{ fontSize: 12 }}>{design.origin.label}</span>
            </div>
            <p
              className="mk-plan-sheet__result"
              style={{ fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: 17 }}
            >
              «{design.origin.capturedText}»
            </p>
            <p className="mk-plan-sheet__note">
              Referencia verificada del{' '}
              {new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(design.origin.capturedAt))}
              . Al activar el plan, este origen queda conservado tal como lo elegiste.
            </p>
          </section>
        ) : null}

        <p className="mk-plan-sheet__note">
          Cuida lo que importa: {displayProtectNote(design.protectNote)}
        </p>
        {planHasTriggerActions(design.actions) ? (
          <p className="mk-ds-help">{TRIGGER_LOAD_NOTE}</p>
        ) : null}
        {design.resources ? <p className="mk-plan-sheet__note">A mano: {design.resources}</p> : null}
        {design.obstacles.map((row) => <p key={row.obstacle} className="mk-plan-sheet__note">Si {row.obstacle}, {row.response}</p>)}
        {resultIndicators[0] ? <p className="mk-plan-sheet__note">{resultIndicators[0].question}</p> : null}
      </article>

      {design.safety.health ? (
        <div className={styles.question}>
          <p id="mk-dp-health" className={styles.legend}>¿Choca con un límite de salud?</p>
          <ChoiceGroup name="health" aria-labelledby="mk-dp-health" value={health || null} onValueChange={(value) => setHealth(value as 'NO_CURRENT_LIMIT' | 'CURRENT_LIMIT')}>
            <ChoiceOption value="NO_CURRENT_LIMIT" icon={<HeartPulse size={18} />} title="No limita lo que voy a hacer" />
            <ChoiceOption value="CURRENT_LIMIT" icon={<ShieldAlert size={18} />} title="Hay un límite vigente" description="Sigue la indicación. Puedes cambiar la acción." />
          </ChoiceGroup>
        </div>
      ) : null}
      {design.safety.conversation ? (
        <div className={styles.question}>
          <p id="mk-dp-conversation" className={styles.legend}>¿Esa conversación es segura?</p>
          <ChoiceGroup name="conversation" aria-labelledby="mk-dp-conversation" value={conversation || null} onValueChange={(value) => setConversation(value as 'VIABLE' | 'UNSAFE')}>
            <ChoiceOption value="VIABLE" icon={<UserCheck size={18} />} title="Puedo tener esta conversación de forma segura" />
            <ChoiceOption value="UNSAFE" icon={<ShieldAlert size={18} />} title="No es segura" description="Puedes preparar el paso sin confrontar, o elegir otro." />
          </ChoiceGroup>
        </div>
      ) : null}
      {directionChoice ? (
        <div className={styles.question}>
          <p id="mk-dp-direction" className={styles.legend}>Tu dirección cambió desde que empezaste este borrador</p>
          <ChoiceGroup name="direction" aria-labelledby="mk-dp-direction" value={direction || null} onValueChange={(value) => setDirection(value as 'draft' | 'current' | 'none')}>
            <ChoiceOption value="draft" icon={<Flag size={18} />} title="Conservar la del borrador" description={design.directionAtDraft?.statement ?? undefined} />
            <ChoiceOption value="current" icon={<Target size={18} />} title="Usar la actual" description={currentDirection?.statement ?? undefined} />
            <ChoiceOption value="none" icon={<CircleX size={18} />} title="No vincular dirección" />
          </ChoiceGroup>
        </div>
      ) : null}
      {needsMinimumConfirm ? (
        <CheckboxField
          checked={minimumOk}
          onCheckedChange={setMinimumOk}
          label="Confirmo que la carga mínima no contradice lo que necesito cuidar."
        />
      ) : null}

      {design.actions.length > 0 ? (
        <section
          className={cn(cardClassName({ tone: 'raised', padded: true }))}
          aria-label="Hazle espacio en tu semana"
          style={{ display: 'grid', gap: 10, borderColor: 'rgba(98, 196, 140, 0.35)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#62c48c' }}>
              Hazle espacio en tu semana
            </span>
            <Calendar size={16} color="#62c48c" aria-hidden="true" />
          </div>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
            {plannedCount > 0
              ? `Tienes ${plannedCount === 1 ? '1 acción con día y hora elegidos' : `${plannedCount} acciones con día y hora elegidos`} para guardar al activar. Tu rutina habitual no cambia.`
              : 'Puedes elegir un día y hora para empezar, o dejar las acciones flexibles para registrarlas cuando ocurran.'}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Button variant="secondary" onClick={() => setPlannerOpen(true)}>
              {plannedCount > 0 ? 'Ajustar días y horas' : 'Elegir día y hora'}
            </Button>
            {plannedCount > 0 ? (
              <Button variant="ghost" onClick={() => setDraftSlots({})}>
                Dejar flexible por ahora
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      <BottomSheet
        open={plannerOpen}
        onOpenChange={setPlannerOpen}
        title="Hazle espacio en tu semana"
        description="Elige un posible horario para esta semana o deja cualquier acción flexible. Nada se escribe hasta que actives el plan."
        actions={
          <Button variant="primary" block onClick={() => setPlannerOpen(false)}>
            Listo
          </Button>
        }
      >
        <div style={{ display: 'grid', gap: 14 }}>
          {design.actions.map((act) => {
            const chosen = draftSlots[act.key] ?? null;
            const suggestions = suggestedSlotsByKey[act.key] ?? [];
            return (
              <div
                key={act.key}
                style={{
                  display: 'grid',
                  gap: 8,
                  padding: 12,
                  borderRadius: 12,
                  background: '#14161a',
                  border: '1px solid rgba(244, 240, 232, 0.08)',
                }}
              >
                <strong style={{ fontSize: 14 }}>{act.title || 'Acción'}</strong>
                {suggestions.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {suggestions.map((slot) => {
                      const activeSlot = chosen?.day === slot.day && chosen?.start === slot.start;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          aria-pressed={activeSlot}
                          onClick={() =>
                            setDraftSlots((prev) => ({
                              ...prev,
                              [act.key]: activeSlot ? null : { day: slot.day, start: slot.start },
                            }))
                          }
                          style={{
                            minHeight: 40,
                            padding: '6px 10px',
                            borderRadius: 10,
                            border: activeSlot ? '1px solid #ddb878' : '1px solid rgba(244,240,232,0.12)',
                            background: activeSlot ? 'rgba(221,184,120,0.16)' : '#0c0d10',
                            color: activeSlot ? '#f8e5bf' : '#f3f1ed',
                            font: 'inherit',
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {`${slot.dayLabel.slice(0, 3)} ${slot.start}`}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mk-m-muted" style={{ margin: 0, fontSize: 12.5 }}>
                    No encontramos un hueco libre evidente. Puedes elegir cualquier día y hora o dejarla flexible.
                  </p>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <select
                    aria-label={`Día para ${act.title}`}
                    value={chosen?.day ?? ''}
                    onChange={(e) => {
                      const d = Number(e.target.value);
                      if (!d) {
                        setDraftSlots((prev) => ({ ...prev, [act.key]: null }));
                      } else {
                        setDraftSlots((prev) => ({
                          ...prev,
                          [act.key]: { day: d, start: prev[act.key]?.start ?? '18:30' },
                        }));
                      }
                    }}
                    style={{
                      minHeight: 44,
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: '1px solid rgba(244,240,232,0.14)',
                      background: '#0c0d10',
                      color: '#f3f1ed',
                      fontSize: 16,
                    }}
                  >
                    <option value="">Flexible (sin hora fija)</option>
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <option key={d} value={d}>{DAY_LABEL[d]}</option>
                    ))}
                  </select>
                  {chosen ? (
                    <input
                      type="time"
                      aria-label={`Hora para ${act.title}`}
                      value={chosen.start}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        setDraftSlots((prev) => ({
                          ...prev,
                          [act.key]: { day: chosen.day, start: val },
                        }));
                      }}
                      style={{
                        minHeight: 44,
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid rgba(244,240,232,0.14)',
                        background: '#0c0d10',
                        color: '#f3f1ed',
                        fontSize: 16,
                      }}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </BottomSheet>

      <div
        style={{
          borderLeft: '2px solid #a88c55',
          background: 'rgba(221, 184, 120, 0.08)',
          padding: '10px 12px',
          borderRadius: '0 10px 10px 0',
          color: '#d4c7ae',
          fontSize: 12.5,
          lineHeight: 1.4,
        }}
      >
        Podrás registrar tus acciones cuando las hagas. El resultado comienza sin comprobar.
      </div>

      <CheckboxField
        checked={confirmed}
        disabled={!design.readiness.ready}
        onCheckedChange={setConfirmed}
        label="Quiero activar este plan."
      />
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <div className="mk-ds-foot mk-ds-foot--after-content">
        {!design.readiness.ready ? (
          <p className="mk-ds-foot__hint">Completa lo que falta arriba para activar.</p>
        ) : !confirmed ? (
          <p className="mk-ds-foot__hint">Marca «Quiero activar este plan.» para activar.</p>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          block
          loading={busy}
          loadingLabel="Activando…"
          disabled={!confirmed || !design.readiness.ready}
          onClick={() => void activate()}
        >
          Activar mi plan
        </Button>
        <ButtonLink variant="ghost" block href="/planes">
          Dejar como borrador y volver a Mis planes
        </ButtonLink>
      </div>
    </div>
  );
}
