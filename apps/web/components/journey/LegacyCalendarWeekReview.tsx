'use client';

import { useMemo, useState } from 'react';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { closeWeek, previewWeek, type CalendarPayload } from '@/lib/journey-api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { reviewGuidance } from '@/lib/review-guidance';
import { addDays } from '@/lib/week-screen';
import { Button, ButtonLink } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import styles from './WeekReview.module.css';

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function futureOccasions(from: string, weekday: number, intervalDays: number): string[] {
  if (!from) return [];
  const dates: string[] = [];
  for (let offset = 0; offset < 21; offset += 1) {
    const date = addDays(from, offset);
    const [y, m, d] = date.split('-').map(Number);
    if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === weekday) dates.push(date);
  }
  const every = Math.max(1, Math.round(Math.max(7, intervalDays) / 7));
  return dates.filter((_, index) => index % every === 0);
}

type Plan = CalendarPayload['plans'][number];

export function LegacyCalendarWeekReview({
  plans,
  viewedWeek,
  weekClosed,
  liveActions,
  pausedActions,
  onClosed,
}: {
  plans: Plan[];
  viewedWeek: string;
  weekClosed: boolean;
  liveActions: Plan['actions'];
  pausedActions: Plan['actions'];
  onClosed: () => void;
}) {
  const [note, setNote] = useState('');
  const [decisions, setDecisions] = useState<Record<string, 'KEEP' | 'REDUCE' | 'SUBSTITUTE' | 'PAUSE' | 'RESUME' | 'CLOSE'>>({});
  const [outcomes, setOutcomes] = useState<Record<string, string>>({});
  const [strategies, setStrategies] = useState<Record<string, string>>({});
  const [weekdays, setWeekdays] = useState<Record<string, string>>({});
  const [intervals, setIntervals] = useState<Record<string, string>>({});
  const [result, setResult] = useState<'MOVED' | 'STUCK' | 'UNKNOWN'>('UNKNOWN');
  const [preview, setPreview] = useState<string[]>([]);
  const [bodyCareLow, setBodyCareLow] = useState(false);
  const [directionChanged, setDirectionChanged] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [closedOk, setClosedOk] = useState(false);

  const dirty = useMemo(
    () => !weekClosed && !closedOk && (
      note.trim() !== ''
      || Object.keys(decisions).length > 0
      || Object.values(outcomes).some((v) => v.trim() !== '')
    ),
    [weekClosed, closedOk, note, decisions, outcomes],
  );
  useLeaveGuard(dirty);

  const doneCount = liveActions.filter((action) => action.active !== false).length;

  function reviewBody() {
    const next: Record<string, { title?: string; weekday?: number; intervalDays?: number }> = {};
    for (const [id, decision] of Object.entries(decisions)) {
      if (decision === 'KEEP' || decision === 'PAUSE' || decision === 'CLOSE' || decision === 'RESUME') continue;
      const weekday = weekdays[id] === '' || weekdays[id] == null ? undefined : Number(weekdays[id]);
      const intervalDays = intervals[id] ? Number(intervals[id]) : undefined;
      next[id] = {
        ...(decision === 'SUBSTITUTE' ? { title: strategies[id] ?? '' } : {}),
        ...(weekday == null || Number.isNaN(weekday) ? {} : { weekday }),
        ...(intervalDays == null || Number.isNaN(intervalDays) ? {} : { intervalDays }),
      };
    }
    return next;
  }

  function planOutcomes() {
    const next: Record<string, string> = {};
    for (const [id, value] of Object.entries(outcomes)) {
      if (value.trim()) next[id] = value.trim();
    }
    return next;
  }

  const guidance = reviewGuidance({
    done: doneCount,
    applicable: liveActions.length,
    result,
    alignmentLow: false,
    bodyCareLow,
    directionChanged,
  });

  async function showEffect() {
    const token = getAccessToken();
    if (!token || !viewedWeek) return;
    setError('');
    try {
      const row = await previewWeek(token, viewedWeek, note, decisions, reviewBody(), planOutcomes());
      setPreview([...row.effects.map((effect) => effect.summary), ...(row.plans ?? []).map((plan) => plan.summary)]);
    } catch (err) {
      setPreview([]);
      setError(err instanceof Error ? err.message : 'No se pudo ver el efecto.');
    }
  }

  async function close() {
    const token = getAccessToken();
    if (!token || !viewedWeek || saving || preview.length === 0) return;
    setError('');
    setSaving(true);
    try {
      await closeWeek(token, viewedWeek, note, decisions, reviewBody(), planOutcomes());
      setPreview([]);
      setClosedOk(true);
      onClosed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cerrar la semana.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="Revisión del plan">
      <header className={styles.head}>
        <h2 className={styles.planTitle}>{plans.map((p) => p.title).join(', ')}</h2>
      </header>
      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Qué conviene hacer</h3>
        {plans.map((plan) => (
          <TextAreaField
            key={plan.id}
            label="Resultado observable a partir de ahora"
            aria-label={`Resultado futuro de ${plan.title}`}
            value={outcomes[plan.id] ?? ''}
            rows={2}
            disabled={weekClosed}
            onChange={(event) => { setPreview([]); setOutcomes({ ...outcomes, [plan.id]: event.target.value }); }}
          />
        ))}
        {[...liveActions, ...pausedActions].map((action) => (
          <div key={action.id} className={styles.fields}>
            <SelectField
              label={action.title}
              aria-label={`Decisión para ${action.title}`}
              value={decisions[action.id] ?? 'KEEP'}
              disabled={weekClosed}
              onChange={(event) => {
                setPreview([]);
                setDecisions({ ...decisions, [action.id]: event.target.value as 'KEEP' | 'REDUCE' | 'SUBSTITUTE' | 'PAUSE' | 'RESUME' | 'CLOSE' });
              }}
            >
              <option value="KEEP">{action.pausedAt ? 'Seguir en pausa' : 'Mantener'}</option>
              <option value="REDUCE">Reducir frecuencia o día</option>
              <option value="SUBSTITUTE">Sustituir</option>
              <option value="PAUSE">Pausar</option>
              {action.pausedAt ? <option value="RESUME">Reanudar</option> : null}
              <option value="CLOSE">Cerrar</option>
            </SelectField>
            {decisions[action.id] === 'REDUCE' ? (
              <>
                <SelectField
                  label={`Frecuencia futura de ${action.title}`}
                  hideLabel
                  value={intervals[action.id] ?? ''}
                  onChange={(event) => { setPreview([]); setIntervals({ ...intervals, [action.id]: event.target.value }); }}
                >
                  <option value="">Misma frecuencia</option>
                  <option value="14">Cada 14 días</option>
                  <option value="21">Cada 21 días</option>
                </SelectField>
                <SelectField
                  label={`Día futuro de ${action.title}`}
                  hideLabel
                  value={weekdays[action.id] ?? ''}
                  onChange={(event) => { setPreview([]); setWeekdays({ ...weekdays, [action.id]: event.target.value }); }}
                >
                  <option value="">Mismo día</option>
                  {WEEKDAYS.map((label, index) => <option key={label} value={String(index)}>{label}</option>)}
                </SelectField>
              </>
            ) : null}
            {decisions[action.id] === 'SUBSTITUTE' ? (
              <TextField
                label={`Estrategia nueva de ${action.title}`}
                hideLabel
                value={strategies[action.id] ?? ''}
                placeholder="Estrategia nueva"
                onChange={(event) => { setPreview([]); setStrategies({ ...strategies, [action.id]: event.target.value }); }}
              />
            ) : null}
          </div>
        ))}
        <SelectField
          label="Qué pasó con el resultado"
          value={result}
          disabled={weekClosed}
          onChange={(event) => setResult(event.target.value as 'MOVED' | 'STUCK' | 'UNKNOWN')}
        >
          <option value="UNKNOWN">No lo sé</option>
          <option value="MOVED">Se movió</option>
          <option value="STUCK">Se estancó</option>
        </SelectField>
        <CheckboxField label="El cuidado del cuerpo no alcanzó" checked={bodyCareLow} disabled={weekClosed} onCheckedChange={setBodyCareLow} />
        <CheckboxField label="Cambió la dirección o se cayó una hipótesis" checked={directionChanged} disabled={weekClosed} onCheckedChange={setDirectionChanged} />
        {guidance ? (
          <div>
            <p className={styles.prose}>{guidance.prompt}</p>
            <p className={styles.meta}>Puedes elegir: {guidance.options.join(', ')}.</p>
          </div>
        ) : null}
        <TextAreaField label="Nota" value={note} rows={3} onChange={(event) => setNote(event.target.value)} disabled={weekClosed} />
        {preview.length ? (
          <ul className={styles.applyList}>
            {preview.map((line) => <li key={line}>{line}</li>)}
          </ul>
        ) : null}
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        {closedOk || weekClosed ? (
          <>
            <p className={styles.prose} role="status">
              Semana cerrada. Los cambios se aplican desde la siguiente.
            </p>
            <ButtonLink className={styles.alignStart} href="/semana">
              Ir a la semana
            </ButtonLink>
          </>
        ) : (
          <div className={styles.actions}>
            <Button onClick={() => void showEffect()} disabled={saving}>
              Ver efecto
            </Button>
            <Button variant="primary" onClick={() => void close()} disabled={preview.length === 0} loading={saving} loadingLabel="Guardando">
              Aplicar
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
