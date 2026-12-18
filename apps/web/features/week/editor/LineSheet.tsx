'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TextField } from '@/components/ui/Field';
import { ClockField, DurationParts } from '@/components/time/ClockField';
import { COMMITMENT_COPY, TRACKING_COPY, TYPE_LABEL } from '@/lib/life/catalog';
import styles from '@/components/time/Fundacion.module.css';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type ActivityType } from '@/lib/life/model';
import { formatMinutes } from '@/lib/life/time';
import type { ScheduleDoc, ScheduleLine, TemplateActivity } from '@/lib/life/life-types';
import { lineHeadline, nextLineKey, spansNextDay } from '@/lib/life/present';

export type Draft = {
  title: string;
  commitment: string;
  tracking: string;
  incorporation: 'INCORPORATED' | 'ASPIRATIONAL';
  schedule: ScheduleDoc;
};

function derivedFormula(lines: ScheduleLine[]): string | null {
  if (lines.length === 1) {
    const line = lines[0];
    if (line.kind === 'COUNT') {
      return `${line.count} × ${formatMinutes(line.minutesEach)}`;
    }
    if (line.kind === 'DAY') {
      return `${line.days.length} ${line.days.length === 1 ? 'día' : 'días'} × ${formatMinutes(line.minutes)}`;
    }
    if (line.kind === 'UNQUANTIFIED') {
      return 'Sin duración fija';
    }
  }
  if (lines.every((l) => l.kind === 'UNQUANTIFIED')) return 'Sin duración fija';
  return null;
}

export function LineSheet({
  activity,
  busy,
  error,
  onClose,
  onSave,
  onArchive,
  onIncorporate,
  fromCalendar = false,
}: {
  activity: TemplateActivity | null;
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (draft: Draft) => void;
  onArchive: () => void;
  onIncorporate: () => void;
  fromCalendar?: boolean;
}) {
  const policy = activity?.policy ?? null;
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (!policy) {
      setDraft(null);
      return;
    }
    setDraft({
      title: policy.title,
      commitment: policy.commitment,
      tracking: policy.tracking,
      incorporation: policy.incorporation,
      schedule: structuredClone(policy.schedule),
    });
  }, [activity?.id, policy]);

  const weekly = draft ? draft.schedule.lines.reduce((sum, line) => sum + lineMinutes(line), 0) : 0;
  const isUnquantified = Boolean(draft && draft.schedule.lines.every((line) => line.kind === 'UNQUANTIFIED'));
  const formula = draft ? derivedFormula(draft.schedule.lines) : null;
  const commitment = COMMITMENT_COPY.find((item) => item.id === draft?.commitment);
  const tracking = TRACKING_COPY.find((item) => item.id === draft?.tracking);

  return (
    <BottomSheet
      open={activity !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={draft?.title.trim() || 'Actividad'}
      description={
        policy
          ? `${TYPE_LABEL[policy.typeKey as ActivityType] ?? policy.typeKey} en tu rutina habitual`
          : undefined
      }
      actions={
        draft ? (
          <div style={{ display: 'grid', gap: 10, width: '100%' }}>
            {draft.incorporation === 'INCORPORATED' ? (
              <div
                data-testid="linesheet-derived-total"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: '1px solid rgba(221, 184, 120, 0.28)',
                  background: 'rgba(221, 184, 120, 0.08)',
                }}
              >
                <div style={{ display: 'grid', gap: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>
                    Tiempo semanal derivado
                  </span>
                  {formula ? (
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#ddb878' }}>
                      {formula}
                    </span>
                  ) : null}
                </div>
                <strong
                  style={{
                    fontFamily: 'var(--font-display-metric, "Barlow Condensed", sans-serif)',
                    fontSize: 26,
                    lineHeight: 1,
                    color: '#ddb878',
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isUnquantified ? 'Sin indicar' : formatMinutes(weekly)}
                </strong>
              </div>
            ) : null}
            <Button
              variant="primary"
              size="lg"
              block
              className={styles.cta}
              loading={busy}
              onClick={() => onSave(draft)}
            >
              {draft.incorporation === 'INCORPORATED' ? 'Guardar horario habitual' : 'Guardar deseo'}
            </Button>
          </div>
        ) : null
      }
    >
      {draft && policy ? (
        <div className={styles.sheetGrid}>
          {fromCalendar ? (
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
              Los cambios se aplicarán a tu rutina habitual.
            </p>
          ) : null}
          {error ? (
            <p
              role="alert"
              style={{
                margin: 0,
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid rgba(232, 121, 121, 0.35)',
                background: 'rgba(232, 121, 121, 0.12)',
                color: '#f3f1ed',
                fontSize: 13,
              }}
            >
              {error}
            </p>
          ) : null}

          <TextField
            label="Nombre"
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />

          <div style={{ display: 'grid', gap: 6 }}>
            <span className={styles.fieldLabel}>Compromiso</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }} role="radiogroup" aria-label="Compromiso">
              {COMMITMENT_COPY.map((item) => {
                const active = draft.commitment === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDraft({ ...draft, commitment: item.id })}
                    style={{
                      minHeight: 44,
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(221,184,120,0.15)' : '#101216',
                      color: active ? '#f8e5bf' : '#f3f1ed',
                      fontSize: 13.5,
                      fontWeight: 600,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
            {commitment ? <p className={styles.hint}>{commitment.text}</p> : null}
          </div>

          <div style={{ display: 'grid', gap: 6 }}>
            <span className={styles.fieldLabel}>Seguimiento</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }} role="radiogroup" aria-label="Seguimiento">
              {TRACKING_COPY.map((item) => {
                const active = draft.tracking === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDraft({ ...draft, tracking: item.id })}
                    style={{
                      minHeight: 44,
                      padding: '8px 6px',
                      borderRadius: 10,
                      border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(221,184,120,0.15)' : '#101216',
                      color: active ? '#f8e5bf' : '#f3f1ed',
                      fontSize: 12.5,
                      fontWeight: 600,
                      textAlign: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
            {tracking ? <p className={styles.hint}>{tracking.text}</p> : null}
          </div>

          {draft.incorporation === 'INCORPORATED' ? (
            <LinesEditor
              schedule={draft.schedule}
              onChange={(schedule) => setDraft({ ...draft, schedule })}
            />
          ) : (
            <p className={styles.muted}>Un deseo no genera expectativas ni cambia las cifras de la plantilla habitual.</p>
          )}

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
            Se modifica la organización habitual en adelante. Los días anteriores quedan intactos.
          </div>

          {draft.incorporation === 'ASPIRATIONAL' ? (
            <Button variant="secondary" block loading={busy} onClick={onIncorporate}>
              Incorporar a mi semana
            </Button>
          ) : null}

          <Button variant="ghost" block loading={busy} onClick={onArchive}>
            Archivar actividad
          </Button>
        </div>
      ) : null}
    </BottomSheet>
  );
}

function lineMinutes(line: ScheduleLine): number {
  if (line.kind === 'CLOCK') {
    const start = line.start.split(':').map(Number);
    const end = line.end.split(':').map(Number);
    const startMin = start[0] * 60 + start[1];
    const endMin = end[0] * 60 + end[1];
    const once = line.spansNextDay ? 1440 - startMin + endMin : Math.max(0, endMin - startMin);
    return once * line.days.length;
  }
  if (line.kind === 'DAY') return line.minutes * line.days.length;
  if (line.kind === 'COUNT') return line.count * line.minutesEach;
  if (line.kind === 'WEEKLY_HOURS') return line.minutes;
  if (line.kind === 'UNQUANTIFIED') return 0;
  return line.minutes * line.days.length;
}

function LinesEditor({ schedule, onChange }: { schedule: ScheduleDoc; onChange: (schedule: ScheduleDoc) => void }) {
  function patch(key: string, next: ScheduleLine) {
    onChange({ ...schedule, lines: schedule.lines.map((line) => (line.key === key ? next : line)) });
  }
  function remove(key: string) {
    if (schedule.lines.length === 1) return;
    onChange({ ...schedule, lines: schedule.lines.filter((line) => line.key !== key) });
  }
  function add(kind: ScheduleLine['kind']) {
    const key = nextLineKey(schedule.lines);
    onChange({ ...schedule, lines: [...schedule.lines, defaultLine(kind, key)] });
  }

  const multiple = schedule.lines.length > 1;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p className={styles.fieldLabel}>Programación actual</p>
      {schedule.lines.map((line) => (
        <div
          key={line.key}
          className={styles.flexCard}
          data-line-key={line.key}
          style={{ display: 'grid', gap: 12 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <p className={styles.activityMeta} style={{ color: '#f3f1ed', fontWeight: 600 }}>
              {lineHeadline(line)}
            </p>
            {multiple ? (
              <button type="button" className={styles.rename} style={{ minHeight: 36, color: '#ddb878' }} onClick={() => remove(line.key)}>
                Quitar línea
              </button>
            ) : null}
          </div>
          <LineFields line={line} showInlineFormula={multiple} onChange={(next) => patch(line.key, next)} />
        </div>
      ))}

      <div style={{ display: 'grid', gap: 8, paddingTop: 4, borderTop: '1px solid rgba(244, 240, 232, 0.08)' }}>
        <p className={styles.fieldLabel}>+ Añadir otra línea a esta actividad</p>
        <div className={styles.modes} role="group" aria-label="Añadir otra línea">
          <button type="button" className={styles.mode} onClick={() => add('CLOCK')}>
            + Horario
          </button>
          <button type="button" className={styles.mode} onClick={() => add('DAY')}>
            + Día
          </button>
          <button type="button" className={styles.mode} onClick={() => add('COUNT')}>
            + Sesiones
          </button>
          <button type="button" className={styles.mode} onClick={() => add('WEEKLY_HOURS')}>
            + Horas
          </button>
          <button type="button" className={styles.mode} onClick={() => add('WINDOW')}>
            + Ventana
          </button>
        </div>
      </div>
    </div>
  );
}

function defaultLine(kind: ScheduleLine['kind'], key: string): ScheduleLine {
  if (kind === 'CLOCK') return { key, kind: 'CLOCK', days: [1], start: '19:00', end: '20:00', spansNextDay: false };
  if (kind === 'DAY') return { key, kind: 'DAY', days: [3], minutes: 60 };
  if (kind === 'COUNT') {
    return { key, kind: 'COUNT', count: 1, minutesEach: 60, dayConstraint: 'ONLY', days: [4, 5, 6], moment: null };
  }
  if (kind === 'WEEKLY_HOURS') return { key, kind: 'WEEKLY_HOURS', minutes: 120 };
  return { key, kind: 'WINDOW', days: [1, 2, 3, 4, 5], windowStart: '08:00', windowEnd: '12:00', minutes: 60 };
}

function LineFields({
  line,
  showInlineFormula,
  onChange,
}: {
  line: ScheduleLine;
  showInlineFormula: boolean;
  onChange: (line: ScheduleLine) => void;
}) {
  if (line.kind === 'CLOCK') {
    return (
      <>
        <div className={styles.clockRow}>
          <ClockField
            label="Desde"
            value={line.start}
            onChange={(start) => onChange({ ...line, start, spansNextDay: spansNextDay(start, line.end) })}
          />
          <ClockField
            label="Hasta"
            value={line.end}
            onChange={(end) => onChange({ ...line, end, spansNextDay: spansNextDay(line.start, end) })}
          />
        </div>
        <p className={styles.fieldLabel}>Días</p>
        <DayPicker days={line.days} onChange={(days) => onChange({ ...line, days: days.length ? days : [1] })} />
        <div className={styles.modes} role="group" aria-label="Día en que termina">
          <button type="button" className={line.spansNextDay ? styles.mode : styles.modeOn} aria-pressed={!line.spansNextDay} onClick={() => onChange({ ...line, spansNextDay: false })}>
            Termina el mismo día
          </button>
          <button type="button" className={line.spansNextDay ? styles.modeOn : styles.mode} aria-pressed={line.spansNextDay} onClick={() => onChange({ ...line, spansNextDay: true })}>
            Termina al día siguiente
          </button>
        </div>
        {line.spansNextDay ? (
          <p className={styles.hint}>Termina mañana · {formatMinutes(lineMinutes(line) / Math.max(1, line.days.length))}</p>
        ) : null}
      </>
    );
  }
  if (line.kind === 'DAY') {
    return (
      <>
        <DurationParts label="Duración" minutes={line.minutes} onChange={(minutes) => onChange({ ...line, minutes })} />
        <p className={styles.fieldLabel}>Días</p>
        <DayPicker days={line.days} onChange={(days) => onChange({ ...line, days: days.length ? days : [1] })} />
      </>
    );
  }
  if (line.kind === 'COUNT') {
    const derivedTotal = line.count * line.minutesEach;
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span className={styles.fieldLabel}>Sesiones por semana</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              aria-label="Restar una sesión"
              disabled={line.count <= 1}
              onClick={() => onChange({ ...line, count: Math.max(1, line.count - 1) })}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: '#101216',
                color: '#f3f1ed',
                display: 'grid',
                placeItems: 'center',
                cursor: line.count <= 1 ? 'not-allowed' : 'pointer',
                opacity: line.count <= 1 ? 0.45 : 1,
              }}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={21}
              aria-label="Sesiones por semana"
              value={line.count}
              onChange={(event) => onChange({ ...line, count: Math.min(21, Math.max(1, Number(event.target.value) || 1)) })}
              style={{
                width: 58,
                minHeight: 44,
                textAlign: 'center',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: '#101216',
                color: '#f3f1ed',
                fontSize: 16,
                fontWeight: 700,
              }}
            />
            <button
              type="button"
              aria-label="Sumar una sesión"
              disabled={line.count >= 21}
              onClick={() => onChange({ ...line, count: Math.min(21, line.count + 1) })}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: '#101216',
                color: '#f3f1ed',
                display: 'grid',
                placeItems: 'center',
                cursor: line.count >= 21 ? 'not-allowed' : 'pointer',
                opacity: line.count >= 21 ? 0.45 : 1,
              }}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        {showInlineFormula ? (
          <p className={styles.hint} style={{ color: '#ddb878' }}>
            {`Esta línea: ${line.count} × ${formatMinutes(line.minutesEach)} = ${formatMinutes(derivedTotal)}`}
          </p>
        ) : null}
        <DurationParts
          label="Duración de cada sesión"
          minutes={line.minutesEach}
          onChange={(minutesEach) => onChange({ ...line, minutesEach })}
        />
        <div style={{ display: 'grid', gap: 6 }}>
          <span className={styles.fieldLabel}>Días posibles</span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }} role="radiogroup" aria-label="Días posibles">
            {(
              [
                ['ANY', 'Cualquier día'],
                ['ONLY', 'Solo algunos días'],
              ] as const
            ).map(([val, label]) => {
              const active = line.dayConstraint === val;
              return (
                <button
                  key={val}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    onChange({
                      ...line,
                      dayConstraint: val,
                      days: val === 'ANY' ? [] : line.days.length ? line.days : [1, 3, 5],
                    })
                  }
                  style={{
                    minHeight: 44,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                    background: active ? 'rgba(221,184,120,0.15)' : '#101216',
                    color: active ? '#f8e5bf' : '#f3f1ed',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        {line.dayConstraint === 'ONLY' ? (
          <DayPicker days={line.days} onChange={(days) => onChange({ ...line, days: days.length ? days : [1] })} />
        ) : null}
      </>
    );
  }
  if (line.kind === 'WEEKLY_HOURS') {
    return (
      <TextField
        label="Horas por semana"
        inputMode="decimal"
        value={String(line.minutes / 60)}
        onChange={(event) => onChange({ ...line, minutes: Math.max(60, Math.round(Number(event.target.value || 0) * 60)) })}
      />
    );
  }
  if (line.kind === 'UNQUANTIFIED') {
    return (
      <p className={styles.hint}>
        Sin horario ni duración indicada. Puedes elegir un horario cuando lo necesites.
      </p>
    );
  }
  return (
    <>
      <div className={styles.clockRow}>
        <ClockField label="Ventana desde" value={line.windowStart} onChange={(windowStart) => onChange({ ...line, windowStart })} />
        <ClockField label="Ventana hasta" value={line.windowEnd} onChange={(windowEnd) => onChange({ ...line, windowEnd })} />
      </div>
      <DurationParts label="Duración" minutes={line.minutes} onChange={(minutes) => onChange({ ...line, minutes })} />
      <p className={styles.fieldLabel}>Días</p>
      <DayPicker days={line.days} onChange={(days) => onChange({ ...line, days: days.length ? days : [1] })} />
    </>
  );
}

function DayPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  return (
    <div className={styles.weekdays} role="group" aria-label="Días">
      {WEEKDAYS.map((day) => {
        const on = days.includes(day);
        return (
          <button
            key={day}
            type="button"
            className={on ? styles.dayOn : styles.day}
            aria-pressed={on}
            aria-label={DAY_LABEL[day]}
            onClick={() => onChange(on ? days.filter((item) => item !== day) : [...days, day].sort())}
          >
            {DAY_SHORT[day]}
          </button>
        );
      })}
    </div>
  );
}
