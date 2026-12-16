'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TextField } from '@/components/ui/Field';
import { ClockField, DurationParts } from './v4/ClockField';
import { COMMITMENT_COPY, TRACKING_COPY, TYPE_LABEL } from './v4/catalog';
import styles from './v4/Fundacion.module.css';
import { DAY_SHORT, WEEKDAYS, type ActivityType } from './v4/model';
import { formatMinutes } from './v4/time';
import type { ScheduleDoc, ScheduleLine, TemplateActivity } from './life-types';
import { lineHeadline, nextLineKey, spansNextDay } from './present';

export type Draft = {
  title: string;
  commitment: string;
  tracking: string;
  incorporation: 'INCORPORATED' | 'ASPIRATIONAL';
  schedule: ScheduleDoc;
};

export function LineSheet({
  activity,
  busy,
  onClose,
  onSave,
  onArchive,
  onIncorporate,
}: {
  activity: TemplateActivity | null;
  busy: boolean;
  onClose: () => void;
  onSave: (draft: Draft) => void;
  onArchive: () => void;
  onIncorporate: () => void;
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
  const commitment = COMMITMENT_COPY.find((item) => item.id === draft?.commitment);
  const tracking = TRACKING_COPY.find((item) => item.id === draft?.tracking);

  return (
    <BottomSheet
      open={activity !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={draft?.title ?? 'Actividad'}
      description={
        policy
          ? `${TYPE_LABEL[policy.typeKey as ActivityType] ?? policy.typeKey} · Rutina habitual (no modifica días pasados)`
          : undefined
      }
      actions={
        draft && draft.incorporation === 'INCORPORATED' ? (
          <Button variant="primary" className={styles.cta} loading={busy} onClick={() => onSave(draft)}>
            Guardar horario habitual
          </Button>
        ) : draft ? (
          <Button variant="primary" className={styles.cta} loading={busy} onClick={() => onSave(draft)}>
            Guardar deseo
          </Button>
        ) : null
      }
    >
      {draft && policy ? (
        <div className={styles.sheetGrid}>
          <TextField label="Nombre" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />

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
                      padding: '8px 8px',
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
          {weekly > 0 && draft.incorporation === 'INCORPORATED' ? (
            <div className={styles.sheetTotal}>
              <span>Tiempo semanal derivado</span>
              <strong>{formatMinutes(weekly)}</strong>
            </div>
          ) : null}
          {draft.incorporation === 'ASPIRATIONAL' ? (
            <Button variant="secondary" loading={busy} onClick={onIncorporate}>
              Incorporar a mi semana
            </Button>
          ) : null}
          <Button variant="ghost" loading={busy} onClick={onArchive}>
            Archivar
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

  return (
    <div className={styles.sheetGrid}>
      <p className={styles.fieldLabel}>Líneas de programación</p>
      {schedule.lines.map((line) => (
        <div key={line.key} className={styles.flexCard} data-line-key={line.key}>
          <p className={styles.activityMeta}>{lineHeadline(line)}</p>
          <LineFields line={line} onChange={(next) => patch(line.key, next)} />
          {schedule.lines.length > 1 ? (
            <button type="button" className={styles.rename} onClick={() => remove(line.key)}>
              Quitar esta línea
            </button>
          ) : null}
        </div>
      ))}
      <div className={styles.modes} role="group" aria-label="Añadir una línea">
        <button type="button" className={styles.mode} onClick={() => add('CLOCK')}>
          Horario
        </button>
        <button type="button" className={styles.mode} onClick={() => add('DAY')}>
          Día
        </button>
        <button type="button" className={styles.mode} onClick={() => add('COUNT')}>
          Sesiones
        </button>
        <button type="button" className={styles.mode} onClick={() => add('WEEKLY_HOURS')}>
          Horas
        </button>
        <button type="button" className={styles.mode} onClick={() => add('WINDOW')}>
          Ventana
        </button>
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

function LineFields({ line, onChange }: { line: ScheduleLine; onChange: (line: ScheduleLine) => void }) {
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
          <button type="button" aria-pressed={!line.spansNextDay} onClick={() => onChange({ ...line, spansNextDay: false })}>
            Termina el mismo día
          </button>
          <button type="button" aria-pressed={line.spansNextDay} onClick={() => onChange({ ...line, spansNextDay: true })}>
            Termina al día siguiente
          </button>
        </div>
        {line.spansNextDay ? (
          <p className={styles.muted}>Termina mañana · {formatMinutes(lineMinutes(line) / Math.max(1, line.days.length))}</p>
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
        <div style={{ display: 'grid', gap: 6 }}>
          <span className={styles.fieldLabel}>Sesiones por semana</span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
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
                  width: 64,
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
            <span style={{ fontSize: 12.5, color: '#ddb878', fontWeight: 600 }}>
              {`${line.count} × ${formatMinutes(line.minutesEach)} = ${formatMinutes(derivedTotal)}`}
            </span>
          </div>
        </div>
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
      <p className={styles.fieldLabel}>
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
            onClick={() => onChange(on ? days.filter((item) => item !== day) : [...days, day].sort())}
          >
            {DAY_SHORT[day]}
          </button>
        );
      })}
    </div>
  );
}
