import type { DeclaredResponseItem, DeclaredResponseModule } from '@/lib/api';

function normalizeQuery(query: string): string {
  return query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function fold(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function itemMatchesQuery(item: DeclaredResponseItem, query: string): boolean {
  if (!query) return true;
  if (fold(item.promptEs).includes(query)) return true;
  if (item.freeText && fold(item.freeText).includes(query)) return true;
  if (item.selectedLabels.some((label) => fold(label).includes(query))) return true;
  if (item.selectedValues.some((value) => fold(value).includes(query))) return true;
  return false;
}

export function filterDeclaredModules(
  modules: DeclaredResponseModule[],
  rawQuery: string,
): DeclaredResponseModule[] {
  const query = normalizeQuery(rawQuery);
  if (!query) return modules;

  return modules
    .map((module) => {
      const titleMatch = fold(module.moduleTitle).includes(query);
      const items = module.items.filter((item) => titleMatch || itemMatchesQuery(item, query));
      if (titleMatch && items.length === 0) return { ...module, items: module.items };
      return { ...module, items };
    })
    .filter((module) => module.items.length > 0);
}

export function countDeclaredAnswers(modules: DeclaredResponseModule[]): number {
  return modules.reduce((sum, module) => sum + module.items.length, 0);
}