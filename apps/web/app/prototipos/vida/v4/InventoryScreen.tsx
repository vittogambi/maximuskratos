'use client';

import {
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  Heart,
  House,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { GROUPS, INDICATORS, SUGGESTIONS, TYPE_LABEL } from './catalog';
import { chipStateLabel, selectionCopy } from './copy';
import styles from './Fundacion.module.css';
import type { Activity, ActivityType } from './model';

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
  showIndicators = true,
}: {
  activities: Activity[];
  onIntent: (key: string, incorporation: Mode) => void;
  onCustom: (name: string, activityType: ActivityType, incorporation?: Mode) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  showIndicators?: boolean;
}) {
  const [mode, setMode] = useState<Mode>('INCORPORATED');
  const [openGroup, setOpenGroup] = useState('');
  const [query, setQuery] = useState('');
  const [pickedOpen, setPickedOpen] = useState(false);
  const [customType, setCustomType] = useState<ActivityType>('other');
  const selected = activities;
  const habitual = selected.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric');
  const wishes = selected.filter((activity) => activity.incorporation === 'ASPIRATIONAL');
  const metrics = selected.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric');
  const needle = query.trim().toLowerCase();
  const pool = useMemo(() => (showIndicators ? [...SUGGESTIONS, ...INDICATORS] : SUGGESTIONS), [showIndicators]);
  const filtered = useMemo(() => {
    if (!needle) return SUGGESTIONS;
    return pool.filter((item) => item.name.toLowerCase().includes(needle));
  }, [needle, pool]);
  const exact = pool.some((item) => item.name.toLowerCase() === needle);
  const exactItem = pool.find((item) => item.name.toLowerCase() === needle);
  const exactTaken = exactItem ? activities.some((activity) => activity.catalogKey === exactItem.key) : false;

  function createNamed() {
    const name = query.trim();
    if (!name) return;
    onCustom(name, customType, mode);
    setQuery('');
  }

  return (
    <section>
      <h1 className={styles.titleCompact}>Construye tu semana</h1>
      <div className={styles.tabs} role="tablist" aria-label="Tipo de selección">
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
          Quiero incorporarlo
        </button>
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
                {selectionCopy(habitual.length, wishes.length)}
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
                      {activity.name}
                    </button>
                    <span className={wish ? styles.tagWish : styles.tagHabitual}>
                      {wish ? 'Deseo' : metric ? 'Indicador' : 'Habitual'}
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
      </form>
      {GROUPS.map((group) => {
        const catalog = (needle ? filtered : SUGGESTIONS).filter((item) => item.group === group);
        const indicators = showIndicators ? (needle ? filtered : INDICATORS).filter((item) => item.group === group) : [];
        const items = needle ? filtered.filter((item) => item.group === group) : [...catalog, ...indicators];
        if (items.length === 0) return null;
        const inGroup = activities.filter((activity) => items.some((item) => item.key === activity.catalogKey));
        const count = inGroup.length;
        const open = Boolean(needle) || openGroup === group;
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
              <span className={styles.catCount}>{count > 0 ? count : ''}</span>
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
                      onClick={() => onIntent(item.key, mode)}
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
                  onClick={() => onCustom('Actividad personalizada', GROUP_TYPE[group] ?? 'other', mode)}
                >
                  <Plus size={14} strokeWidth={2.4} />
                  Otra en esta categoría
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
