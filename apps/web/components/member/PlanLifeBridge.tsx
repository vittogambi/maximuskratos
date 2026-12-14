'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Check, ChevronRight, Sparkles } from 'lucide-react';
import { getAccessToken } from '@/lib/auth-storage';
import { getLife, postLife } from '@/lib/life-client';
import { commandKey, toInventoryActivity } from '@/app/prototipos/vida/present';
import { projectAgenda } from '@/app/prototipos/vida/v4/agenda';
import { formatMinutes, WEEK_MINUTES } from '@/app/prototipos/vida/v4/time';
import type { TemplateResponse } from '@/app/prototipos/vida/life-types';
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
  clockedMinutes: number;
  unscheduledMinutes: number;
  undescribedMinutes: number;
  activities: Array<{ id: string; name: string; minutes: number }>;
};

type IncorporationChoice = 'calendar' | 'add_habitual' | 'keep_unorganized';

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
}: {
  planId: string;
  territory?: string | null;
  actions: PlanActionSummary[];
  designedWeeklyMinutes: number | null;
}) {
  const [habitual, setHabitual] = useState<HabitualSummary | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedActionId, setSelectedActionId] = useState<string>(actions[0]?.id ?? '');
  const [choice, setChoice] = useState<IncorporationChoice>('calendar');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadHabitual = () => {
    const token = getAccessToken();
    if (!token) return;
    getLife(token, '/life/template')
      .then((res) => {
        if (res.unknown || res.status >= 400 || !res.body) return;
        const tpl = res.body as unknown as TemplateResponse;
        const incorporated = (tpl.activities ?? [])
          .map(toInventoryActivity)
          .filter((a) => a.incorporation === 'INCORPORATED' && a.type !== 'metric');
        if (incorporated.length === 0) return;
        const proj = projectAgenda(incorporated);
        setHabitual({
          describedMinutes: proj.describedMinutes,
          clockedMinutes: proj.clockedMinutes,
          unscheduledMinutes: proj.unscheduledMinutes,
          undescribedMinutes: proj.undescribedMinutes,
          activities: incorporated.map((item) => ({
            id: item.id,
            name: item.name,
            minutes:
              item.schedule.kind === 'weekly_hours'
                ? item.schedule.minutes
                : item.schedule.kind === 'weekly_sessions'
                  ? item.schedule.count * item.schedule.minutes
                  : item.schedule.kind === 'daily_duration'
                    ? item.schedule.minutes * item.schedule.days.length
                    : 0,
          })),
        });
      })
      .catch(() => setHabitual(null));
  };

  useEffect(() => {
    loadHabitual();
  }, []);

  useEffect(() => {
    if (!selectedActionId && actions[0]) setSelectedActionId(actions[0].id);
  }, [actions, selectedActionId]);

  const activeAction = actions.find((a) => a.id === selectedActionId) ?? actions[0] ?? null;
  const activeActionMins = activeAction ? actionWeeklyMinutes(activeAction) : 0;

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
        title: activeAction.title,
        type: activityType,
        incorporation: 'INCORPORATED',
        commitment: 'COMMITTED',
        schedule: { kind: 'weekly_sessions', count: freq, minutes: mins },
      });
      if (!res.ok) {
        setError('No pudimos incorporar esta actividad a tu rutina habitual. Inténtalo nuevamente.');
      } else {
        setFeedback(`«${activeAction.title}» quedó incorporada como actividad semanal (${freq} × ${mins} min). Ya puedes organizarla en Semana.`);
        loadHabitual();
        setSheetOpen(false);
      }
    } catch {
      setError('No pudimos conectar con tu rutina habitual.');
    } finally {
      setBusy(false);
    }
  }

  const denom = Math.max(WEEK_MINUTES, habitual?.describedMinutes ?? 0, 1);
  const clockPct = habitual ? Math.min(100, (habitual.clockedMinutes / denom) * 100) : 0;
  const flexPct = habitual ? Math.min(100 - clockPct, (habitual.unscheduledMinutes / denom) * 100) : 0;

  return (
    <aside className={styles.bridgeWrap} aria-label="Relación con tu semana">
      {habitual ? (
        <section className={styles.card}>
          <div className={styles.cardTop}>
            <p className={styles.eyebrow}>Tu realidad habitual</p>
            <span className={styles.denom}>de 168 h descritas</span>
          </div>
          <p className={styles.bigMetric}>{formatMinutes(habitual.describedMinutes)}</p>
          <div className={styles.stackBar} role="img" aria-label={`Con horario ${formatMinutes(habitual.clockedMinutes)}, flexible ${formatMinutes(habitual.unscheduledMinutes)}`}>
            {clockPct > 0 ? <i className={styles.segClock} style={{ width: `${clockPct}%` }} /> : null}
            {flexPct > 0 ? <i className={styles.segFlex} style={{ width: `${flexPct}%` }} /> : null}
          </div>
          <p className={styles.mutedNote}>
            {formatMinutes(habitual.undescribedMinutes)} sin describir. No equivale necesariamente a tiempo libre.
          </p>
          {designedWeeklyMinutes && designedWeeklyMinutes > 0 ? (
            <div className={styles.dedicationDivider}>
              <strong className={styles.dedicationVal}>{formatMinutes(designedWeeklyMinutes)}</strong>
              <span className={styles.mutedNote}>
                Dedicación diseñada en este plan. No se suma automáticamente a tu rutina.
              </span>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Llévalo a tu vida</h2>
        <p className={styles.mutedNote}>
          Revisa si estas acciones corresponden a actividades que ya haces o si quieres organizarlas en tu semana concreta.
        </p>

        {feedback ? (
          <p className={styles.successBanner} role="status">
            {feedback}
          </p>
        ) : null}

        <div className={styles.actionsCol}>
          {actions.length > 0 ? (
            <Button variant="primary" size="lg" block onClick={() => setSheetOpen(true)}>
              ¿Cómo encaja en mi semana?
            </Button>
          ) : null}
          <ButtonLink variant="secondary" block href={`/semana/acciones?planId=${encodeURIComponent(planId)}`}>
            <Calendar size={16} aria-hidden="true" />
            Abrir calendario de acciones
          </ButtonLink>
          <Link href="/semana" className={styles.inlineLink}>
            <span>Consultar mi semana habitual</span>
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="¿Cómo encaja este cambio?"
        description="No necesitas duplicar lo que ya forma parte de tu vida. Tú decides cómo representarlo."
        actions={
          choice === 'calendar' ? (
            <>
              <ButtonLink variant="primary" size="lg" block href={`/semana/acciones?planId=${encodeURIComponent(planId)}`}>
                Organizar en calendario de acciones
              </ButtonLink>
              <Button variant="ghost" block onClick={() => setSheetOpen(false)}>
                Cerrar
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
          ) : (
            <Button variant="primary" size="lg" block onClick={() => setSheetOpen(false)}>
              Mantener sin modificar mi rutina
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
            <div className={styles.compareBox}>
              <div className={styles.compareHead}>
                <strong>{activeAction.title}</strong>
                {activeActionMins > 0 ? (
                  <span className={styles.badge}>
                    {activeAction.occasionsPerWeek} × {activeAction.minutesPerOccasion} min
                  </span>
                ) : null}
              </div>
              {habitual && habitual.activities.length > 0 ? (
                <p className={styles.mutedNote}>
                  En tu rutina ya tienes registradas: {habitual.activities.slice(0, 5).map((a) => a.name).join(', ')}.
                  Revisa si esta acción se relaciona con alguna antes de añadir tiempo nuevo.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className={styles.choices} role="radiogroup" aria-label="Opciones de incorporación">
            {(
              [
                {
                  id: 'calendar' as const,
                  title: 'Organizar en calendario de acciones',
                  hint: 'Planifica fechas concretas sin duplicar ni alterar tu rutina habitual.',
                },
                {
                  id: 'add_habitual' as const,
                  title: 'Incorporar como actividad nueva en mi semana',
                  hint:
                    activeActionMins > 0
                      ? `Añade explícitamente ${formatMinutes(activeActionMins)} semanales a tu rutina habitual.`
                      : 'Añade explícitamente esta actividad a tu inventario semanal.',
                },
                {
                  id: 'keep_unorganized' as const,
                  title: 'Dejarla por organizar por ahora',
                  hint: 'Conserva la acción dentro del plan sin modificar tu semana.',
                },
              ] as const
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
