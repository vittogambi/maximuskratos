'use client';

import { useEffect, useState } from 'react';
import { Calendar, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth-storage';
import { getLife, postLife } from '@/lib/life-client';
import { addDays } from '@/lib/week-screen';
import { saveLifeWeekReview } from '@/lib/life-v7-api';

type NextWeekOccurrence = {
  id: string;
  activityId: string;
  activityTitle: string;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  nominalMinutes: number | null;
  revision: number;
};

type Props = {
  viewedWeek: string;
  reviewNote: string;
  onApplied: (summary: string) => void;
};

const START_PRESETS = ['07:00', '09:00', '18:00', '19:00', '20:00'];
const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function NextWeekAdjustCard({ viewedWeek, reviewNote, onApplied }: Props) {
  const nextWeekStart = addDays(viewedWeek, 7);
  const nextWeekDays = Array.from({ length: 7 }, (_, i) => ({
    iso: addDays(nextWeekStart, i),
    label: `${DAY_SHORT[i]} ${Number(addDays(nextWeekStart, i).slice(8))}`,
  }));

  const [mode, setMode] = useState<'loading' | 'OPEN' | 'ABSENT'>('loading');
  const [occurrences, setOccurrences] = useState<NextWeekOccurrence[]>([]);
  const [selectedOccId, setSelectedOccId] = useState<string>('');
  const [targetDay, setTargetDay] = useState<string>(nextWeekDays[0]?.iso ?? nextWeekStart);
  const [targetStart, setTargetStart] = useState<string>('19:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedText, setAppliedText] = useState<string | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !nextWeekStart) return;
    let cancelled = false;
    setMode('loading');
    Promise.all([
      getLife(token, `/life/snapshot?weekStart=${encodeURIComponent(nextWeekStart)}`),
      getLife(token, '/life/template'),
    ]).then(([snapRes, tplRes]) => {
      if (cancelled) return;
      const tplActs = Array.isArray(tplRes.body?.activities)
        ? (tplRes.body.activities as { id: string; title?: string; name?: string }[])
        : [];
      const titleById = new Map(tplActs.map((a) => [a.id, a.title ?? a.name ?? 'Actividad']));
      const snapMode = snapRes.body?.mode === 'OPEN' ? 'OPEN' : 'ABSENT';
      setMode(snapMode);
      const rawOccs = Array.isArray(snapRes.body?.occurrences)
        ? (snapRes.body.occurrences as Record<string, unknown>[])
        : [];
      const live: NextWeekOccurrence[] = rawOccs
        .filter((o) => o.status !== 'CANCELLED' && o.nominalMinutes != null)
        .map((o) => ({
          id: String(o.id),
          activityId: String(o.activityId),
          activityTitle: titleById.get(String(o.activityId)) ?? 'Actividad',
          plannedDay: typeof o.plannedDay === 'string' ? o.plannedDay : null,
          plannedStart: typeof o.plannedStart === 'string' ? o.plannedStart : null,
          plannedEnd: typeof o.plannedEnd === 'string' ? o.plannedEnd : null,
          nominalMinutes: typeof o.nominalMinutes === 'number' ? o.nominalMinutes : null,
          revision: typeof o.revision === 'number' ? o.revision : 0,
        }));
      setOccurrences(live);
      if (live[0]) {
        setSelectedOccId(live[0].id);
        if (live[0].plannedDay) setTargetDay(live[0].plannedDay);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [nextWeekStart]);

  const selectedOcc = occurrences.find((o) => o.id === selectedOccId) ?? null;

  async function handleConfirmAdjust() {
    const token = getAccessToken();
    if (!token || busy) return;
    setBusy(true);
    setError(null);
    try {
      let targetOcc = selectedOcc;
      if (mode === 'ABSENT') {
        const openRes = await postLife(token, '/life/weeks/open', {
          weekStart: nextWeekStart,
          commandKey: `rev-open-${nextWeekStart}-${Date.now()}`,
        });
        if (openRes.unknown || openRes.status >= 400) {
          throw new Error(
            typeof openRes.body?.message === 'string'
              ? openRes.body.message
              : 'No pudimos preparar la próxima semana.',
          );
        }
        const snapRes = await getLife(token, `/life/snapshot?weekStart=${encodeURIComponent(nextWeekStart)}`);
        const rawOccs = Array.isArray(snapRes.body?.occurrences)
          ? (snapRes.body.occurrences as Record<string, unknown>[])
          : [];
        const firstLive = rawOccs.find((o) => o.status !== 'CANCELLED' && o.nominalMinutes != null);
        if (firstLive) {
          targetOcc = {
            id: String(firstLive.id),
            activityId: String(firstLive.activityId),
            activityTitle: 'Sesión',
            plannedDay: typeof firstLive.plannedDay === 'string' ? firstLive.plannedDay : null,
            plannedStart: typeof firstLive.plannedStart === 'string' ? firstLive.plannedStart : null,
            plannedEnd: typeof firstLive.plannedEnd === 'string' ? firstLive.plannedEnd : null,
            nominalMinutes: typeof firstLive.nominalMinutes === 'number' ? firstLive.nominalMinutes : null,
            revision: typeof firstLive.revision === 'number' ? firstLive.revision : 0,
          };
        }
        setMode('OPEN');
      }

      if (!targetOcc) {
        throw new Error('No hay sesiones cuantificadas disponibles en la próxima semana para mover.');
      }

      const endpoint = targetOcc.plannedDay
        ? `/life/occurrences/${encodeURIComponent(targetOcc.id)}/move`
        : `/life/occurrences/${encodeURIComponent(targetOcc.id)}/place`;

      const writeRes = await postLife(token, endpoint, {
        commandKey: `rev-adj-${targetOcc.id}-${Date.now()}`,
        expectedRevision: targetOcc.revision,
        day: targetDay,
        start: targetStart,
      });

      if (writeRes.unknown || writeRes.status >= 400) {
        throw new Error(
          typeof writeRes.body?.message === 'string'
            ? writeRes.body.message
            : 'No se pudo aplicar el ajuste. Tu intención sigue intacta para reintentar.',
        );
      }

      const summary = `${targetOcc.activityTitle} movida al ${targetDay} a las ${targetStart} (solo próxima semana).`;
      await saveLifeWeekReview(token, {
        weekStart: viewedWeek,
        note: reviewNote.trim() || null,
        decision: 'ADJUST_NEXT_WEEK',
        adjustmentSummary: summary,
        appliedScope: 'NEXT_WEEK',
      });
      setAppliedText(summary);
      onApplied(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos aplicar el ajuste.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        display: 'grid',
        gap: 12,
        padding: 14,
        borderRadius: 14,
        background: '#0c0d10',
        border: '1px solid rgba(221, 184, 120, 0.28)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Calendar size={16} color="#ddb878" aria-hidden="true" />
        <strong style={{ fontSize: 14, color: '#f4f1ea' }}>Ajuste concreto · Próxima semana ({nextWeekStart})</strong>
      </div>

      {mode === 'ABSENT' ? (
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
          La próxima semana todavía está en vista previa. Al confirmar, la prepararemos y aplicaremos este ajuste sin tocar tu rutina habitual ni semanas pasadas.
        </p>
      ) : null}

      {occurrences.length > 0 ? (
        <label style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>Sesión a mover</span>
          <select
            value={selectedOccId}
            onChange={(e) => setSelectedOccId(e.target.value)}
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid rgba(255,255,255,0.12)',
              background: '#14161a',
              color: '#f4f1ea',
              fontSize: 15,
            }}
          >
            {occurrences.slice(0, 12).map((o) => (
              <option key={o.id} value={o.id}>
                {o.activityTitle} · {o.plannedDay ?? 'Flexible'} {o.plannedStart ?? ''}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <label style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>Nuevo día</span>
          <select
            value={targetDay}
            onChange={(e) => setTargetDay(e.target.value)}
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid rgba(255,255,255,0.12)',
              background: '#14161a',
              color: '#f4f1ea',
              fontSize: 15,
            }}
          >
            {nextWeekDays.map((d) => (
              <option key={d.iso} value={d.iso}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>Nueva hora</span>
          <select
            value={targetStart}
            onChange={(e) => setTargetStart(e.target.value)}
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid rgba(255,255,255,0.12)',
              background: '#14161a',
              color: '#f4f1ea',
              fontSize: 15,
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

      {/* Before / After Preview */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={{ padding: 10, borderRadius: 10, background: '#14161a', fontSize: 12.5 }}>
          <span style={{ display: 'block', color: 'var(--color-text-secondary)', fontSize: 11 }}>Antes</span>
          <strong style={{ color: '#f4f1ea' }}>
            {selectedOcc ? `${selectedOcc.plannedDay ?? 'Flexible'} · ${selectedOcc.plannedStart ?? 'Sin hora'}` : 'Vista previa'}
          </strong>
        </div>
        <div style={{ padding: 10, borderRadius: 10, background: 'rgba(142, 200, 170, 0.12)', fontSize: 12.5 }}>
          <span style={{ display: 'block', color: '#8ec8aa', fontSize: 11 }}>Propuesta (solo próxima semana)</span>
          <strong style={{ color: '#8ec8aa' }}>{`${targetDay} · ${targetStart}`}</strong>
        </div>
      </div>

      {appliedText ? (
        <p style={{ margin: 0, fontSize: 13, color: '#8ec8aa', display: 'flex', alignItems: 'center', gap: 6 }} role="status">
          <Check size={15} aria-hidden="true" />
          <span>{appliedText}</span>
        </p>
      ) : null}

      {error ? (
        <p style={{ margin: 0, fontSize: 13, color: '#f28b82' }} role="alert">
          {error}
        </p>
      ) : null}

      <Button
        variant="primary"
        size="lg"
        block
        loading={busy}
        loadingLabel="Aplicando ajuste…"
        onClick={() => void handleConfirmAdjust()}
      >
        Confirmar ajuste para próxima semana
      </Button>
    </div>
  );
}
