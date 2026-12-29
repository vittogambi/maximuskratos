import {
  GROUPS,
  SUGGESTIONS,
  TYPE_LABEL,
  foldSearch,
  suggestionByKey,
  suggestionMatchesQuery,
  suggestionSearchNames,
  type Suggestion,
} from '@/lib/life/catalog';
import type { Incorporation } from '@/lib/life/model';
import type { TemplateActivity } from '@/lib/life/life-types';
import { habitualPlanningSummary, pickTemplateActivity } from '@/features/week/editor/activity-intent';

export type AddActivityPersistResult =
  | {
      ok: true;
      activityId: string;
      title: string;
      incorporation: Incorporation;
      planningSummary: string;
    }
  | { ok: false; error: string };

export type AddActivityView = 'available' | 'mine';
export type AddActivitySort = 'name-asc' | 'name-desc' | 'category';

const collator = new Intl.Collator('es', { sensitivity: 'base' });

const CATALOG_BASE = SUGGESTIONS.filter((s) => s.type !== 'metric');

export const CATEGORY_FILTERS = [
  { id: 'ALL', label: 'Todas las categorías' },
  ...GROUPS.map((g) => ({ id: g, label: g })),
  { id: 'CUSTOM', label: 'Personalizadas' },
];

export function liveRoutineActivities(rows: TemplateActivity[]): TemplateActivity[] {
  return rows.filter((row) => !row.archivedAt);
}

export function catalogKeyTaken(rows: TemplateActivity[], catalogKey: string): TemplateActivity | null {
  return liveRoutineActivities(rows).find((row) => row.catalogKey === catalogKey) ?? null;
}

export function availableCatalogSuggestions(rows: TemplateActivity[]): Suggestion[] {
  const live = liveRoutineActivities(rows);
  const taken = new Set(live.map((row) => row.catalogKey).filter(Boolean) as string[]);
  return CATALOG_BASE.filter((item) => !taken.has(item.key));
}

export function routineMatchesQuery(row: TemplateActivity, query: string): boolean {
  const needle = query.trim();
  if (!needle) return true;
  const foldedNeedle = foldSearch(needle);
  const title = row.policy?.title ?? '';
  if (foldSearch(title).includes(foldedNeedle)) return true;
  const typeKey = row.policy?.typeKey ?? '';
  const typeLabel = TYPE_LABEL[typeKey as keyof typeof TYPE_LABEL] ?? typeKey;
  if (foldSearch(typeLabel).includes(foldedNeedle)) return true;
  const suggestion = row.catalogKey ? suggestionByKey(row.catalogKey) : undefined;
  if (suggestion && suggestionMatchesQuery(suggestion, needle)) return true;
  return false;
}

export function routineMatchesCategory(row: TemplateActivity, categoryId: string): boolean {
  if (categoryId === 'ALL') return true;
  if (categoryId === 'CUSTOM') return !row.catalogKey;
  const suggestion = row.catalogKey ? suggestionByKey(row.catalogKey) : null;
  if (suggestion) return suggestion.group === categoryId;
  return false;
}

export function catalogMatchesCategory(item: Suggestion, categoryId: string): boolean {
  if (categoryId === 'ALL') return true;
  if (categoryId === 'CUSTOM') return false;
  return item.group === categoryId;
}

function sortSuggestions(items: Suggestion[], sort: AddActivitySort): Suggestion[] {
  const next = [...items];
  next.sort((a, b) => {
    if (sort === 'category') {
      const g = collator.compare(a.group, b.group);
      if (g !== 0) return g;
      return collator.compare(a.name, b.name);
    }
    const cmp = collator.compare(a.name, b.name);
    return sort === 'name-desc' ? -cmp : cmp;
  });
  return next;
}

function sortRoutine(rows: TemplateActivity[], sort: AddActivitySort): TemplateActivity[] {
  const next = [...rows];
  next.sort((a, b) => {
    const nameA = a.policy?.title ?? '';
    const nameB = b.policy?.title ?? '';
    if (sort === 'category') {
      const catA = a.catalogKey ? (suggestionByKey(a.catalogKey)?.group ?? '') : '';
      const catB = b.catalogKey ? (suggestionByKey(b.catalogKey)?.group ?? '') : '';
      const g = collator.compare(catA, catB);
      if (g !== 0) return g;
      return collator.compare(nameA, nameB);
    }
    const cmp = collator.compare(nameA, nameB);
    return sort === 'name-desc' ? -cmp : cmp;
  });
  return next;
}

export function filterAvailableCatalog(
  rows: TemplateActivity[],
  query: string,
  categoryId: string,
  sort: AddActivitySort,
): Suggestion[] {
  const needle = query.trim();
  let items = availableCatalogSuggestions(rows);
  if (needle) items = items.filter((item) => suggestionMatchesQuery(item, needle));
  items = items.filter((item) => catalogMatchesCategory(item, categoryId));
  return sortSuggestions(items, sort);
}

export function filterRoutine(
  rows: TemplateActivity[],
  query: string,
  categoryId: string,
  sort: AddActivitySort,
): TemplateActivity[] {
  let items = liveRoutineActivities(rows);
  items = items.filter((row) => routineMatchesQuery(row, query));
  items = items.filter((row) => routineMatchesCategory(row, categoryId));
  return sortRoutine(items, sort);
}

export function exactCatalogMatch(query: string): Suggestion | null {
  const needle = query.trim();
  if (!needle) return null;
  const folded = foldSearch(needle);
  return CATALOG_BASE.find((item) => suggestionSearchNames(item).some((n) => foldSearch(n) === folded)) ?? null;
}

export function exactRoutineTitleMatch(rows: TemplateActivity[], query: string): TemplateActivity | null {
  const needle = query.trim();
  if (!needle) return null;
  const folded = foldSearch(needle);
  return liveRoutineActivities(rows).find((row) => foldSearch(row.policy?.title ?? '') === folded) ?? null;
}

export function parseCreatedActivityId(
  body: unknown,
  hints: { catalogKey?: string | null; title?: string },
): string | null {
  return pickTemplateActivity(body, hints)?.id ?? null;
}

export function persistResultFromCreateBody(
  body: unknown,
  hints: { catalogKey?: string | null; title: string; incorporation: Incorporation },
): AddActivityPersistResult {
  const row = pickTemplateActivity(body, hints);
  if (!row?.id) {
    return { ok: false, error: 'La actividad se guardó, pero no pudimos confirmar su identificador. Recarga e inténtalo de nuevo.' };
  }
  const policy = row.policy;
  const title = policy?.title ?? hints.title;
  const incorporation = policy?.incorporation ?? hints.incorporation;
  return {
    ok: true,
    activityId: row.id,
    title,
    incorporation,
    planningSummary: habitualPlanningSummary(policy),
  };
}

export function routineCategoryLabel(row: TemplateActivity): string {
  if (row.catalogKey) {
    return suggestionByKey(row.catalogKey)?.group ?? 'Personalizada';
  }
  const typeKey = row.policy?.typeKey ?? 'other';
  return TYPE_LABEL[typeKey as keyof typeof TYPE_LABEL] ?? 'Personalizada';
}