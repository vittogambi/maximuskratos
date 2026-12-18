'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Calendar, Check, ChevronRight, Clock, Link2, Plus, Sparkles, Unlink } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { getLife, postLife } from '@/lib/life/life-client';
import {
  fetchActionLinks,
  linkPlanActionToActivity,
  unlinkPlanActionActivity,
  type PlanActionActivityLinkDto,
} from '@/lib/life/life-records-api';
import { commandKey, toInventoryActivity } from '@/lib/life/present';
import { projectAgenda } from '@/lib/life/agenda';
import { formatMinutes, scheduleContribution } from '@/lib/life/time';
import type { TemplateResponse } from '@/lib/life/life-types';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import styles from './PlanLifeBridge.module.css';

type PlanActionSummary = {
  id: string;
  title: string;
  occasionsPerWeek?: number | null;
  minutesPerOccasion?: number | null;
};

type HabitualSummary = {
  describedMinutes: number;
  activities: Array<{ id: string; name: string; minutes: number }>;
};

type IncorporationChoice = 'link_existing' | 'add_habitual' | 'calendar' | 'keep_unorganized';

function actionWeeklyMinutes(action: PlanActionSummary): number {
  const freq = action.occasionsPerWeek ?? 0;
  const dur = action.minutesPerOccasion ?? 0;
  return freq > 0 && dur > 0 ? freq * dur : 0;
}

export function PlanLifeBridge({
  planId,
  territory,
  actions,
  designedWeeklyMinutes,
  onLinksChanged,
}: {
  planId: string;
  territory?: string | null;
  actions: PlanActionSummary[];
  designedWeeklyMinutes: number | null;
  onLinksChanged?: (links: PlanActionActivityLinkDto[]) => void;
}) {
  const [habitual, setHabitual] = useState<HabitualSummary | null>(null);
  const [links, setLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedActionId, setSelectedActionId] = useState<string>(actions[0]?.id ?? '');
  const [selectedActivityId, setSelectedActivityId] = useState<string>('');
  const [choice, setChoice] = useState<IncorporationChoice>('link_existing');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.all([
      getLife(token, '/life/template').catch(() => null),
      fetchActionLinks(token).catch(() => [] as PlanActionActivityLinkDto[]),
    ]).then(([res, actionLinks]) => {
      setLinks(actionLinks);
      onLinksChanged?.(actionLinks);
      if (res && !res.unknown && res.status < 400 && res.body) {
        const tpl = res.body as unknown as TemplateResponse;
        const incorporated = (tpl.activities ?? [])
          .map(toInventoryActivity)
          .filter((a) => a.incorporation === 'INCORPORATED' && a.type !== 'metric');
        if (incorporated.length > 0) {
          const proj = projectAgenda(incorporated);
          const list = incorporated.map((item) => {
            const part = scheduleContribution(item);
            return { id: item.id, name: item.name, minutes: part.reserved + part.estimated };
          });
          setHabitual({ describedMinutes: proj.describedMinutes, activities: list });
          setSelectedActivityId((prev) => {
            if (prev && list.some((a) => a.id === prev)) return prev;
            // Default to non-sleep/non-work activity if one exists, otherwise first
            const nonCore = list.find((a) => !/dormir|descanso|trabaj/i.test(a.name));
            return (nonCore ?? list[0]).id;
          });
        }
      }
    });
  }, [onLinksChanged]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedActionId && actions[0]) setSelectedActionId(actions[0].id);
  }, [actions, selectedActionId]);

  const activeAction = actions.find((a) => a.id === selectedActionId) ?? actions[0] ?? null;
  const activeActionMins = activeAction ? actionWeeklyMinutes(activeAction) : 0;
  const currentLink = useMemo(
    () => (activeAction ? links.find((l) => l.planActionId === activeAction.id) ?? null : null),
    [activeAction, links],
  );
  const selectedActivity = useMemo(
    () => habitual?.activities.find((a) => a.id === selectedActivityId) ?? habitual?.activities[0] ?? null,
    [habitual, selectedActivityId],
  );

  const planLinks = useMemo(
    () => links.filter((l) => l.planId === planId),
    [links, planId],
  );

  const totalSessionsPerWeek = useMemo(
    () => actions.reduce((sum, a) => sum + (a.occasionsPerWeek ?? 1), 0),
    [actions],
  );

  async function handleConfirmLink() {
    if (!activeAction || !selectedActivity) return;
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    const res = await linkPlanActionToActivity(token, activeAction.id, selectedActivity.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? 'No se pudo vincular la actividad.');
      return;
    }
    setLinks(res.links);
    onLinksChanged?.(res.links);
    setFeedback(`«${activeAction.title}» quedó vinculada con «${selectedActivity.name}» sin duplicar horas ni sesiones.`);
    setSheetOpen(false);
  }

  async function handleUnlink(linkId: string, label: string) {
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    const res = await unlinkPlanActionActivity(token, linkId);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? 'No se pudo desvincular.');
      return;
    }
    setLinks(res.links);
    onLinksChanged?.(res.links);
    setFeedback(`Se desvinculó «${label}». Tu actividad habitual y tu plan siguen intactos.`);
  }

  async function handleConfirmHabitualAdd() {
    if (!activeAction) return;
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const activityType =
        territory === 'SALUD_FISICA'
          ? 'sport'
          : territory === 'RELACIONES'
            ? 'social'
            : territory === 'MENTALIDAD'
              ? 'learning'
              : 'other';
      const freq = Math.max(1, activeAction.occasionsPerWeek ?? 1);
      const mins = Math.max(15, activeAction.minutesPerOccasion ?? 30);
      const res = await postLife(token, '/life/activities', {
        commandKey: commandKey('plan-add'),
        catalogKey: null,
        title: activeAction.title,
        typeKey: activityType,
        commitment: 'DESIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        schedule: { kind: 'weekly_count', count: freq, durationMinutes: mins },
      });
      if (res.unknown || res.status >= 400) {
        setError('No pudimos incorporar esta actividad a tu rutina habitual. Inténtalo nuevamente.');
      } else {
        setFeedback(`«${activeAction.title}» quedó incorporada como actividad semanal (${freq} × ${mins} min). Ya puedes organizarla en Semana.`);
        loadData();
        setSheetOpen(false);
      }
    } catch {
      setError('No pudimos conectar con tu rutina habitual.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className={styles.bridgeWrap} aria-label="Relación con tu semana">
      <section className={styles.card}>
        <p className={styles.eyebrow}>En tu vida</p>
        <div className={styles.lifeRows}>
          <button
            type="button"
            className={styles.lifeActionRow}
            onClick={() => {
              setChoice(habitual && habitual.activities.length > 0 ? 'link_existing' : 'calendar');
              setSheetOpen(true);
            }}
          >
            <span className={styles.lifeRowIcon} style={{ background: 'rgba(122, 201, 156, 0.16)', color: '#7ac99c' }}>
              <Link2 size={16} aria-hidden="true" />
            </span>
            <span className={styles.lifeRowText}>
              <strong>Relacionar con mi rutina</strong>
              <span>Evita representar lo mismo dos veces</span>
            </span>
            <span className={styles.goldTag}>Ver</span>
          </button>

          <Link href={`/semana?planId=${encodeURIComponent(planId)}`} className={styles.lifeActionRow}>
            <span className={styles.lifeRowIcon} style={{ background: 'rgba(122, 168, 201, 0.16)', color: 'var(--mk-blue)' }}>
              <Calendar size={16} aria-hidden="true" />
            </span>
            <span className={styles.lifeRowText}>
              <strong>Organizar en Semana</strong>
              <span>Fechas concretas o flexibles para este plan</span>
            </span>
            <span className={styles.goldTag}>Abrir</span>
          </Link>
        </div>

        {planLinks.length > 0 ? (
          <div className={styles.linkedList}>
            <p className={styles.eyebrow}>Vínculos activos</p>
            {planLinks.map((link) => (
              <div key={link.id} className={styles.linkedPill}>
                <div className={styles.linkedPillText}>
                  <strong>{link.actionTitle}</strong>
                  <span>Vinculada con {link.lifeActivityTitle}, sin añadir horas</span>
                </div>
                <button
                  type="button"
                  className={styles.unlinkBtn}
                  disabled={busy}
                  aria-label={`Desvincular ${link.actionTitle} de ${link.lifeActivityTitle}`}
                  onClick={() => void handleUnlink(link.id, link.actionTitle)}
                >
                  <Unlink size={13} aria-hidden="true" />
                  Desvincular
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {feedback ? (
          <p className={styles.successBanner} role="status">
            {feedback}
          </p>
        ) : null}

        <ButtonLink variant="secondary" size="lg" block href={`/semana/revision?planId=${encodeURIComponent(planId)}`}>
          Revisar cómo estoy avanzando
        </ButtonLink>
      </section>

      {designedWeeklyMinutes && designedWeeklyMinutes > 0 ? (
        <section className={styles.card}>
          <p className={styles.eyebrow}>Dedicación diseñada</p>
          <p className={styles.bigMetric}>{formatMinutes(designedWeeklyMinutes)}</p>
          <p className={styles.mutedNote}>
            No se suma automáticamente a tu rutina. {actions.length}{' '}
            {actions.length === 1 ? 'acción definida' : 'acciones definidas'}, {totalSessionsPerWeek}{' '}
            {totalSessionsPerWeek === 1 ? 'sesión prevista' : 'sesiones previstas'} por semana.
          </p>
          <Link href={`/semana?planId=${encodeURIComponent(planId)}`} className={styles.inlineLink}>
            <span>Comprender mi tiempo en Semana</span>
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </section>
      ) : null}

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Una acción, una sola vez."
        description="Elige cómo quieres representar este cambio sin duplicar tu vida."
        actions={
          choice === 'link_existing' && selectedActivity ? (
            <>
              <Button
                variant="primary"
                size="lg"
                block
                loading={busy}
                loadingLabel="Vinculando…"
                onClick={() => void handleConfirmLink()}
              >
                Vincular con {selectedActivity.name}
              </Button>
              <Button variant="ghost" block disabled={busy} onClick={() => setSheetOpen(false)}>
                Volver al plan
              </Button>
            </>
          ) : choice === 'add_habitual' ? (
            <>
              <Button
                variant="primary"
                size="lg"
                block
                loading={busy}
                loadingLabel="Incorporando…"
                onClick={() => void handleConfirmHabitualAdd()}
              >
                Incorporar a mi rutina habitual
              </Button>
              <Button variant="ghost" block disabled={busy} onClick={() => setSheetOpen(false)}>
                Cancelar
              </Button>
            </>
          ) : choice === 'calendar' ? (
            <>
              <ButtonLink variant="primary" size="lg" block href={`/semana?planId=${encodeURIComponent(planId)}`}>
                Organizar solo esta semana
              </ButtonLink>
              <Button variant="ghost" block onClick={() => setSheetOpen(false)}>
                Volver al plan
              </Button>
            </>
          ) : (
            <Button variant="primary" size="lg" block onClick={() => setSheetOpen(false)}>
              Conservar en el plan por ahora
            </Button>
          )
        }
      >
        <div className={styles.sheetBody}>
          {actions.length > 1 ? (
            <div className={styles.actionSelector} role="radiogroup" aria-label="Elegir acción del plan">
              {actions.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  role="radio"
                  aria-checked={row.id === activeAction?.id}
                  className={row.id === activeAction?.id ? styles.actionPillOn : styles.actionPill}
                  onClick={() => setSelectedActionId(row.id)}
                >
                  {row.title}
                </button>
              ))}
            </div>
          ) : null}

          {activeAction ? (
            <div className={styles.sideCompare}>
              <div className={styles.sideBox}>
                <span className={styles.sideEyebrow}>Acción del plan</span>
                <strong>{activeAction.title}</strong>
                {activeActionMins > 0 ? (
                  <span className={styles.mutedNote}>
                    {activeAction.occasionsPerWeek} × {activeAction.minutesPerOccasion} min
                  </span>
                ) : null}
              </div>

              <div className={styles.sideBox}>
                <span className={styles.sideEyebrow}>Rutina habitual</span>
                {habitual && habitual.activities.length > 0 ? (
                  <>
                    <label className="mk-mx-sr-only" htmlFor="mk-v7-habitual-pick">
                      Elegir actividad habitual existente
                    </label>
                    <select
                      id="mk-v7-habitual-pick"
                      className={styles.activitySelect}
                      value={selectedActivity?.id ?? ''}
                      onChange={(e) => setSelectedActivityId(e.target.value)}
                    >
                      {habitual.activities.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({formatMinutes(a.minutes)}/sem)
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span className={styles.mutedNote}>Sin actividades habituales cargadas</span>
                )}
              </div>
            </div>
          ) : null}

          {currentLink ? (
            <div className={styles.currentLinkNotice}>
              <span>
                Actualmente vinculada con <strong>{currentLink.lifeActivityTitle}</strong>.
              </span>
              <button
                type="button"
                className={styles.unlinkBtn}
                disabled={busy}
                onClick={() => void handleUnlink(currentLink.id, currentLink.actionTitle)}
              >
                <Unlink size={13} aria-hidden="true" />
                Desvincular
              </button>
            </div>
          ) : null}

          <div className={styles.choices} role="radiogroup" aria-label="Cómo representar esta acción">
            {(
              [
                ...(selectedActivity
                  ? [
                      {
                        id: 'link_existing' as const,
                        icon: <Link2 size={15} aria-hidden="true" />,
                        title: `Relacionar con ${selectedActivity.name}`,
                        hint: 'Usar una actividad que ya existe sin duplicar sesiones ni horas.',
                      },
                    ]
                  : []),
                {
                  id: 'add_habitual' as const,
                  icon: <Plus size={15} aria-hidden="true" />,
                  title: 'Incorporar una actividad nueva',
                  hint:
                    activeActionMins > 0
                      ? `Solo si representa ${formatMinutes(activeActionMins)} semanales adicionales.`
                      : 'Solo si representa una actividad adicional en tu rutina.',
                },
                {
                  id: 'calendar' as const,
                  icon: <Calendar size={15} aria-hidden="true" />,
                  title: 'Organizar solo esta semana',
                  hint: 'No cambia tu rutina habitual.',
                },
                {
                  id: 'keep_unorganized' as const,
                  icon: <Clock size={15} aria-hidden="true" />,
                  title: 'Decidir más adelante',
                  hint: 'Conservar la acción en el plan sin tocar tu semana.',
                },
              ]
            ).map((opt) => {
              const on = choice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={on ? styles.choiceCardOn : styles.choiceCard}
                  onClick={() => setChoice(opt.id)}
                >
                  <span className={styles.choiceIcon}>{opt.icon}</span>
                  <div>
                    <strong className={styles.choiceTitle}>{opt.title}</strong>
                    <span className={styles.choiceHint}>{opt.hint}</span>
                  </div>
                  <span className={on ? styles.radioOn : styles.radioOff} aria-hidden="true">
                    {on ? <Check size={13} strokeWidth={2.6} /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          {choice === 'link_existing' ? (
            <div className={styles.safeLinkNote}>
              <strong>Sin añadir horas automáticamente</strong>
              <span>Vincular no confirma ejecución ni satisface por sí solo el criterio de la acción.</span>
            </div>
          ) : null}

          {habitual && choice === 'add_habitual' && activeActionMins > 0 ? (
            <div className={styles.impactNotice}>
              <Sparkles size={15} color="#ddb878" aria-hidden="true" />
              <span>
                Tu semana habitual pasaría de {formatMinutes(habitual.describedMinutes)} a{' '}
                {formatMinutes(habitual.describedMinutes + activeActionMins)} descritas.
              </span>
            </div>
          ) : null}

          {error ? (
            <p className={styles.errorText} role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </aside>
  );
}
