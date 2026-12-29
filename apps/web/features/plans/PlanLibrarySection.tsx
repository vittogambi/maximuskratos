'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchPlanTemplates, type PlanTemplateCatalogItem } from '@/lib/journey-api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { MkIcon, templateIconConcept, territoryIdentity } from '@/components/ui/MkIcon';
import styles from './PlanLibrarySection.module.css';

const FILTERS = [
  { id: 'ALL', label: 'Todos' },
  { id: 'MENTALIDAD', label: 'Mentalidad' },
  { id: 'FINANZAS', label: 'Finanzas' },
  { id: 'RELACIONES', label: 'Relaciones' },
  { id: 'SALUD_FISICA', label: 'Salud física' },
] as const;

type FilterId = (typeof FILTERS)[number]['id'];

function formatSchedule(s: PlanTemplateCatalogItem['schedule']): string {
  if (s.kind === 'WEEKLY') {
    const times = s.occasionsPerWeek === 1 ? '1 vez por semana' : `${s.occasionsPerWeek} veces por semana`;
    return `${times} · ${s.minutesPerOccasion} min`;
  }
  const when = s.trigger.trim();
  return `${when || 'Cuando ocurra'} · ${s.minutesPerOccasion} min`;
}

function balancedOrder(items: PlanTemplateCatalogItem[]): PlanTemplateCatalogItem[] {
  const byTer = new Map<string, PlanTemplateCatalogItem[]>();
  for (const item of items) {
    const list = byTer.get(item.territory) ?? [];
    list.push(item);
    byTer.set(item.territory, list);
  }
  const order = ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA'];
  const firstWave: PlanTemplateCatalogItem[] = [];
  const rest: PlanTemplateCatalogItem[] = [];
  for (const ter of order) {
    const list = byTer.get(ter) ?? [];
    if (list[0]) firstWave.push(list[0]);
    rest.push(...list.slice(1));
  }
  return [...firstWave, ...rest];
}

export function PlanLibrarySection({ initialTerritory }: { initialTerritory?: string | null }) {
  const [templates, setTemplates] = useState<PlanTemplateCatalogItem[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);
  const [filter, setFilter] = useState<FilterId>(
    initialTerritory && ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA'].includes(initialTerritory)
      ? (initialTerritory as FilterId)
      : 'ALL',
  );
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<PlanTemplateCatalogItem | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    fetchPlanTemplates(token)
      .then((res) => setTemplates(res.templates ?? []))
      .catch(() => setTemplates([]))
      .finally(() => setLibraryReady(true));
  }, []);

  const filtered = useMemo(() => {
    const base = filter === 'ALL' ? balancedOrder(templates) : templates.filter((t) => t.territory === filter);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.seeks.toLowerCase().includes(q) ||
        t.action.toLowerCase().includes(q) ||
        t.territoryLabel.toLowerCase().includes(q),
    );
  }, [templates, filter, query]);

  const visible = showAll || query.trim().length > 0 ? filtered : filtered.slice(0, 6);

  if (!libraryReady) return <div data-route-loading="1" hidden aria-hidden="true" />;
  if (templates.length === 0) return null;

  const hasActiveFilter = filter !== 'ALL' || query.trim().length > 0;

  return (
    <section className={styles.section} aria-labelledby="mk-plan-library-title">
      <div className={styles.header}>
        <h2 id="mk-plan-library-title" className={styles.title}>
          Plantillas
        </h2>
        <p className={styles.subtitle}>
          {templates.length === 1 ? '1 plantilla para adaptar.' : `${templates.length} plantillas para adaptar.`}
        </p>
      </div>

      <div className={styles.controls}>
        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar un plan"
            aria-label="Buscar en la biblioteca de planes"
            className={styles.searchInput}
          />
          {query ? (
            <button
              type="button"
              className={styles.clearBtn}
              aria-label="Limpiar búsqueda"
              onClick={() => setQuery('')}
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className={styles.filters} role="group" aria-label="Filtrar biblioteca por ámbito">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            const identity = f.id === 'ALL' ? null : territoryIdentity(f.id);
            return (
              <button
                key={f.id}
                type="button"
                className={`${styles.filterChip} ${active ? styles.filterChipActive : ''}`}
                aria-pressed={active}
                onClick={() => {
                  setFilter(f.id);
                  setShowAll(false);
                }}
              >
                {identity ? (
                  <span style={{ color: identity.color, display: 'inline-flex', marginRight: 6 }} aria-hidden="true">
                    <MkIcon concept={identity.concept} size={14} />
                  </span>
                ) : null}
                <span>{f.id === 'ALL' ? `Todos (${templates.length})` : f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyText}>No hay plantillas que coincidan con tu búsqueda.</p>
          {hasActiveFilter ? (
            <Button
              variant="secondary"
              onClick={() => {
                setFilter('ALL');
                setQuery('');
              }}
            >
              Limpiar filtros
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className={styles.grid}>
          {visible.map((tpl) => {
            const identity = territoryIdentity(tpl.territory);
            const schedule = formatSchedule(tpl.schedule);
            return (
            <li key={tpl.id}>
              <button
                type="button"
                className={styles.card}
                onClick={() => setSelected(tpl)}
                aria-label={`${tpl.title}. ${tpl.territoryLabel}. ${schedule}`}
              >
                <span
                  className={styles.iconBadge}
                  style={{ color: identity.color, background: identity.bg }}
                  aria-hidden="true"
                >
                  <MkIcon concept={templateIconConcept(tpl.id, tpl.territory)} size={20} />
                </span>
                <span className={styles.cardCopy}>
                  <span className={styles.cardMeta}>
                    <span className={styles.territory} style={{ color: identity.color }}>
                      {tpl.territoryLabel}
                    </span>
                    <span className={styles.metaDot} aria-hidden="true">
                      ·
                    </span>
                    <span className={styles.schedule}>{schedule}</span>
                  </span>
                  <span className={styles.cardTitle}>{tpl.title}</span>
                  <span className={styles.seeks}>{tpl.seeks}</span>
                </span>
                <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
              </button>
            </li>
          );
          })}
        </ul>
      )}

      {!query.trim() && filtered.length > 6 ? (
        <div className={styles.moreWrap}>
          <Button variant="secondary" onClick={() => setShowAll((prev) => !prev)}>
            {showAll ? 'Mostrar menos' : `Ver las ${filtered.length} plantillas`}
          </Button>
        </div>
      ) : null}

      <BottomSheet
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected?.title ?? ''}
        description={selected ? `${selected.territoryLabel} · ${formatSchedule(selected.schedule)}` : undefined}
        actions={
          selected ? (
            <ButtonLink
              variant="primary"
              size="lg"
              block
              href={`/disenar?territorio=${encodeURIComponent(selected.territory)}`}
            >
              Personalizar este plan
            </ButtonLink>
          ) : undefined
        }
      >
        {selected ? (
          <dl className={styles.sheetMeta}>
            <div className={styles.sheetBlock}>
              <dt>Qué cambio busca</dt>
              <dd>{selected.seeks}</dd>
            </div>
            <div className={styles.sheetBlock}>
              <dt>Qué harías</dt>
              <dd>{selected.action}</dd>
            </div>
            <div className={styles.sheetBlock}>
              <dt>Cuándo darías la acción por hecha</dt>
              <dd>{selected.doneWhen}</dd>
            </div>
            <div className={styles.sheetBlock}>
              <dt>Versión más sencilla</dt>
              <dd>{selected.minimum.text}</dd>
            </div>
          </dl>
        ) : null}
      </BottomSheet>
    </section>
  );
}
