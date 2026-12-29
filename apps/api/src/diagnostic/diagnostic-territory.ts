import { territoryForSourceRef } from '../instrumentos/territory-catalog';
import { TERRITORIES, type Territory } from '../instrumentos/glossary';

export function parseTerritoryParam(raw: string): Territory {
  const upper = raw.trim().toUpperCase();
  if (!(TERRITORIES as readonly string[]).includes(upper)) {
    throw new Error('UNKNOWN_TERRITORY');
  }
  return upper as Territory;
}

export function moduleMatchesTerritory(
  questions: { sourceRef: string | null }[],
  territory: Territory,
): boolean {
  return questions.some((question) => question.sourceRef != null && territoryForSourceRef(question.sourceRef) === territory);
}

/** Presentation only. Null when the module has no catalogued territory or mixes more than one. */
export function uniqueTerritoryForQuestions(questions: { sourceRef: string | null }[]): Territory | null {
  const mapped = new Set<Territory>();
  for (const question of questions) {
    if (!question.sourceRef) continue;
    const territory = territoryForSourceRef(question.sourceRef);
    if (territory) mapped.add(territory);
  }
  return mapped.size === 1 ? [...mapped][0]! : null;
}

export function questionMatchesTerritory(sourceRef: string | null, territory: Territory | null): boolean {
  if (!territory || !sourceRef) return true;
  const mapped = territoryForSourceRef(sourceRef);
  return mapped === territory;
}

export function readFocusTerritory(metadata: unknown): Territory | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const raw = (metadata as Record<string, unknown>).focusTerritory;
  if (typeof raw !== 'string') return null;
  try {
    return parseTerritoryParam(raw);
  } catch {
    return null;
  }
}

export function withoutFocusTerritory(metadata: unknown): Record<string, unknown> {
  const base = metadata && typeof metadata === 'object' ? { ...(metadata as Record<string, unknown>) } : {};
  delete base.focusTerritory;
  return base;
}

export function withFocusTerritory(metadata: unknown, territory: Territory): Record<string, unknown> {
  const base = metadata && typeof metadata === 'object' ? { ...(metadata as Record<string, unknown>) } : {};
  return { ...base, focusTerritory: territory };
}

/** Slugs of the personal depth questionnaire (formulario e-per-*), not territorial audit. */
export function isPersonalDepthModuleSlug(slug: string): boolean {
  return slug.startsWith('e-per-');
}

export function readPersonalDepthScope(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== 'object') return false;
  return (metadata as Record<string, unknown>).personalDepthScope === true;
}

export function withPersonalDepthScope(metadata: unknown): Record<string, unknown> {
  const base = metadata && typeof metadata === 'object' ? { ...(metadata as Record<string, unknown>) } : {};
  return { ...base, personalDepthScope: true };
}

export function withoutPersonalDepthScope(metadata: unknown): Record<string, unknown> {
  const base = metadata && typeof metadata === 'object' ? { ...(metadata as Record<string, unknown>) } : {};
  delete base.personalDepthScope;
  return base;
}

export function progressForPersonalDepth<T extends { module: { slug: string } }>(progress: T[]): T[] {
  return progress.filter((entry) => isPersonalDepthModuleSlug(entry.module.slug));
}

export type ScopedQuestion = { id: string; sourceRef: string | null };

export type PlayableProgress<T extends ScopedQuestion = ScopedQuestion> = {
  status: string;
  outroSeen: boolean;
  module: { questions: T[] };
};

/** Questions of one territory. A missing sourceRef belongs to no territory. */
export function questionsInScope<T extends ScopedQuestion>(questions: T[], territory: Territory | null): T[] {
  if (!territory) return questions;
  return questions.filter((question) => question.sourceRef != null && territoryForSourceRef(question.sourceRef) === territory);
}

/** Modules the player may count in this pass. Territory and personal depth never use the full catalog. */
export function modulesInPlayerScope<T extends { slug: string; questions: { sourceRef: string | null }[] }>(
  modules: T[],
  territory: Territory | null,
  personalDepth = false,
): T[] {
  if (territory) return modules.filter((module) => moduleMatchesTerritory(module.questions, territory));
  if (personalDepth) return modules.filter((module) => isPersonalDepthModuleSlug(module.slug));
  return modules;
}

/** Position of a module inside the current pass, not the 31-module catalog unless that is the pass. */
export function modulePositionInScope(
  modules: { slug: string; questions: { sourceRef: string | null }[] }[],
  slug: string,
  territory: Territory | null,
  personalDepth = false,
): { order: number; total: number } {
  const scoped = modulesInPlayerScope(modules, territory, personalDepth);
  const index = scoped.findIndex((module) => module.slug === slug);
  return {
    order: index >= 0 ? index + 1 : 1,
    total: Math.max(scoped.length, 1),
  };
}

/** A module is finished only when every question is settled, not a territory subset. */
export function moduleFullySettled(questions: { id: string }[], settledIds: ReadonlySet<string>): boolean {
  return questions.length > 0 && questions.every((question) => settledIds.has(question.id));
}

/**
 * Next module the player may open.
 * Skips LOCKED modules and modules whose in-scope questions are already settled.
 * A fully settled module still opens when its outro has not been seen.
 * A territory subset being settled does not count as the module outro.
 */
export function selectPlayable<T extends PlayableProgress>(
  progress: T[],
  settledIds: ReadonlySet<string>,
  territory: Territory | null,
): T | null {
  for (const row of progress) {
    if (row.status === 'LOCKED') continue;
    const scope = questionsInScope(row.module.questions, territory);
    if (scope.some((question) => !settledIds.has(question.id))) return row;
    if (!row.outroSeen && moduleFullySettled(row.module.questions, settledIds)) return row;
  }
  return null;
}

/** True when every question mapped to the territory is settled. Other questions in a shared module do not count. */
export function territoryQuestionsSettled<T extends PlayableProgress>(
  progress: T[],
  settledIds: ReadonlySet<string>,
  territory: Territory,
): boolean {
  const questions = progress
    .filter((row) => moduleMatchesTerritory(row.module.questions, territory))
    .flatMap((row) => questionsInScope(row.module.questions, territory));
  return questions.length > 0 && questions.every((question) => settledIds.has(question.id));
}
