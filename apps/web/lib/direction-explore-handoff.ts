import type { DirectionExplorationDraft } from '@/lib/journey-api';
import { fetchDirectionExploration } from '@/lib/journey-api';

export type DirectionExploreHandoff = {
  statement: string;
  desiredChange?: string | null;
  trialWhat?: string;
  trialDiscover?: string;
  trialObserve?: string;
};

const KEY = 'mk-direction-explore-handoff';

export function writeDirectionExploreHandoff(payload: DirectionExploreHandoff): void {
  if (typeof window === 'undefined') return;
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
  };
}

/** Session handoff first; otherwise the accepted trial stored on the server draft. */
export async function resolveDirectionExploreHandoff(token: string): Promise<DirectionExploreHandoff | null> {
  const local = readDirectionExploreHandoff();
  if (local?.trialWhat?.trim() || local?.trialDiscover?.trim()) return local;
  try {
    const exp = await fetchDirectionExploration(token);
    return handoffFromExplorationDraft(exp.draft);
  } catch {
    return local;
  }
}
