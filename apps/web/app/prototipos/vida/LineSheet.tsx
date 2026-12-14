'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { SelectField, TextField } from '@/components/ui/Field';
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
      description={policy ? TYPE_LABEL[policy.typeKey as ActivityType] ?? policy.typeKey : undefined}
      actions={
        draft && draft.incorporation === 'INCORPORATED' ? (
          <Button variant="secondary" className={styles.cta} loading={busy} onClick={() => onSave(draft)}>
            Guardar horario habitual
          </Button>
        ) : draft ? (
          <Button variant="secondary" className={styles.cta} loading={busy} onClick={() => onSave(draft)}>
            Guardar deseo
          </Button>
        ) : null
      }
    >
      {draft && policy ? (
        <div className={styles.sheetGrid}>
          <TextField label="Nombre" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          <SelectField
            label="Compromiso"
            value={draft.commitment}
            onChange={(event) => setDraft({ ...draft, commitment: event.target.value })}
          >
            {COMMITMENT_COPY.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </SelectField>
          {commitment ? <p className={styles.hint}>{commitment.text}</p> : null}
          <SelectField
            label="Seguimiento"
            value={draft.tracking}
            onChange={(event) => setDraft({ ...draft, tracking: event.target.value })}
          >
            {TRACKING_COPY.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </SelectField>
          {tracking ? <p className={styles.hint}>{tracking.text}</p> : null}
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
    return (
      <>
        <TextField
          label="Sesiones por semana"
          inputMode="numeric"
          value={String(line.count)}
          onChange={(event) => onChange({ ...line, count: Math.max(1, Number(event.target.value) || 1) })}
        />
        <DurationParts
          label="Duración de cada sesión"
          minutes={line.minutesEach}
          onChange={(minutesEach) => onChange({ ...line, minutesEach })}
        />
        <SelectField
          label="Días posibles"
          value={line.dayConstraint}
          onChange={(event) => {
            const dayConstraint = event.target.value === 'ONLY' ? 'ONLY' : 'ANY';
            onChange({
              ...line,
              dayConstraint,
              days: dayConstraint === 'ANY' ? [] : line.days.length ? line.days : [4, 5, 6],
            });
          }}
        >
          <option value="ANY">Cualquier día</option>
          <option value="ONLY">Solo algunos días</option>
        </SelectField>
        {line.dayConstraint === 'ONLY' ? (
          <DayPicker days={line.days} onChange={(days) => onChange({ ...line, days: days.length ? days : [4] })} />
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
