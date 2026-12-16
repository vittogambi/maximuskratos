'use client';

import { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import {
  GROUPS,
  SUGGESTIONS,
  TYPE_LABEL,
  foldSearch,
  suggestionMatchesQuery,
  suggestionSearchNames,
} from '@/app/prototipos/vida/v4/catalog';
import type { ActivityType, Incorporation } from '@/app/prototipos/vida/v4/model';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import type { TemplateActivity } from '@/app/prototipos/vida/life-types';

const CUSTOM_TYPES: ActivityType[] = ['work', 'sport', 'learning', 'social', 'home', 'care', 'leisure', 'other'];

export function AddActivitySheet({
  open,
  busy,
  existingActivities,
  onClose,
  onPickCatalog,
  onCreateCustom,
  onEditExisting,
}: {
  open: boolean;
  busy: boolean;
  existingActivities: TemplateActivity[];
  onClose: () => void;
  onPickCatalog: (catalogKey: string, title: string, typeKey: string, incorporation: Incorporation) => void;
  onCreateCustom: (title: string, typeKey: ActivityType, incorporation: Incorporation) => void;
  onEditExisting: (activityId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [customType, setCustomType] = useState<ActivityType>('other');
  const [incorporation, setIncorporation] = useState<Incorporation>('INCORPORATED');

  const needle = query.trim();

  const existingByCatalog = useMemo(() => {
    const map = new Map<string, TemplateActivity>();
    for (const row of existingActivities) {
      if (row.catalogKey) map.set(row.catalogKey, row);
    }
    return map;
  }, [existingActivities]);

  const filtered = useMemo(() => {
    const base = SUGGESTIONS.filter((s) => s.type !== 'metric');
    if (needle) {
      return base.filter((item) => suggestionMatchesQuery(item, needle));
    }
    if (selectedGroup === 'ALL') return base;
    return base.filter((item) => item.group === selectedGroup);
  }, [needle, selectedGroup]);

  const exactCatalogMatch = useMemo(() => {
    if (!needle) return null;
    const folded = foldSearch(needle);
    return SUGGESTIONS.find((item) => suggestionSearchNames(item).some((n) => foldSearch(n) === folded)) ?? null;
  }, [needle]);

  const existingByTitle = useMemo(() => {
    if (!needle) return null;
    const folded = foldSearch(needle);
    return existingActivities.find((row) => foldSearch(row.policy?.title ?? '') === folded) ?? null;
  }, [needle, existingActivities]);

  const handleClose = () => {
    setQuery('');
    setSelectedGroup('ALL');
    setCustomType('other');
    setIncorporation('INCORPORATED');
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
      title="Añadir actividad"
      description="Elige una del catálogo o crea una propia. Cancelar no crea ningún registro."
      actions={
        <Button variant="secondary" block onClick={handleClose} disabled={busy}>
          Cancelar
        </Button>
      }
    >
      <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ position: 'relative' }}>
          <TextField
            label="Buscar o crear actividad"
            placeholder="Ej. Leer, Entrenar, Idiomas…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>¿Cómo la quieres añadir?</span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }} role="radiogroup" aria-label="Tipo de incorporación">
            {(
              [
                ['INCORPORATED', 'En mi rutina'],
                ['ASPIRATIONAL', 'Como deseo'],
              ] as const
            ).map(([val, label]) => {
              const active = incorporation === val;
              return (
                <button
                  key={val}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setIncorporation(val)}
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

        {!needle ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="group" aria-label="Categorías del catálogo">
            <button
              type="button"
              aria-pressed={selectedGroup === 'ALL'}
              onClick={() => setSelectedGroup('ALL')}
              style={{
                minHeight: 36,
                padding: '0 12px',
                borderRadius: 999,
                border: selectedGroup === 'ALL' ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                background: selectedGroup === 'ALL' ? 'rgba(221,184,120,0.16)' : '#101216',
                color: selectedGroup === 'ALL' ? '#f8e5bf' : '#a6a9b2',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Todas
            </button>
            {GROUPS.map((group) => {
              const active = selectedGroup === group;
              return (
                <button
                  key={group}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedGroup(group)}
                  style={{
                    minHeight: 36,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                    background: active ? 'rgba(221,184,120,0.16)' : '#101216',
                    color: active ? '#f8e5bf' : '#a6a9b2',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {group}
                </button>
              );
            })}
          </div>
        ) : null}

        {needle.length >= 2 && !exactCatalogMatch && !existingByTitle ? (
          <div
            style={{
              display: 'grid',
              gap: 10,
              padding: 12,
              borderRadius: 14,
              border: '1px solid rgba(221, 184, 120, 0.28)',
              background: '#14161a',
            }}
          >
            <strong style={{ fontSize: 14, color: '#f3f1ed' }}>{`Crear «${needle}»`}</strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="radiogroup" aria-label="Tipo de actividad">
              {CUSTOM_TYPES.map((typeKey) => {
                const active = customType === typeKey;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setCustomType(typeKey)}
                    style={{
                      minHeight: 36,
                      padding: '0 10px',
                      borderRadius: 999,
                      border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(221,184,120,0.16)' : '#101216',
                      color: active ? '#f8e5bf' : '#f3f1ed',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {TYPE_LABEL[typeKey]}
                  </button>
                );
              })}
            </div>
            <Button
              variant="primary"
              block
              loading={busy}
              onClick={() => {
                onCreateCustom(needle, customType, incorporation);
                setQuery('');
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>{`Crear «${needle}»`}</span>
            </Button>
          </div>
        ) : null}

        {existingByTitle ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: 12,
              borderRadius: 12,
              border: '1px solid rgba(221, 184, 120, 0.25)',
              background: '#14161a',
            }}
          >
            <div style={{ display: 'grid', gap: 2 }}>
              <strong style={{ fontSize: 14, color: '#f3f1ed' }}>{existingByTitle.policy?.title}</strong>
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Ya forma parte de tu rutina. No se duplicará.</span>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                handleClose();
                onEditExisting(existingByTitle.id);
              }}
            >
              Editar
            </Button>
          </div>
        ) : null}

        <div style={{ display: 'grid', gap: 6 }} role="list" aria-label="Actividades sugeridas">
          {filtered.length === 0 ? (
            <p style={{ margin: '6px 0', fontSize: 13, color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Search size={14} aria-hidden="true" />
              <span>Sin coincidencias exactas en el catálogo. Puedes crearla arriba.</span>
            </p>
          ) : (
            filtered.map((item) => {
              const existing = existingByCatalog.get(item.key) ?? null;
              const accent = typeColor(item.type);
              return (
                <button
                  key={item.key}
                  type="button"
                  role="listitem"
                  disabled={busy}
                  onClick={() => {
                    if (existing) {
                      handleClose();
                      onEditExisting(existing.id);
                      return;
                    }
                    onPickCatalog(item.key, item.name, item.type, incorporation);
                    setQuery('');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    minHeight: 50,
                    padding: '8px 12px',
                    borderRadius: 12,
                    border: existing ? '1px solid rgba(221,184,120,0.28)' : '1px solid rgba(255,255,255,0.08)',
                    background: existing ? 'rgba(221,184,120,0.07)' : '#101216',
                    color: '#f3f1ed',
                    font: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 9,
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                        background: `color-mix(in srgb, ${accent} 20%, transparent)`,
                        color: accent,
                      }}
                      aria-hidden="true"
                    >
                      <TypeMark type={item.type} catalogKey={item.key} size={16} />
                    </span>
                    <span style={{ display: 'grid', gap: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: 14 }}>{item.name}</strong>
                      <small style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>{item.group}</small>
                    </span>
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: existing ? '#ddb878' : 'var(--color-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    {existing ? (
                      <>
                        <Check size={14} aria-hidden="true" />
                        <span>Editar</span>
                      </>
                    ) : (
                      <span>Añadir</span>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
