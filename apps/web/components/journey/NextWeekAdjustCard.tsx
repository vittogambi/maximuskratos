'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Calendar, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth-storage';
import { getLife, postLife } from '@/lib/life-client';
import { addDays } from '@/lib/week-screen';
import { saveLifeWeekReview } from '@/lib/life-v7-api';
import { longCivilDay, shortWeekRange } from '@/lib/life-week';
import { detectProspectiveOverlap, proposedEndInfo } from '@/lib/next-week-overlap';
import { formatMinutes } from '@/app/prototipos/vida/v4/time';
import type { DatedWeekResponse, OccurrenceView, TemplateResponse, VirtualItem } from '@/app/prototipos/vida/life-types';

type PreviewSession = {
  key: string;
  persistedId: string | null;
  activityId: string;
  exclusive: boolean;
  compatibleWith: string[];
  activityTitle: string;
  tramoLabel: string | null;
  typeKey: string;
  habitualKey: string;
  lineOrdinal: number;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  spansNextDay: boolean;
  nominalMinutes: number;
  revision: number;
};

type Props = {
  viewedWeek: string;
  reviewNote: string;
  onApplied: (summary: string) => void;
  onSavedOnly?: (summary: string) => void;
};

const START_PRESETS = ['07:00', '09:00', '12:00', '18:00', '19:00', '20:00'];
const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function extractSessions(
  weekRes: DatedWeekResponse | null,
  tplRes: TemplateResponse | null,
): { mode: 'REALIZED' | 'PREVIEW'; sessions: PreviewSession[] } {
  const metaById = new Map<
    string,
    { title: string; typeKey: string; exclusive: boolean; compatibleWith: string[]; labelsByKey: Map<string, string> }
  >();
  for (const act of tplRes?.activities ?? []) {
    const labelsByKey = new Map<string, string>();
    for (const line of act.policy?.schedule.lines ?? []) {
      if (line.kind === 'CLOCK' && line.label?.trim()) {
        labelsByKey.set(line.key, line.label.trim());
      }
    }
    metaById.set(act.id, {
      title: act.policy?.title ?? 'Actividad',
      typeKey: act.policy?.typeKey ?? 'other',
      exclusive: act.policy?.exclusive ?? true,
      compatibleWith: [...(act.policy?.schedule.compatibleActivityIds ?? [])],
      labelsByKey,
    });
  }

  const mode: 'REALIZED' | 'PREVIEW' = weekRes?.mode === 'REALIZED' ? 'REALIZED' : 'PREVIEW';
  const sessions: PreviewSession[] = [];

  for (const act of weekRes?.activities ?? []) {
    const fallbackPolicy = act.policy ?? act.policies?.[act.policies.length - 1];
    const fallbackMeta = metaById.get(act.id) ?? {
      title: fallbackPolicy?.title ?? 'Actividad',
      typeKey: fallbackPolicy?.typeKey ?? 'other',
      exclusive: fallbackPolicy?.exclusive ?? true,
      compatibleWith: [...(fallbackPolicy?.schedule.compatibleActivityIds ?? [])],
      labelsByKey: new Map<string, string>(),
    };

    if (mode === 'REALIZED') {
      const occs: OccurrenceView[] = act.occurrences ?? [];
      for (const occ of occs) {
        if (occ.status === 'CANCELLED' || occ.nominalMinutes == null || occ.nominalMinutes < 1) continue;
        sessions.push({
          key: occ.id ?? `${act.id}:${occ.habitualKey}:${occ.slot}`,
          persistedId: occ.id ?? null,
          activityId: act.id,
          exclusive: fallbackMeta.exclusive,
          compatibleWith: fallbackMeta.compatibleWith,
          activityTitle: fallbackMeta.title,
          tramoLabel: fallbackMeta.labelsByKey.get(occ.habitualKey) ?? null,
          typeKey: fallbackMeta.typeKey,
          habitualKey: occ.habitualKey,
          lineOrdinal: occ.lineOrdinal,
          plannedDay: occ.plannedDay,
          plannedStart: occ.plannedStart,
          plannedEnd: occ.plannedEnd,
          spansNextDay: Boolean(occ.spansNextDay),
          nominalMinutes: occ.nominalMinutes,
          revision: occ.revision,
        });
      }
    } else {
      const items: VirtualItem[] = act.items ?? [];
      items.forEach((item, idx) => {
        if (!item.nominalMinutes || item.nominalMinutes < 1) return;
        sessions.push({
          key: item.ref || `${act.id}:${item.habitualKey}:${idx}`,
          persistedId: null,
          activityId: act.id,
          exclusive: fallbackMeta.exclusive,
          compatibleWith: fallbackMeta.compatibleWith,
          activityTitle: fallbackMeta.title,
          tramoLabel: fallbackMeta.labelsByKey.get(item.habitualKey) ?? null,
          typeKey: fallbackMeta.typeKey,
          habitualKey: item.habitualKey,
          lineOrdinal: item.lineOrdinal,
          plannedDay: item.plannedDay,
          plannedStart: item.plannedStart,
          plannedEnd: item.plannedEnd,
          spansNextDay: Boolean(item.spansNextDay),
          nominalMinutes: item.nominalMinutes,
          revision: 0,
        });
      });
    }
  }

  // Prioritize non-sleep activities first so users see Gym / Work / Training before Sleep
  sessions.sort((a, b) => {
    const aSleep = a.typeKey === 'sleep' ? 1 : 0;
    const bSleep = b.typeKey === 'sleep' ? 1 : 0;
    if (aSleep !== bSleep) return aSleep - bSleep;
    return (a.plannedDay ?? '9999').localeCompare(b.plannedDay ?? '9999') || a.activityTitle.localeCompare(b.activityTitle);
  });

  return { mode, sessions };
}

export function NextWeekAdjustCard({ viewedWeek, reviewNote, onApplied, onSavedOnly }: Props) {
  const nextWeekStart = addDays(viewedWeek, 7);
  const nextWeekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addDays(nextWeekStart, i);
        return { iso, label: `${DAY_SHORT[i]} ${Number(iso.slice(8))}` };
      }),
    [nextWeekStart],
  );

  const [mode, setMode] = useState<'loading' | 'REALIZED' | 'PREVIEW'>('loading');
  const [sessions, setSessions] = useState<PreviewSession[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [targetDay, setTargetDay] = useState<string>(nextWeekDays[1]?.iso ?? nextWeekStart);
  const [targetStart, setTargetStart] = useState<string>('19:00');
  const [busy, setBusy] = useState(false);
  const [savingDecision, setSavingDecision] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedText, setAppliedText] = useState<string | null>(null);
  const [savedOnlyText, setSavedOnlyText] = useState<string | null>(null);

  const openKeyRef = useRef<string | null>(null);
  const moveKeyRef = useRef<string | null>(null);
  const moveSignatureRef = useRef<string>('');

  const loadPreview = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !nextWeekStart) return;
    setMode('loading');
    const [weekRes, tplRes] = await Promise.all([
      getLife(token, `/life/week?weekStart=${encodeURIComponent(nextWeekStart)}`),
      getLife(token, '/life/template'),
    ]);
    const parsed = extractSessions(
      !weekRes.unknown && weekRes.status < 400 ? (weekRes.body as unknown as DatedWeekResponse) : null,
      !tplRes.unknown && tplRes.status < 400 ? (tplRes.body as unknown as TemplateResponse) : null,
    );
    setMode(parsed.mode);
    setSessions(parsed.sessions);
    if (parsed.sessions[0]) {
      setSelectedKey((prev) => (parsed.sessions.some((s) => s.key === prev) ? prev : parsed.sessions[0]!.key));
      const first = parsed.sessions[0]!;
      if (first.plannedDay) {
        const nextIdx = Math.min(6, Math.max(0, nextWeekDays.findIndex((d) => d.iso === first.plannedDay) + 1));
        setTargetDay(nextWeekDays[nextIdx]?.iso ?? first.plannedDay);
      }
      if (first.plannedStart && START_PRESETS.includes(first.plannedStart)) {
        setTargetStart(first.plannedStart);
      }
    }
  }, [nextWeekStart, nextWeekDays]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const selected = sessions.find((s) => s.key === selectedKey) ?? null;

  const overlapWarning = useMemo(() => {
    if (!selected) return null;
    return detectProspectiveOverlap(selected, targetDay, targetStart, sessions);
  }, [selected, sessions, targetDay, targetStart]);

  async function handleConfirmAdjust() {
    const token = getAccessToken();
    if (!token || busy || !selected) return;
    setBusy(true);
    setError(null);
    setAppliedText(null);
    setSavedOnlyText(null);

    let openedDuringAttempt = false;

    try {
      let realOcc = selected;

      if (mode !== 'REALIZED' || !realOcc.persistedId) {
        if (!openKeyRef.current) {
          openKeyRef.current = `rev-open-${nextWeekStart}-${Date.now()}`;
        }
        const openRes = await postLife(token, '/life/weeks/open', {
          weekStart: nextWeekStart,
          allowNextWeek: true,
          commandKey: openKeyRef.current,
        });
        if (openRes.unknown || openRes.status >= 400) {
          throw new Error(
            typeof openRes.body?.message === 'string'
              ? openRes.body.message
              : 'No pudimos preparar la próxima semana.',
          );
        }
        openedDuringAttempt = true;

        const [freshWeekRes, tplRes] = await Promise.all([
          getLife(token, `/life/week?weekStart=${encodeURIComponent(nextWeekStart)}`),
          getLife(token, '/life/template'),
        ]);
        const fresh = extractSessions(
          !freshWeekRes.unknown && freshWeekRes.status < 400
            ? (freshWeekRes.body as unknown as DatedWeekResponse)
            : null,
          !tplRes.unknown && tplRes.status < 400 ? (tplRes.body as unknown as TemplateResponse) : null,
        );
        setMode(fresh.mode);
        setSessions(fresh.sessions);

        const matched =
          fresh.sessions.find(
            (s) =>
              s.activityId === selected.activityId &&
              s.habitualKey === selected.habitualKey &&
              s.plannedDay === selected.plannedDay &&
              s.persistedId,
          ) ??
          fresh.sessions.find(
            (s) => s.activityId === selected.activityId && s.habitualKey === selected.habitualKey && s.persistedId,
          ) ??
          fresh.sessions.find((s) => s.activityId === selected.activityId && s.persistedId);

        if (!matched || !matched.persistedId) {
          throw new Error(
            'La próxima semana quedó preparada, pero no encontramos una sesión disponible de esa actividad para mover.',
          );
        }
        realOcc = matched;
        setSelectedKey(matched.key);
      }

      const signature = `${realOcc.persistedId}|${targetDay}|${targetStart}|${realOcc.revision}`;
      if (moveSignatureRef.current !== signature || !moveKeyRef.current) {
        moveSignatureRef.current = signature;
        moveKeyRef.current = `rev-adj-${realOcc.persistedId}-${Date.now()}`;
      }

      const endpoint = realOcc.plannedDay
        ? `/life/occurrences/${encodeURIComponent(realOcc.persistedId!)}/move`
        : `/life/occurrences/${encodeURIComponent(realOcc.persistedId!)}/place`;

      const writeRes = await postLife(token, endpoint, {
        commandKey: moveKeyRef.current,
        expectedRevision: realOcc.revision,
        day: targetDay,
        start: targetStart,
        exception: true,
        allowNextWeek: true,
      });

      if (writeRes.unknown || writeRes.status >= 400) {
        const msg =
          typeof writeRes.body?.message === 'string'
            ? writeRes.body.message
            : 'No se pudo mover la sesión.';
        if (openedDuringAttempt) {
          throw new Error(
            `La próxima semana quedó preparada, pero no se pudo mover la sesión (${msg}). Reintenta para aplicar solo el movimiento.`,
          );
        }
        throw new Error(msg);
      }

      // Verify persisted result from fresh read before declaring applied
      const verifyWeekRes = await getLife(token, `/life/week?weekStart=${encodeURIComponent(nextWeekStart)}`);
      const verifiedBody =
        !verifyWeekRes.unknown && verifyWeekRes.status < 400
          ? (verifyWeekRes.body as unknown as DatedWeekResponse)
          : null;
      const verifiedOcc = verifiedBody?.activities
        ?.find((a) => a.id === realOcc.activityId)
        ?.occurrences?.find((o) => o.id === realOcc.persistedId);

      if (!verifiedOcc || verifiedOcc.plannedDay !== targetDay || verifiedOcc.plannedStart !== targetStart) {
        throw new Error('El servidor respondió, pero el nuevo horario no quedó confirmado. Vuelve a comprobar.');
      }

      const targetDayLabel = longCivilDay(targetDay);
      const summary = `Ajuste aplicado: ${realOcc.activityTitle} el ${targetDayLabel} a las ${targetStart} (solo próxima semana).`;
      await saveLifeWeekReview(token, {
        weekStart: viewedWeek,
        note: reviewNote.trim() || null,
        decision: 'ADJUST_NEXT_WEEK',
        adjustmentSummary: summary,
        appliedScope: 'NEXT_WEEK',
      });

      openKeyRef.current = null;
      moveKeyRef.current = null;
      setAppliedText(summary);
      await loadPreview();
      onApplied(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos aplicar el ajuste.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDecisionOnly() {
    const token = getAccessToken();
    if (!token || savingDecision || !selected) return;
    setSavingDecision(true);
    setError(null);
    try {
      const targetDayLabel = longCivilDay(targetDay);
      const summary = `Decisión guardada sin aplicar: mover ${selected.activityTitle} al ${targetDayLabel} a las ${targetStart}.`;
      const res = await saveLifeWeekReview(token, {
        weekStart: viewedWeek,
        note: reviewNote.trim() || null,
        decision: 'ADJUST_NEXT_WEEK',
        adjustmentSummary: summary,
        appliedScope: 'NONE',
      });
      if (!res.ok) throw new Error(res.message ?? 'No pudimos guardar la decisión.');
      setSavedOnlyText('Decisión guardada sin modificar la próxima semana ni tu rutina habitual.');
      onSavedOnly?.(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar la decisión.');
    } finally {
      setSavingDecision(false);
    }
  }

  const endInfo = useMemo(() => {
    if (!selected) return null;
    return proposedEndInfo(targetDay, targetStart, selected.nominalMinutes);
  }, [selected, targetDay, targetStart]);

  const shortDay = (iso: string) => {
    const found = nextWeekDays.find((d) => d.iso === iso);
    if (found) return found.label;
    const [y, m, d] = iso.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const idx = dow === 0 ? 6 : dow - 1;
    return `${DAY_SHORT[idx]} ${d}`;
  };

  return (
    <div
      style={{
        display: 'grid',
        gap: 12,
        padding: 15,
        borderRadius: 16,
        background: '#0c0d10',
        border: '1px solid rgba(221, 184, 120, 0.28)',
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 650, color: '#f4f1ea' }}>
          <Calendar size={16} color="#ddb878" aria-hidden="true" />
          Próxima semana ({shortWeekRange(nextWeekStart)})
        </span>
        <span style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>
          {mode === 'REALIZED' ? 'Semana preparada' : 'Vista previa sin abrir'}
        </span>
      </div>

      {mode === 'loading' ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>
          Cargando sesiones de la próxima semana…
        </p>
      ) : sessions.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>
          No tienes sesiones cuantificadas previstas para la próxima semana. Puedes guardar tu decisión sin modificar horarios o ajustar tu rutina desde Semana.
        </p>
      ) : (
        <>
          <label style={{ display: 'grid', gap: 4, minWidth: 0 }}>
            <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>Sesión a adaptar</span>
            <select
              value={selectedKey}
              onChange={(e) => {
                setSelectedKey(e.target.value);
                setError(null);
              }}
              style={{
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                boxSizing: 'border-box',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.12)',
                background: '#14161a',
                color: '#f4f1ea',
                fontSize: 16,
              }}
            >
              {sessions.slice(0, 14).map((s) => (
                <option key={s.key} value={s.key}>
                  {`${s.tramoLabel || s.activityTitle} · ${s.plannedDay ? shortDay(s.plannedDay) : 'Flexible'}${s.plannedStart ? `, ${s.plannedStart}` : ''}`}
                </option>
              ))}
            </select>
            {selected ? (
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                {`${selected.tramoLabel || selected.activityTitle} · ${selected.plannedDay ? longCivilDay(selected.plannedDay) : 'Sin día fijo'}${selected.plannedStart ? `, ${selected.plannedStart}–${selected.plannedEnd ?? ''}` : ''} (${formatMinutes(selected.nominalMinutes)})`}
              </span>
            ) : null}
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
            <label style={{ display: 'grid', gap: 4, minWidth: 0 }}>
              <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>Nuevo día</span>
              <select
                value={targetDay}
                onChange={(e) => setTargetDay(e.target.value)}
                style={{
                  width: '100%',
                  maxWidth: '100%',
                  minWidth: 0,
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: '#14161a',
                  color: '#f4f1ea',
                  fontSize: 16,
                }}
              >
                {nextWeekDays.map((d) => (
                  <option key={d.iso} value={d.iso}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, minWidth: 0 }}>
              <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>Nueva hora</span>
              <select
                value={targetStart}
                onChange={(e) => setTargetStart(e.target.value)}
                style={{
                  width: '100%',
                  maxWidth: '100%',
                  minWidth: 0,
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: '#14161a',
                  color: '#f4f1ea',
                  fontSize: 16,
                }}
              >
                {START_PRESETS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
            <div style={{ padding: 11, borderRadius: 10, background: '#14161a', display: 'grid', gap: 3 }}>
              <span style={{ color: 'var(--color-text-secondary)', fontSize: 11 }}>Antes</span>
              <strong style={{ color: '#f4f1ea', fontSize: 13.5 }}>
                {selected?.plannedDay ? longCivilDay(selected.plannedDay) : 'Sin día fijo'}
              </strong>
              <span style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>
                {selected?.plannedStart
                  ? `${selected.plannedStart}–${selected.plannedEnd ?? ''}`
                  : 'Sin hora definida'}
              </span>
            </div>
            <div style={{ padding: 11, borderRadius: 10, background: overlapWarning ? 'rgba(221, 184, 120, 0.1)' : 'rgba(130, 199, 167, 0.1)', border: overlapWarning ? '1px solid rgba(221, 184, 120, 0.35)' : '1px solid rgba(130, 199, 167, 0.25)', display: 'grid', gap: 3 }}>
              <span style={{ color: overlapWarning ? '#ddb878' : '#82c7a7', fontSize: 11 }}>Propuesta</span>
              <strong style={{ color: '#f4f1ea', fontSize: 13.5 }}>
                {endInfo?.spansNextDay
                  ? `${shortDay(targetDay)} → ${shortDay(endInfo.endIso)}`
                  : longCivilDay(targetDay)}
              </strong>
              <span style={{ color: overlapWarning ? '#ddb878' : '#82c7a7', fontSize: 12 }}>
                {endInfo
                  ? endInfo.spansNextDay
                    ? `${targetStart} → ${endInfo.endClock} del día siguiente (${formatMinutes(selected?.nominalMinutes ?? 0)})`
                    : `${targetStart}–${endInfo.endClock} (${formatMinutes(selected?.nominalMinutes ?? 0)})`
                  : targetStart}
              </span>
            </div>
          </div>

          {overlapWarning ? (
            <p
              data-testid="next-week-overlap-warning"
              role="status"
              style={{
                margin: 0,
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid rgba(221, 184, 120, 0.35)',
                background: 'rgba(221, 184, 120, 0.1)',
                fontSize: 12.5,
                color: '#f3f1ed',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                lineHeight: 1.4,
              }}
            >
              <AlertTriangle size={15} color="#ddb878" aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
              <span>
                {`Coincide con ${overlapWarning.title} · ${shortDay(overlapWarning.overlapStartIso)}, ${overlapWarning.overlapStartClock}–${overlapWarning.spansNextDay ? `${shortDay(overlapWarning.overlapEndIso)}, ` : ''}${overlapWarning.overlapEndClock} · ${formatMinutes(overlapWarning.overlapMinutes)} (${mode === 'REALIZED' ? 'en la semana preparada' : 'proyectado de tu rutina habitual'}). Esa actividad no se alterará.`}
              </span>
            </p>
          ) : (
            <p data-testid="next-week-no-overlap" style={{ margin: 0, fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
              {mode === 'REALIZED'
                ? 'Sin coincidencias en los bloques preparados para ese horario. No garantiza disponibilidad.'
                : 'Sin coincidencias con tu rutina habitual proyectada para ese horario. La semana aún no está preparada.'}
            </p>
          )}

          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-text-secondary)', lineHeight: 1.45 }}>
            Alcance: se modifica solo una sesión de la próxima semana. Tu rutina habitual y tus registros anteriores no cambian.
          </p>

          {appliedText ? (
            <p style={{ margin: 0, fontSize: 13, color: '#82c7a7', display: 'flex', alignItems: 'center', gap: 6 }} role="status">
              <Check size={15} aria-hidden="true" />
              <span>{appliedText}</span>
            </p>
          ) : null}

          {savedOnlyText ? (
            <p style={{ margin: 0, fontSize: 13, color: '#ddb878' }} role="status">
              {savedOnlyText}
            </p>
          ) : null}

          {error ? (
            <p style={{ margin: 0, fontSize: 13, color: '#f28b82' }} role="alert">
              {error}
            </p>
          ) : null}

          <div style={{ display: 'grid', gap: 8 }}>
            <Button
              variant="primary"
              size="lg"
              block
              loading={busy}
              loadingLabel="Aplicando ajuste…"
              onClick={() => void handleConfirmAdjust()}
            >
              Aplicar a la próxima semana
            </Button>
            <Button
              variant="secondary"
              block
              loading={savingDecision}
              loadingLabel="Guardando…"
              disabled={busy}
              onClick={() => void handleSaveDecisionOnly()}
            >
              Guardar decisión sin aplicar
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
