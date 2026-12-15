import type { DirectionExplorationDraft } from '@/lib/journey-api';
import { fetchDirectionExploration } from '@/lib/journey-api';

export type HandoffSourceKind = 'DIRECTION' | 'PURPOSE' | 'IKIGAI' | 'REFLECTION' | 'TERRITORY';

export type PlanOriginRef = {
  kind: 'DIRECTION' | 'PURPOSE_COMPONENT' | 'IKIGAI_SESSION' | 'DAILY_REFLECTION';
  sourceId: string;
  versionId?: string | null;
};

export type DirectionExploreHandoff = {
  statement: string;
  desiredChange?: string | null;
  trialWhat?: string;
  trialDiscover?: string;
  trialObserve?: string;
  sourceKind?: HandoffSourceKind;
  sourceLabel?: string;
  sourceHref?: string;
  sourceExcerpt?: string;
  origin?: PlanOriginRef | null;
};

const KEY = 'mk-direction-explore-handoff';
const DISMISSED_KEY = 'mk-direction-explore-handoff-dismissed';

export function writeDirectionExploreHandoff(payload: DirectionExploreHandoff): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(DISMISSED_KEY);
  window.sessionStorage.setItem(KEY, JSON.stringify(payload));
}

export function readDirectionExploreHandoff(): DirectionExploreHandoff | null {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) || 'null') as DirectionExploreHandoff | null;
  } catch {
    return null;
  }
}

export function clearDirectionExploreHandoff(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(KEY);
}

/** Explicitly dismisses the current provenance handoff so Back / step changes do not re-inject stale context. */
export function dismissDirectionExploreHandoff(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(KEY);
  window.sessionStorage.setItem(DISMISSED_KEY, '1');
}

export function isDirectionExploreHandoffDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  return window.sessionStorage.getItem(DISMISSED_KEY) === '1';
}

export function handoffFromExplorationDraft(draft: DirectionExplorationDraft): DirectionExploreHandoff | null {
  const trialWhat = draft.trialAccepted?.trim() || draft.trialWhat?.trim();
  const trialDiscover = draft.questionAccepted?.trim();
  if (!trialWhat && !trialDiscover) return null;
  return {
    statement: '',
    desiredChange: trialDiscover || null,
    trialWhat: trialWhat || undefined,
    trialDiscover: trialDiscover || undefined,
    trialObserve: draft.observeAccepted?.trim() || draft.trialObserve?.trim() || undefined,
    sourceKind: 'DIRECTION',
    sourceLabel: 'Exploración de dirección',
    sourceHref: '/proposito',
    sourceExcerpt: trialWhat || trialDiscover || undefined,
  };
}

/** Session handoff first; otherwise the accepted trial stored on the server draft (unless user dismissed). */
export async function resolveDirectionExploreHandoff(token: string): Promise<DirectionExploreHandoff | null> {
  if (isDirectionExploreHandoffDismissed()) return null;
  const local = readDirectionExploreHandoff();
  if (local?.trialWhat?.trim() || local?.trialDiscover?.trim() || local?.sourceExcerpt?.trim() || local?.statement?.trim()) {
    return local;
  }
  try {
    const exp = await fetchDirectionExploration(token);
    return handoffFromExplorationDraft(exp.draft);
  } catch {
    return local;
  }
}
