'use client';

import {
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  Heart,
  House,
  Moon,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { GROUPS, INDICATORS, QUICK_PICKS, SUGGESTIONS, TYPE_LABEL } from './catalog';
import { ClockField, DayPicker, DayPresets, DurationParts } from './ClockField';
import {
  activityLineSummary,
  chipStateLabel,
  inventoryProgressCopy,
  looksLikeRestName,
  restDurationLabel,
} from './copy';
import styles from './Fundacion.module.css';
import type { Activity, ActivityType, ClockRange, Schedule } from './model';
import { inspectSchedule } from './schedule-contract';
import { spansNextDay } from './schedule-edit';
import { formatMinutes } from './time';
import { TypeMark } from './TypeMark';

type Mode = Activity['incorporation'];
type ChipState = 'off' | 'habitual' | 'wish';

const GROUP_ICON = {
  'Cuerpo y salud': Heart,
  'Trabajo y dinero': Briefcase,
  'Desarrollo personal': BookOpen,
  Relaciones: Users,
  'Vida cotidiana': House,
} as const;

const GROUP_TYPE: Record<string, ActivityType> = {
  'Cuerpo y salud': 'sport',
  'Trabajo y dinero': 'work',
  'Desarrollo personal': 'learning',
  Relaciones: 'social',
  'Vida cotidiana': 'home',
};

export function InventoryScreen({
  activities,
  onIntent,
  onCustom,
  onEdit,
  onRemove,
  onSleepMode,
  onSleepSchedule,
  showIndicators = true,
}: {
  activities: Activity[];
  onIntent: (key: string, incorporation: Mode) => void;
  onCustom: (name: string, activityType: ActivityType, incorporation?: Mode) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  onSleepMode?: (mode: 'clock' | 'duration') => void;
  onSleepSchedule?: (id: string, schedule: Schedule, configured: boolean) => void;
  showIndicators?: boolean;
}) {
  const [mode, setMode] = useState<Mode>('INCORPORATED');
  const [openGroup, setOpenGroup] = useState('');
  const [query, setQuery] = useState('');
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [pickedOpen, setPickedOpen] = useState(true);
  const [customType, setCustomType] = useState<ActivityType>('other');
  const selected = activities;
  const habitual = selected.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric');
  const wishes = selected.filter((activity) => activity.incorporation === 'ASPIRATIONAL');
  const metrics = selected.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric');
  const rest = habitual.find((activity) => activity.role === 'rest');
  const others = habitual.filter((activity) => activity.role !== 'rest');
  const needle = query.trim().toLowerCase();
  const pool = useMemo(() => (showIndicators ? [...SUGGESTIONS, ...INDICATORS] : SUGGESTIONS), [showIndicators]);
  const filtered = useMemo(() => {
    if (!needle) return SUGGESTIONS;
    return pool.filter((item) => item.name.toLowerCase().includes(needle));
  }, [needle, pool]);
  const exact = pool.some((item) => item.name.toLowerCase() === needle);
  const exactItem = pool.find((item) => item.name.toLowerCase() === needle);
  const exactTaken = exactItem ? activities.some((activity) => activity.catalogKey === exactItem.key) : false;
  const restNameHint = looksLikeRestName(query) && customType !== 'sleep';
  const matchingCustom = activities.filter(
    (activity) => activity.catalogKey === null && activity.name.trim().toLowerCase() === needle,
  );

  function createNamed() {
    const name = query.trim();
    if (!name) return;
    onCustom(name, customType, mode);
    setQuery('');
  }

  function toggleQuick(key: string) {
    const current = activities.find((activity) => activity.catalogKey === key);
    if (current?.configured) {
      onEdit(current.id);
      return;
    }
    onIntent(key, 'INCORPORATED');
  }

  return (
    <section>
      <h1 className={styles.titleCompact}>¿Qué haces en una semana normal?</h1>
      <p className={styles.leadTight}>Empieza por tu sueño y elige al menos dos actividades. Después podrás ajustar los horarios.</p>
      <p className={styles.progressNote} data-inventory-count="1">
        {inventoryProgressCopy(Boolean(rest), others.length)}
      </p>
      <SleepRow
        rest={rest}
        onSleepMode={onSleepMode ?? (() => undefined)}
        onSleepSchedule={onSleepSchedule ?? ((_id, _schedule, _configured) => undefined)}
        onEdit={onEdit}
      />
      <div className={styles.quickGrid} role="group" aria-label="Actividades frecuentes">
        {QUICK_PICKS.map((item) => {
          const current = activities.find((activity) => activity.catalogKey === item.key);
          const on = Boolean(current && current.incorporation === 'INCORPORATED');
          return (
            <button
              key={item.key}
              type="button"
              className={on ? styles.quickOn : styles.quickChip}
              aria-pressed={on}
              aria-label={`${item.label}, ${chipStateLabel(on ? 'habitual' : 'off')}`}
              onClick={() => toggleQuick(item.key)}
            >
              {on ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : null}
              {item.label}
            </button>
          );
        })}
      </div>
      {selected.length > 0 ? (
        <div className={styles.pickedBox}>
          <button
            type="button"
            className={styles.pickedFold}
            aria-expanded={pickedOpen}
            onClick={() => setPickedOpen((open) => !open)}
          >
            <span className={styles.pickedFoldText}>
              <strong>Tus actividades</strong>
              <span className={styles.pickedMeta}>
                {inventoryProgressCopy(Boolean(rest), others.length)}
                {wishes.length ? `, ${wishes.length === 1 ? '1 deseo' : `${wishes.length} deseos`}` : ''}
                {metrics.length ? `, ${metrics.length === 1 ? '1 indicador' : `${metrics.length} indicadores`}` : ''}
              </span>
            </span>
            <ChevronDown size={18} className={pickedOpen ? styles.chevOpen : styles.chev} />
          </button>
          {pickedOpen ? (
            <ul className={styles.pickedRows}>
              {selected.map((activity) => {
                const wish = activity.incorporation === 'ASPIRATIONAL';
                const metric = activity.role === 'metric';
                return (
                  <li key={activity.id} className={styles.pickedRow} data-state={wish ? 'wish' : 'habitual'}>
                    <button type="button" className={styles.pickedName} onClick={() => onEdit(activity.id)}>
                      <TypeMark type={activity.type} catalogKey={activity.catalogKey} size={16} />
                      {activity.name}
                    </button>
                    <span className={wish ? styles.tagWish : styles.tagHabitual}>
                      {wish ? 'Deseo' : metric ? 'Indicador' : activity.role === 'rest' ? 'Sueño' : 'Habitual'}
                    </span>
                    <button type="button" className={styles.iconBtn} aria-label={`Quitar ${activity.name}`} onClick={() => onRemove(activity.id)}>
                      <X size={16} strokeWidth={2} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
      <form
        className={styles.searchCreate}
        onSubmit={(event) => {
          event.preventDefault();
          createNamed();
        }}
      >
        <TextField
          label="Buscar o crear una actividad"
          hideLabel
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar o crear una actividad"
        />
        {needle && exact && !exactTaken ? (
          <p className={styles.searchHint}>Hay una sugerencia con ese nombre. Tócala para seleccionarla.</p>
        ) : null}
        {needle && matchingCustom.length > 0 ? (
          <p className={styles.searchHint}>
            Ya tienes {matchingCustom.map((row) => row.name).join(', ')}. Si continúas, se agregará otra actividad con el mismo nombre.
          </p>
        ) : null}
        {needle && (!exact || exactTaken) ? (
          <div className={styles.createRow}>
            <SelectField label="Tipo" hideLabel value={customType} onChange={(event) => setCustomType(event.target.value as ActivityType)}>
              {Object.entries(TYPE_LABEL).map(([type, label]) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </SelectField>
            <Button variant="secondary" type="submit">
              {exactTaken ? `Crear otra actividad: ${query.trim()}` : `Crear actividad nueva: ${query.trim()}`}
            </Button>
          </div>
        ) : null}
        {restNameHint ? (
          <p className={styles.searchHint}>
            Si este es tu descanso habitual, elige el tipo Descanso. El nombre por sí solo no cubre el requisito.
          </p>
        ) : null}
      </form>
      <button
        type="button"
        className={styles.catRow}
        aria-expanded={catalogOpen || Boolean(needle)}
        onClick={() => setCatalogOpen((open) => !open)}
      >
        <span className={styles.catName}>Todas las actividades</span>
        <ChevronDown size={18} className={catalogOpen || needle ? styles.chevOpen : styles.chev} />
      </button>
      {catalogOpen || needle ? (
        GROUPS.map((group) => {
          const catalog = (needle ? filtered : SUGGESTIONS).filter((item) => item.group === group && item.key !== 'sleep');
          const items = needle
            ? filtered.filter((item) => item.group === group && item.role !== 'metric' && item.key !== 'sleep')
            : catalog;
          if (items.length === 0) return null;
          const open = Boolean(needle) || openGroup === group || catalogOpen;
          const Icon = GROUP_ICON[group];
          return (
            <div key={group}>
              <button
                type="button"
                className={styles.catRow}
                aria-expanded={open}
                onClick={() => setOpenGroup(open && !needle ? '' : group)}
              >
                {Icon ? <Icon size={18} strokeWidth={1.75} aria-hidden="true" /> : null}
                <span className={styles.catName}>{group}</span>
                <ChevronDown size={18} className={open ? styles.chevOpen : styles.chev} />
              </button>
              {open ? (
                <div className={styles.chips}>
                  {items.map((item) => {
                    const current = activities.find((activity) => activity.catalogKey === item.key);
                    const state: ChipState = !current ? 'off' : current.incorporation === 'INCORPORATED' ? 'habitual' : 'wish';
                    return (
                      <button
                        key={item.key}
                        type="button"
                        data-state={state}
                        className={state === 'habitual' ? styles.chipOn : state === 'wish' ? styles.chipWish : styles.chip}
                        aria-pressed={state !== 'off'}
                        aria-label={`${item.name}, ${chipStateLabel(state)}`}
                        onClick={() => (current?.configured ? onEdit(current.id) : onIntent(item.key, mode))}
                      >
                        {state === 'habitual' ? <Check size={14} strokeWidth={2.4} /> : null}
                        {state === 'wish' ? <Sparkles size={14} strokeWidth={2.4} /> : null}
                        {state === 'off' ? <Plus size={14} strokeWidth={2.4} /> : null}
                        {item.name}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className={styles.chip}
                    onClick={() => {
                      setCustomType(GROUP_TYPE[group] ?? 'other');
                      setQuery(query || '');
                    }}
                  >
                    <Plus size={14} strokeWidth={2.4} />
                    Otra en esta categoría
                  </button>
                </div>
              ) : null}
            </div>
          );
        })
      ) : null}
      <button
        type="button"
        className={styles.catRow}
        aria-expanded={extrasOpen}
        onClick={() => setExtrasOpen((open) => !open)}
      >
        <span className={styles.catName}>Deseos e indicadores</span>
        <ChevronDown size={18} className={extrasOpen ? styles.chevOpen : styles.chev} />
      </button>
      {extrasOpen ? (
        <div className={styles.foldBlock}>
          <div className={`${styles.tabs} ${styles.modeQuiet}`} role="tablist" aria-label="Tipo de selección">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'INCORPORATED'}
              className={mode === 'INCORPORATED' ? styles.tabOn : styles.tab}
              onClick={() => setMode('INCORPORATED')}
            >
              Ya lo hago
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'ASPIRATIONAL'}
              className={mode === 'ASPIRATIONAL' ? styles.tabOn : styles.tab}
              onClick={() => setMode('ASPIRATIONAL')}
            >
              Me gustaría hacerlo
            </button>
          </div>
          {mode === 'ASPIRATIONAL' ? (
            <p className={styles.hint}>Esto se guarda como deseo. No ocupa tiempo ni cuenta para organizar tu semana.</p>
          ) : null}
          {showIndicators ? (
            <>
              <p className={styles.hint}>Opcional. Agua, pasos, cafeína o duración de sueño. No ocupan tiempo en la semana y no traen una meta preasignada.</p>
              <div className={styles.chips}>
                {INDICATORS.filter((item) => !needle || item.name.toLowerCase().includes(needle)).map((item) => {
                  const current = activities.find((activity) => activity.catalogKey === item.key);
                  const state: ChipState = !current ? 'off' : current.incorporation === 'INCORPORATED' ? 'habitual' : 'wish';
                  return (
                    <button
                      key={item.key}
                      type="button"
                      data-state={state}
                      className={state === 'habitual' ? styles.chipOn : state === 'wish' ? styles.chipWish : styles.chip}
                      aria-pressed={state !== 'off'}
                      aria-label={`${item.name}, ${chipStateLabel(state)}`}
                      onClick={() => onIntent(item.key, mode)}
                    >
                      {state === 'habitual' ? <Check size={14} strokeWidth={2.4} /> : null}
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function SleepRow({
  rest,
  onSleepMode,
  onSleepSchedule,
  onEdit,
}: {
  rest: Activity | undefined;
  onSleepMode: (mode: 'clock' | 'duration') => void;
  onSleepSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
  onEdit: (id: string) => void;
}) {
  const ready = Boolean(rest && rest.configured && inspectSchedule(rest.schedule).status === 'valid');
  return (
    <div className={styles.sleepCard} data-rest={rest ? (ready ? 'on' : 'pending') : 'off'}>
      <div className={styles.sleepHead}>
        <Moon size={22} strokeWidth={1.75} aria-hidden="true" />
        <div>
          <strong>Sueño</strong>
          <p>
            {ready && rest
              ? restDurationLabel(rest) ?? activityLineSummary(rest)
              : 'Pendiente. No cuenta como configurado hasta que indiques un horario o una duración.'}
          </p>
        </div>
      </div>
      {ready && rest ? (
        <Button variant="ghost" onClick={() => onEdit(rest.id)}>
          Editar sueño
        </Button>
      ) : (
        <>
          <div className={styles.sleepChoices}>
            <button
              type="button"
              className={rest?.schedule.kind === 'clock' ? styles.quickOn : styles.quickChip}
              aria-pressed={rest?.schedule.kind === 'clock'}
              onClick={() => onSleepMode('clock')}
            >
              Tengo un horario
            </button>
            <button
              type="button"
              className={rest?.schedule.kind === 'duration' ? styles.quickOn : styles.quickChip}
              aria-pressed={rest?.schedule.kind === 'duration'}
              onClick={() => onSleepMode('duration')}
            >
              Varía según el día
            </button>
          </div>
          {rest && rest.schedule.kind === 'clock' ? (
            <SleepClockEditor key={`${rest.id}-clock`} activity={rest} onSleepSchedule={onSleepSchedule} />
          ) : null}
          {rest && rest.schedule.kind === 'duration' ? (
            <SleepDurationEditor key={`${rest.id}-duration`} activity={rest} onSleepSchedule={onSleepSchedule} />
          ) : null}
        </>
      )}
    </div>
  );
}

function SleepClockEditor({
  activity,
  onSleepSchedule,
}: {
  activity: Activity;
  onSleepSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
}) {
  const [schedule, setSchedule] = useState<Extract<Schedule, { kind: 'clock' }>>(
    activity.schedule.kind === 'clock'
      ? activity.schedule
      : { kind: 'clock', ranges: [{ id: `${activity.id}-r`, days: [1, 2, 3, 4, 5, 6, 7], start: '', end: '', spansNextDay: false }] },
  );
  const first = schedule.ranges[0];
  const valid = inspectSchedule(schedule).status === 'valid';

  function updateRange(index: number, range: ClockRange) {
    setSchedule({
      ...schedule,
      ranges: schedule.ranges.map((item, current) => (current === index ? range : item)),
    });
  }

  return (
    <div className={styles.sleepEditor}>
      {schedule.ranges.map((range, index) => {
        const duration = clockDuration(range);
        return (
          <div key={range.id} className={styles.sheetGrid}>
            <p className={styles.fieldLabel}>{index === 0 ? 'Noches habituales' : 'Fin de semana'}</p>
            <div className={styles.clockRow}>
              <ClockField
                label="Me acuesto"
                value={range.start}
                onChange={(start) => updateRange(index, { ...range, start, spansNextDay: spansNextDay(start, range.end) })}
              />
              <ClockField
                label="Me levanto"
                value={range.end}
                onChange={(next) => updateRange(index, { ...range, end: next, spansNextDay: spansNextDay(range.start, next) })}
              />
            </div>
            {duration > 0 ? (
              <p className={styles.okLine}>
                {formatMinutes(duration)}
                {range.spansNextDay ? ', hasta el día siguiente' : ''}
              </p>
            ) : null}
            <DayPresets days={range.days} onChange={(days) => updateRange(index, { ...range, days })} />
            <DayPicker days={range.days} onChange={(days) => updateRange(index, { ...range, days })} />
          </div>
        );
      })}
      {schedule.ranges.length === 1 ? (
        <button
          type="button"
          className={styles.rename}
          onClick={() => {
            const current = schedule.ranges[0];
            const weekdays = current.days.filter((day) => day <= 5);
            setSchedule({
              ...schedule,
              ranges: [
                { ...current, days: weekdays.length ? weekdays : [1, 2, 3, 4, 5] },
                { id: `${activity.id}-weekend`, days: [6, 7], start: '', end: '', spansNextDay: false },
              ],
            });
          }}
        >
          Otro horario el fin de semana
        </button>
      ) : null}
      <Button
        variant="secondary"
        disabled={!valid}
        onClick={() => onSleepSchedule(activity.id, schedule, valid)}
      >
        Guardar sueño
      </Button>
    </div>
  );
}

function SleepDurationEditor({
  activity,
  onSleepSchedule,
}: {
  activity: Activity;
  onSleepSchedule: (id: string, schedule: Schedule, configured: boolean) => void;
}) {
  const initial =
    activity.schedule.kind === 'duration'
      ? activity.schedule
      : { kind: 'duration' as const, days: [1, 2, 3, 4, 5, 6, 7], minutes: 0 };
  const [schedule, setSchedule] = useState(initial);
  const valid = inspectSchedule(schedule).status === 'valid';
  return (
    <div className={styles.sleepEditor}>
      <DurationParts
        label="Duración promedio"
        minutes={schedule.minutes}
        onChange={(minutes) => setSchedule({ ...schedule, minutes })}
      />
      <p className={styles.fieldLabel}>Días</p>
      <DayPresets days={schedule.days} onChange={(days) => setSchedule({ ...schedule, days })} />
      <DayPicker days={schedule.days} onChange={(days) => setSchedule({ ...schedule, days })} />
      <p className={styles.muted}>
        {schedule.minutes > 0
          ? `${formatMinutes(schedule.minutes)} de promedio, ${formatMinutes(schedule.minutes * schedule.days.length)} en la semana.`
          : 'Acepta también sueño diurno: indica solo la duración, sin hora de acostarte.'}
      </p>
      <Button variant="secondary" disabled={!valid} onClick={() => onSleepSchedule(activity.id, schedule, valid)}>
        Guardar sueño
      </Button>
    </div>
  );
}

function clockDuration(range: ClockRange): number {
  if (!range.start || !range.end) return 0;
  const start = range.start.split(':').map(Number);
  const end = range.end.split(':').map(Number);
  const startMin = start[0] * 60 + start[1];
  const endMin = end[0] * 60 + end[1];
  if (range.spansNextDay) return 1440 - startMin + endMin;
  return Math.max(0, endMin - startMin);
}
