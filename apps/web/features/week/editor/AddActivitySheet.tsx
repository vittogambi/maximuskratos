'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDownAZ, Check, Circle, Plus, Search } from 'lucide-react';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { TYPE_LABEL } from '@/lib/life/catalog';
import type { ActivityType, Incorporation } from '@/lib/life/model';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import type { TemplateActivity } from '@/lib/life/life-types';
import { CompactSheetMenu, IconSheetMenu } from '@/features/week/editor/CompactSheetMenu';
import { habitualPlanningSummary } from '@/features/week/editor/activity-intent';
import {
  CATEGORY_FILTERS,
  exactCatalogMatch,
  exactRoutineTitleMatch,
  availableCatalogSuggestions,
  filterAvailableCatalog,
  filterRoutine,
  liveRoutineActivities,
  routineCategoryLabel,
  type AddActivityPersistResult,
  type AddActivitySort,
  type AddActivityView,
} from '@/features/week/editor/add-activity-catalog';
import styles from './AddActivitySheet.module.css';

const CUSTOM_TYPES: ActivityType[] = ['work', 'sport', 'learning', 'social', 'home', 'care', 'leisure', 'other'];

const SORT_OPTIONS = [
  { id: 'name-asc', label: 'Nombre A a Z' },
  { id: 'name-desc', label: 'Nombre Z a A' },
  { id: 'category', label: 'Categoría' },
] as const;

const TYPE_OPTIONS = CUSTOM_TYPES.map((id) => ({ id, label: TYPE_LABEL[id] }));

type PendingKey = string;

type SessionItem = {
  activityId: string;
  title: string;
  kind: 'incorporated' | 'wish';
  planningSummary: string;
};

type SetupStatus = 'configuring' | 'pending' | 'done' | 'wish';

export type { AddActivityPersistResult } from '@/features/week/editor/add-activity-catalog';

export function AddActivitySheet({
  open,
  existingActivities,
  onClose,
  onPickCatalog,
  onCreateCustom,
  onIncorporateExisting,
  onViewRoutine,
  onOrganizeRoutine,
  onEditActivity,
  activeSetupId = null,
  configuredSetupIds = [],
  orchestrateSetup = false,
  defaultView = 'available',
}: {
  open: boolean;
  existingActivities: TemplateActivity[];
  onClose: () => void;
  onPickCatalog: (
    catalogKey: string,
    title: string,
    typeKey: string,
    incorporation: Incorporation,
  ) => Promise<AddActivityPersistResult>;
  onCreateCustom: (title: string, typeKey: ActivityType, incorporation: Incorporation) => Promise<AddActivityPersistResult>;
  onIncorporateExisting: (activityId: string) => Promise<AddActivityPersistResult>;
  onViewRoutine: (activityId: string) => void;
  /** Abre planificación. Con `dismissCatalog: false` el catálogo sigue visible debajo (Semana). */
  onOrganizeRoutine: (activityId: string, opts?: { dismissCatalog?: boolean }) => void;
  onEditActivity: (activityId: string) => void;
  activeSetupId?: string | null;
  configuredSetupIds?: string[];
  /** Semana: reabre planificación pendiente y mantiene el catálogo. Inicio: solo navega al guardar. */
  orchestrateSetup?: boolean;
  defaultView?: AddActivityView;
}) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<AddActivityView>(defaultView);
  const [categoryId, setCategoryId] = useState('ALL');
  const [sort, setSort] = useState<AddActivitySort>('name-asc');
  const [customType, setCustomType] = useState<ActivityType>('other');
  const [pending, setPending] = useState<Set<PendingKey>>(new Set());
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [sessionBatch, setSessionBatch] = useState<SessionItem[]>([]);
  const configured = useMemo(() => new Set(configuredSetupIds), [configuredSetupIds]);

  const needle = query.trim();
  const live = liveRoutineActivities(existingActivities);

  const available = useMemo(
    () => filterAvailableCatalog(existingActivities, query, categoryId, sort),
    [existingActivities, query, categoryId, sort],
  );
  const mine = useMemo(
    () => filterRoutine(existingActivities, query, categoryId, sort),
    [existingActivities, query, categoryId, sort],
  );

  const availableCount = useMemo(() => availableCatalogSuggestions(existingActivities).length, [existingActivities]);
  const mineCount = live.length;

  const exactCatalog = exactCatalogMatch(query);
  const exactExisting = exactRoutineTitleMatch(existingActivities, query);
  const showCreateCard = needle.length >= 2 && !exactCatalog && !exactExisting;

  const resultCount = view === 'available' ? available.length : mine.length;

  useEffect(() => {
    if (!open) return;
    setView(defaultView);
    setSheetError(null);
    setFlashKey(null);
  }, [open, defaultView]);

  useEffect(() => {
    if (!orchestrateSetup || !open || activeSetupId) return;
    const next = [...sessionBatch]
      .reverse()
      .find((item) => item.kind === 'incorporated' && !configured.has(item.activityId));
    if (next) onOrganizeRoutine(next.activityId, { dismissCatalog: false });
  }, [open, orchestrateSetup, activeSetupId, configured, onOrganizeRoutine, sessionBatch]);

  const resetAndClose = () => {
    setQuery('');
    setCategoryId('ALL');
    setSort('name-asc');
    setCustomType('other');
    setSheetError(null);
    setPending(new Set());
    setFlashKey(null);
    setSessionBatch([]);
    setView(defaultView);
    onClose();
  };

  const beginPending = (key: PendingKey) => {
    setPending((prev) => new Set(prev).add(key));
    setSheetError(null);
  };

  const endPending = (key: PendingKey) => {
    setPending((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const confirmSuccess = (result: Extract<AddActivityPersistResult, { ok: true }>, flash?: string) => {
    if (flash) {
      setFlashKey(flash);
      window.setTimeout(() => setFlashKey((cur) => (cur === flash ? null : cur)), 520);
    }
    const kind = result.incorporation === 'ASPIRATIONAL' ? 'wish' : 'incorporated';
    const item: SessionItem = {
      activityId: result.activityId,
      title: result.title,
      kind,
      planningSummary: result.planningSummary,
    };
    setSessionBatch((prev) => [item, ...prev.filter((row) => row.activityId !== item.activityId)].slice(0, 8));
    if (kind === 'incorporated') {
      onOrganizeRoutine(result.activityId, { dismissCatalog: !orchestrateSetup });
    }
  };

  const statusFor = (item: SessionItem): SetupStatus => {
    if (item.kind === 'wish') return 'wish';
    if (configured.has(item.activityId)) return 'done';
    if (activeSetupId === item.activityId) return 'configuring';
    return 'pending';
  };

  const runPersist = async (key: PendingKey, task: () => Promise<AddActivityPersistResult>, onOk: (result: Extract<AddActivityPersistResult, { ok: true }>) => void) => {
    if (pending.has(key)) return;
    beginPending(key);
    try {
      const result = await task();
      if (!result.ok) {
        setSheetError(result.error);
        return;
      }
      onOk(result);
    } catch {
      setSheetError('No pudimos completar la operación. Inténtalo de nuevo.');
    } finally {
      endPending(key);
    }
  };

  const handleAddCatalog = (catalogKey: string, title: string, typeKey: string, incorporation: Incorporation) => {
    void runPersist(
      `catalog:${catalogKey}:${incorporation}`,
      () => onPickCatalog(catalogKey, title, typeKey, incorporation),
      (result) => {
        confirmSuccess(result, `catalog:${catalogKey}`);
      },
    );
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) resetAndClose();
      }}
      title="Añadir a mi rutina"
      layout="catalog"
      contentInset="panel"
    >
      <div className={styles.frame}>
        <div className={styles.chrome}>
          <div className={styles.searchWrap}>
            <Search size={16} aria-hidden="true" className={styles.searchIcon} />
            <input
              className={styles.searchInput}
              type="search"
              aria-label="Buscar actividad"
              placeholder="Buscar o crear…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              enterKeyHint="search"
              autoComplete="off"
            />
          </div>

          <div className={styles.tabs} role="tablist" aria-label="Vista del catálogo">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'available'}
              className={`${styles.tab} ${view === 'available' ? styles.tabActive : ''}`}
              onClick={() => setView('available')}
            >
              {`Disponibles (${availableCount})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'mine'}
              className={`${styles.tab} ${view === 'mine' ? styles.tabActive : ''}`}
              onClick={() => setView('mine')}
            >
              {`Mi rutina (${mineCount})`}
            </button>
          </div>

          <div className={styles.toolbar}>
            <CompactSheetMenu
              className={styles.categoryMenu}
              label="Categoría"
              value={categoryId}
              options={CATEGORY_FILTERS}
              onChange={setCategoryId}
            />
            <p className={styles.metaCount}>{resultCount === 1 ? '1 resultado' : `${resultCount}`}</p>
            <IconSheetMenu
              label="Ordenar actividades"
              value={sort}
              options={[...SORT_OPTIONS]}
              onChange={(id) => setSort(id as AddActivitySort)}
              icon={<ArrowDownAZ size={17} aria-hidden="true" />}
            />
          </div>

          {sessionBatch.length > 0 ? (
            <div className={styles.setupPanel} role="region" aria-label="Actividades de esta sesión">
              <div className={styles.setupHead}>
                <span className={styles.setupEyebrow}>Esta sesión</span>
                <span className={styles.setupCount}>
                  {sessionBatch.length === 1 ? '1 actividad' : `${sessionBatch.length} actividades`}
                </span>
              </div>
              <ul className={styles.setupList}>
                {sessionBatch.map((item) => {
                  const liveRow = existingActivities.find((row) => row.id === item.activityId);
                  const displayItem =
                    liveRow?.policy && (statusFor(item) === 'done' || activeSetupId === item.activityId)
                      ? { ...item, planningSummary: habitualPlanningSummary(liveRow.policy) }
                      : item;
                  return (
                  <SessionSetupCard
                    key={item.activityId}
                    item={displayItem}
                    status={statusFor(item)}
                    onConfigure={() => onOrganizeRoutine(item.activityId, { dismissCatalog: false })}
                    onView={() => onViewRoutine(item.activityId)}
                  />
                  );
                })}
              </ul>
            </div>
          ) : null}

          {sheetError ? (
            <p className={styles.alert} role="alert">
              {sheetError}
            </p>
          ) : null}

          {showCreateCard ? (
            <div className={styles.createCard}>
              <p className={styles.createTitle}>{`Crear «${needle}»`}</p>
              <div className={styles.createRow}>
                <CompactSheetMenu
                  label="Tipo de actividad"
                  value={customType}
                  options={TYPE_OPTIONS}
                  onChange={(id) => setCustomType(id as ActivityType)}
                />
                <Button
                  variant="primary"
                  className={styles.addBtn}
                  loading={pending.has(`custom:${needle}`)}
                  onClick={() => {
                    void runPersist(
                      `custom:${needle}`,
                      () => onCreateCustom(needle, customType, 'INCORPORATED'),
                      (result) => {
                        confirmSuccess(result, `id:${result.activityId}`);
                      },
                    );
                  }}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span className={styles.addLabel}>Crear</span>
                </Button>
              </div>
              <button
                type="button"
                className={styles.confirmLink}
                disabled={pending.has(`custom-wish:${needle}`)}
                onClick={() => {
                  void runPersist(
                    `custom-wish:${needle}`,
                    () => onCreateCustom(needle, customType, 'ASPIRATIONAL'),
                    (result) => {
                      confirmSuccess(result, `id:${result.activityId}`);
                    },
                  );
                }}
              >
                Crear como deseo
              </button>
            </div>
          ) : null}
        </div>

        <div className={styles.listShell}>
          <div className={styles.listViewport}>
            {view === 'available' ? (
              <div className={styles.list} role="list" aria-label="Actividades disponibles">
                {available.length === 0 ? (
                  <p className={styles.empty}>
                    {needle
                      ? 'Sin coincidencias en el catálogo. Puedes crear una actividad arriba.'
                      : 'Ya tienes en tu rutina todo el catálogo de esta vista.'}
                  </p>
                ) : (
                  available.map((item) => {
                    const accent = typeColor(item.type);
                    const rowKey = item.key;
                    const busyIncorporated = pending.has(`catalog:${rowKey}:INCORPORATED`);
                    const busyWish = pending.has(`catalog:${rowKey}:ASPIRATIONAL`);
                    const flash = flashKey === `catalog:${rowKey}`;
                    return (
                      <div
                        key={item.key}
                        className={`${styles.row} ${flash ? styles.rowFlash : ''}`}
                        role="listitem"
                      >
                        <ActivityRowMain
                          title={item.name}
                          meta={item.group}
                          typeKey={item.type}
                          catalogKey={item.key}
                          accent={accent}
                        />
                        <div className={styles.rowActions}>
                          <Button
                            variant="secondary"
                            className={styles.addBtn}
                            loading={busyIncorporated}
                            disabled={busyWish}
                            aria-label={`Añadir ${item.name} a tu rutina`}
                            onClick={() => handleAddCatalog(item.key, item.name, item.type, 'INCORPORATED')}
                          >
                            <Plus size={15} aria-hidden="true" />
                            <span className={styles.addLabel}>Añadir</span>
                          </Button>
                          <ActionMenu
                            label={`Más opciones para ${item.name}`}
                            triggerClassName={styles.rowMenu}
                            items={[
                              {
                                label: 'Añadir como deseo',
                                disabled: busyIncorporated || busyWish,
                                onSelect: () => handleAddCatalog(item.key, item.name, item.type, 'ASPIRATIONAL'),
                              },
                            ]}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className={styles.list} role="list" aria-label="Mi rutina">
                {mine.length === 0 ? (
                  <p className={styles.empty}>
                    {needle ? 'Ninguna actividad coincide con la búsqueda.' : 'Todavía no hay actividades en tu rutina.'}
                  </p>
                ) : (
                  mine.map((row) => {
                    const incorporation = row.policy?.incorporation ?? 'INCORPORATED';
                    const typeKey = (row.policy?.typeKey ?? 'other') as ActivityType;
                    const accent = typeColor(typeKey);
                    const isWish = incorporation === 'ASPIRATIONAL';
                    const flash = flashKey === `id:${row.id}`;
                    const busyIncorporate = pending.has(`incorporate:${row.id}`);
                    const statusLabel = isWish ? 'Deseo' : 'En rutina';
                    const meta = `${routineCategoryLabel(row)}, ${statusLabel}`;
                    return (
                      <div
                        key={row.id}
                        className={`${styles.row} ${flash ? styles.rowFlash : ''}`}
                        role="listitem"
                      >
                        <ActivityRowMain
                          title={row.policy?.title ?? 'Sin nombre'}
                          meta={meta}
                          typeKey={typeKey}
                          catalogKey={row.catalogKey}
                          accent={accent}
                        />
                        <div className={styles.rowActions}>
                          {isWish ? (
                            <Button
                              variant="secondary"
                              className={styles.addBtn}
                              loading={busyIncorporate}
                              onClick={() => {
                                void runPersist(
                                  `incorporate:${row.id}`,
                                  () => onIncorporateExisting(row.id),
                                  (result) => {
                                    confirmSuccess(result, `id:${row.id}`);
                                  },
                                );
                              }}
                            >
                              <span className={styles.addLabel}>Incorporar</span>
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              className={styles.addBtn}
                              onClick={() => onEditActivity(row.id)}
                            >
                              <span className={styles.addLabel}>Editar</span>
                            </Button>
                          )}
                          <ActionMenu
                            label={`Opciones de ${row.policy?.title ?? 'actividad'}`}
                            triggerClassName={styles.rowMenu}
                            items={
                              isWish
                                ? [
                                    { label: 'Organizar en mi semana', onSelect: () => onOrganizeRoutine(row.id, { dismissCatalog: true }) },
                                    { label: 'Editar', onSelect: () => onEditActivity(row.id) },
                                  ]
                                : [
                                    { label: 'Organizar en mi semana', onSelect: () => onOrganizeRoutine(row.id, { dismissCatalog: true }) },
                                    { label: 'Editar propiedades', onSelect: () => onEditActivity(row.id) },
                                  ]
                            }
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
          <div className={styles.listFade} aria-hidden="true" />
        </div>
      </div>
    </BottomSheet>
  );
}

function SessionSetupCard({
  item,
  status,
  onConfigure,
  onView,
}: {
  item: SessionItem;
  status: SetupStatus;
  onConfigure: () => void;
  onView: () => void;
}) {
  const statusCopy: Record<SetupStatus, string> = {
    configuring: 'Configurando ahora',
    pending: 'Pendiente de planificar',
    done: 'Planificación guardada',
    wish: 'Deseo',
  };
  const badgeClass =
    status === 'configuring'
      ? styles.setupBadgeConfiguring
      : status === 'pending'
        ? styles.setupBadgePending
        : status === 'done'
          ? styles.setupBadgeDone
          : styles.setupBadgeWish;

  return (
    <li
      className={`${styles.setupCard} ${status === 'configuring' ? styles.setupCardActive : ''} ${
        status === 'done' ? styles.setupCardDone : ''
      }`}
    >
      <span className={styles.setupStatusIcon} aria-hidden="true">
        {status === 'done' ? <Check size={14} strokeWidth={2.5} /> : <Circle size={10} fill="currentColor" />}
      </span>
      <div className={styles.setupCardBody}>
        <div className={styles.setupCardTop}>
          <strong className={styles.setupCardTitle}>{item.title}</strong>
          <span className={`${styles.setupBadge} ${badgeClass}`}>{statusCopy[status]}</span>
        </div>
        <p className={styles.setupCardMeta}>{item.planningSummary}</p>
        <div className={styles.setupCardActions}>
          {item.kind === 'incorporated' && status !== 'done' ? (
            <button type="button" className={styles.setupCardCta} onClick={onConfigure}>
              {status === 'configuring' ? 'Continuar planificación' : 'Planificar ahora'}
            </button>
          ) : null}
          <button type="button" className={styles.setupCardLink} onClick={onView}>
            {item.kind === 'wish' ? 'Ver deseo' : 'Ver en rutina'}
          </button>
        </div>
      </div>
    </li>
  );
}

function ActivityRowMain({
  title,
  meta,
  typeKey,
  catalogKey,
  accent,
}: {
  title: string;
  meta: string;
  typeKey: ActivityType;
  catalogKey: string | null;
  accent: string;
}) {
  return (
    <div className={styles.rowMain}>
      <span
        className={styles.iconWrap}
        style={{ background: `color-mix(in srgb, ${accent} 16%, transparent)`, color: accent }}
        aria-hidden="true"
      >
        <TypeMark type={typeKey} catalogKey={catalogKey ?? undefined} size={16} />
      </span>
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        <span className={styles.rowMeta}>{meta}</span>
      </span>
    </div>
  );
}