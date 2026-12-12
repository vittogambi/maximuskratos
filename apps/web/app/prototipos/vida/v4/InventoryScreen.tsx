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
import { chipStateLabel, isPendingConfig, looksLikeRestName, selectionCopy } from './copy';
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
  const [openGroup, setOpenGroup] = useState('Cuerpo y salud');
  const [query, setQuery] = useState('');
  const [pickedOpen, setPickedOpen] = useState(true);
  const [customType, setCustomType] = useState<ActivityType>('other');
  const selected = activities;
  const habitual = selected.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric');
  const wishes = selected.filter((activity) => activity.incorporation === 'ASPIRATIONAL');
  const metrics = selected.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric');
  const rest = habitual.find((activity) => activity.role === 'rest');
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

  function createNamed() {
    const name = query.trim();
    if (!name) return;
    onCustom(name, customType, mode);
    setQuery('');
  }

  return (
    <section>
      <h1 className={styles.titleCompact}>¿Qué haces en una semana normal?</h1>
      <p className={styles.leadTight}>
        Selecciona las actividades que ya forman parte de tu vida. Después podrás indicar sus horarios y cuánto tiempo
        les dedicas.
      </p>
      <div className={styles.callout}>
        <strong>El descanso es necesario para confirmar</strong>
        <p>
          {rest
            ? isPendingConfig(rest)
              ? 'Dormir ya está en tu lista. En el siguiente paso indicarás cómo sueles descansar.'
              : 'Tu descanso ya forma parte de esta organización.'
            : 'Tendrás que incorporar y configurar tu descanso. No hace falta un horario fijo: basta con saber cuánto duermes.'}
        </p>
        {!rest ? (
          <Button variant="secondary" onClick={() => onIntent('sleep', 'INCORPORATED')}>
            Añadir descanso
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => onEdit(rest.id)}>
            Ver descanso
          </Button>
        )}
      </div>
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
          Me gustaría hacerlo
        </button>
      </div>
      <p className={styles.hint}>
        {mode === 'INCORPORATED'
          ? 'Habitual: forma parte de tu rutina actual. Después le asignarás tiempo.'
          : 'Deseo: quieres incorporarlo en el futuro, pero todavía no forma parte de tu semana. No ocupa tiempo ni genera obligaciones.'}
      </p>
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
        {restNameHint ? (
          <p className={styles.searchHint}>
            Si este es tu descanso habitual, elige el tipo Descanso. El nombre por sí solo no cubre el requisito.
          </p>
        ) : null}
      </form>
      {GROUPS.map((group) => {
        const catalog = (needle ? filtered : SUGGESTIONS).filter((item) => item.group === group);
        const items = needle ? filtered.filter((item) => item.group === group && item.role !== 'metric') : catalog;
        if (items.length === 0) return null;
        const inGroup = activities.filter((activity) => items.some((item) => item.key === activity.catalogKey) || (activity.catalogKey === null && reviewGroupOfType(activity.type) === group));
        const habitualCount = inGroup.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric').length;
        const wishCount = inGroup.filter((activity) => activity.incorporation === 'ASPIRATIONAL').length;
        const countLabel = [
          habitualCount ? String(habitualCount) : '',
          wishCount ? (wishCount === 1 ? '1 deseo' : `${wishCount} deseos`) : '',
        ]
          .filter(Boolean)
          .join(' · ');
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
              <span className={styles.catCount}>{countLabel}</span>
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
      })}
      {showIndicators ? (
        <div>
          <h2 className={styles.sectionTitle}>Datos que quiero registrar</h2>
          <p className={styles.hint}>Agua, pasos, cafeína o duración de sueño. No generan bloques horarios.</p>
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
        </div>
      ) : null}
    </section>
  );
}

function reviewGroupOfType(type: Activity['type']): string {
  if (type === 'sleep' || type === 'sport' || type === 'food' || type === 'care') return 'Cuerpo y salud';
  if (type === 'work' || type === 'money') return 'Trabajo y dinero';
  if (type === 'learning') return 'Desarrollo personal';
  if (type === 'social') return 'Relaciones';
  return 'Vida cotidiana';
}
