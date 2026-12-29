'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/Field';
import { ClockTimeField } from '@/components/time/ClockTimeField';
import { CompactDuration } from '@/components/time/CompactDuration';
import { CompactSheetMenu } from '@/features/week/editor/CompactSheetMenu';
import {
  RULE_KINDS,
  applyClockTimes,
  nextRuleKey,
  ruleContribution,
  ruleKindLabel,
  ruleSummary,
  rulesDuplicate,
  suggestedRule,
  validateRule,
  validateSchedule,
} from '@/features/week/editor/schedule-rules';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from '@/lib/life/model';
import type { ScheduleDoc, ScheduleLine } from '@/lib/life/life-types';
import styles from './ScheduleRulesEditor.module.css';

type EditorState =
  | { mode: 'edit'; key: string; draft: ScheduleLine }
  | { mode: 'create'; draft: ScheduleLine }
  | null;

export function ScheduleRulesEditor({
  schedule,
  onChange,
  onEditingChange,
}: {
  schedule: ScheduleDoc;
  onChange: (schedule: ScheduleDoc) => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [editor, setEditor] = useState<EditorState>(null);
  const [confirmUnplan, setConfirmUnplan] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onEditingChange?.(editor !== null);
  }, [editor, onEditingChange]);

  useEffect(() => {
    if (!editor) return;
    const node = editorRef.current;
    node?.scrollIntoView({ block: 'nearest' });
    const focusable = node?.querySelector<HTMLElement>('input, button, select');
    focusable?.focus({ preventScroll: true });
  }, [editor?.mode, editor && ('key' in editor ? editor.key : editor.draft.key)]);

  const lines = schedule.lines;
  const unplanned = lines.length === 1 && lines[0]?.kind === 'UNQUANTIFIED';

  function startCreate(kind: ScheduleLine['kind']) {
    setIssue(null);
    if (kind === 'UNQUANTIFIED') {
      if (lines.some((line) => line.kind !== 'UNQUANTIFIED')) {
        setConfirmUnplan(true);
        return;
      }
      onChange({ ...schedule, lines: [suggestedRule('UNQUANTIFIED', lines[0]?.key ?? 'l1')] });
      setEditor(null);
      return;
    }
    setEditor({ mode: 'create', draft: suggestedRule(kind, nextRuleKey(lines)) });
  }

  function startEdit(line: ScheduleLine) {
    setIssue(null);
    setEditor({ mode: 'edit', key: line.key, draft: structuredClone(line) });
  }

  function cancelEdit() {
    setEditor(null);
    setIssue(null);
  }

  function confirmEdit() {
    if (!editor) return;
    const draft = editor.draft;
    const problem = validateRule(draft);
    if (problem) {
      setIssue(problem);
      return;
    }
    const others = lines.filter((line) => line.key !== draft.key && !(editor.mode === 'create' && line.kind === 'UNQUANTIFIED'));
    if (others.some((line) => rulesDuplicate(line, draft))) {
      setIssue('Ese horario ya está en la lista.');
      return;
    }
    const nextLines =
      editor.mode === 'create'
        ? [...others.filter((line) => line.kind !== 'UNQUANTIFIED'), draft]
        : lines.map((line) => (line.key === draft.key ? draft : line));
    const next = { ...schedule, lines: nextLines };
    const scheduleIssue = validateSchedule(next);
    if (scheduleIssue) {
      setIssue(scheduleIssue);
      return;
    }
    onChange(next);
    setEditor(null);
    setIssue(null);
  }

  function removeLine(key: string) {
    if (editor && ((editor.mode === 'edit' && editor.key === key) || (editor.mode === 'create' && editor.draft.key === key))) {
      setEditor(null);
    }
    onChange({ ...schedule, lines: lines.filter((line) => line.key !== key) });
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <p className={styles.label}>Horarios</p>
        {!editor ? (
          <CompactSheetMenu
            label="Añadir horario"
            value=""
            placeholder="Añadir horario"
            options={RULE_KINDS.map((item) => ({ id: item.kind, label: item.label }))}
            onChange={(kind) => startCreate(kind as ScheduleLine['kind'])}
          />
        ) : null}
      </div>

      {confirmUnplan ? (
        <div className={styles.confirm}>
          <p className={styles.note}>Esto quita los horarios actuales.</p>
          <div className={styles.editorActions}>
            <Button variant="ghost" onClick={() => setConfirmUnplan(false)}>
              Cancelar
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                onChange({ ...schedule, lines: [suggestedRule('UNQUANTIFIED', lines[0]?.key ?? 'l1')] });
                setConfirmUnplan(false);
                setEditor(null);
              }}
            >
              Dejar sin planificación
            </Button>
          </div>
        </div>
      ) : null}

      {unplanned && !editor ? (
        <p className={styles.empty}>Sin planificación.</p>
      ) : lines.length === 0 && !editor ? (
        <p className={styles.empty}>No hay horarios.</p>
      ) : (
        <ul className={styles.list}>
          {lines
            .filter((line) => line.kind !== 'UNQUANTIFIED')
            .map((line) => {
              const editing = editor?.mode === 'edit' && editor.key === line.key;
              return (
                <li key={line.key} className={styles.row} data-line-key={line.key}>
                  {editing && editor ? (
                    <RuleEditor
                      draft={editor.draft}
                      issue={issue}
                      editorRef={editorRef}
                      onChange={(draft) => setEditor({ ...editor, draft })}
                      onCancel={cancelEdit}
                      onConfirm={confirmEdit}
                    />
                  ) : (
                    <div className={styles.summary}>
                      <div className={styles.copy}>
                        <p className={styles.kind}>{ruleKindLabel(line.kind)}</p>
                        <p className={styles.detail}>{ruleSummary(line)}</p>
                      </div>
                      <span className={styles.amount}>{ruleContribution(line)}</span>
                      <Button variant="icon" aria-label={`Editar ${ruleKindLabel(line.kind)}`} onClick={() => startEdit(line)}>
                        <Pencil size={16} aria-hidden="true" />
                      </Button>
                      <Button variant="icon" aria-label="Quitar horario" onClick={() => removeLine(line.key)}>
                        <Trash2 size={16} aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
        </ul>
      )}

      {editor?.mode === 'create' ? (
        <div className={styles.row}>
          <RuleEditor
            draft={editor.draft}
            issue={issue}
            editorRef={editorRef}
            onChange={(draft) => setEditor({ ...editor, draft })}
            onCancel={cancelEdit}
            onConfirm={confirmEdit}
          />
        </div>
      ) : null}
    </div>
  );
}

function RuleEditor({
  draft,
  issue,
  editorRef,
  onChange,
  onCancel,
  onConfirm,
}: {
  draft: ScheduleLine;
  issue: string | null;
  editorRef: RefObject<HTMLDivElement | null>;
  onChange: (line: ScheduleLine) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className={styles.editor} ref={editorRef} data-rule-editor="">
      <CompactSheetMenu
        label="Tipo de horario"
        value={draft.kind}
        options={RULE_KINDS.filter((item) => item.kind !== 'UNQUANTIFIED').map((item) => ({ id: item.kind, label: item.label }))}
        onChange={(kind) => {
          if (kind === draft.kind) return;
          onChange(suggestedRule(kind as ScheduleLine['kind'], draft.key));
        }}
      />
      <RuleFields line={draft} onChange={onChange} />
      {issue ? (
        <p className={styles.issue} role="alert">
          {issue}
        </p>
      ) : null}
      <div className={styles.editorActions}>
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button variant="primary" onClick={onConfirm}>
          Listo
        </Button>
      </div>
    </div>
  );
}

function RuleFields({ line, onChange }: { line: ScheduleLine; onChange: (line: ScheduleLine) => void }) {
  if (line.kind === 'CLOCK') {
    return (
      <>
        <div className={styles.pair}>
          <ClockTimeField label="Empieza" value={line.start} onChange={(start) => onChange(applyClockTimes(line, start, line.end))} />
          <ClockTimeField label="Termina" value={line.end} onChange={(end) => onChange(applyClockTimes(line, line.start, end))} />
        </div>
        {line.spansNextDay ? <p className={styles.note}>Termina al día siguiente.</p> : null}
        <DayRow days={line.days} onChange={(days) => onChange({ ...line, days })} />
      </>
    );
  }
  if (line.kind === 'DAY') {
    return (
      <>
        <CompactDuration label="Duración" minutes={line.minutes} onChange={(minutes) => onChange({ ...line, minutes })} />
        <DayRow days={line.days} onChange={(days) => onChange({ ...line, days })} />
      </>
    );
  }
  if (line.kind === 'COUNT') {
    return (
      <>
        <NumberField
          label="Veces por semana"
          value={line.count}
          min={1}
          max={21}
          onCommit={(count) => onChange({ ...line, count: count ?? line.count })}
        />
        <CompactDuration label="Duración de cada vez" minutes={line.minutesEach} onChange={(minutesEach) => onChange({ ...line, minutesEach })} />
        <div className={styles.pair}>
          <button
            type="button"
            className={line.dayConstraint === 'ANY' ? styles.choiceOn : styles.choice}
            aria-pressed={line.dayConstraint === 'ANY'}
            onClick={() => onChange({ ...line, dayConstraint: 'ANY', days: [] })}
          >
            Cualquier día
          </button>
          <button
            type="button"
            className={line.dayConstraint === 'ONLY' ? styles.choiceOn : styles.choice}
            aria-pressed={line.dayConstraint === 'ONLY'}
            onClick={() => onChange({ ...line, dayConstraint: 'ONLY', days: line.days.length ? line.days : [1, 3, 5] })}
          >
            Solo algunos días
          </button>
        </div>
        {line.dayConstraint === 'ONLY' ? <DayRow days={line.days} onChange={(days) => onChange({ ...line, days })} /> : null}
      </>
    );
  }
  if (line.kind === 'WEEKLY_HOURS') {
    return <WeeklyHoursField minutes={line.minutes} onChange={(minutes) => onChange({ ...line, minutes })} />;
  }
  if (line.kind === 'WINDOW') {
    const from = line.windowStart;
    const to = line.windowEnd;
    return (
      <>
        <div className={styles.pair}>
          <ClockTimeField label="Disponible desde" value={from} onChange={(windowStart) => onChange({ ...line, windowStart })} />
          <ClockTimeField label="Disponible hasta" value={to} onChange={(windowEnd) => onChange({ ...line, windowEnd })} />
        </div>
        <CompactDuration
          label="Duración"
          minutes={line.minutes}
          maxMinutes={Math.max(1, (parseWindow(to) ?? 0) - (parseWindow(from) ?? 0))}
          onChange={(minutes) => onChange({ ...line, minutes })}
        />
        <DayRow days={line.days} onChange={(days) => onChange({ ...line, days })} />
      </>
    );
  }
  return null;
}

function WeeklyHoursField({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  const [text, setText] = useState(String(minutes / 60));
  useEffect(() => {
    setText(String(minutes / 60));
  }, [minutes]);

  function commit() {
    const parsed = Number(text.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setText(String(minutes / 60));
      return;
    }
    onChange(Math.round(parsed * 60));
  }

  return (
    <label className={styles.hoursField}>
      <span>Horas a la semana</span>
      <input
        value={text}
        inputMode="decimal"
        aria-label="Horas a la semana"
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
      />
    </label>
  );
}

function parseWindow(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function DayRow({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  return (
    <div className={styles.days} role="group" aria-label="Días">
      {WEEKDAYS.map((day) => {
        const on = days.includes(day);
        return (
          <button
            key={day}
            type="button"
            className={on ? styles.dayOn : styles.day}
            aria-pressed={on}
            aria-label={DAY_LABEL[day]}
            onClick={() => onChange(on ? days.filter((item) => item !== day) : [...days, day].sort((a, b) => a - b))}
          >
            {DAY_SHORT[day]}
          </button>
        );
      })}
    </div>
  );
}
