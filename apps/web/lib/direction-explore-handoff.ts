import type { DirectionExplorationDraft } from '@/lib/journey-api';
import { fetchDirectionExploration } from '@/lib/journey-api';

export type HandoffSourceKind = 'DIRECTION' | 'PURPOSE' | 'IKIGAI' | 'REFLECTION' | 'TERRITORY';
export type HandoffDestination = 'DIRECTION' | 'DESIGN';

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
  formatVersion?: 2;
  userId?: string | null;
  destination?: HandoffDestination | null;
  sessionId?: string | null;
  hypothesisId?: string | null;
  createdAt?: string;
  expiresAt?: string;
  consumed?: boolean;
};

const KEY = 'mk-direction-explore-handoff';
const DISMISSED_KEY = 'mk-direction-explore-handoff-dismissed';
const ACCOUNT_KEY = 'mk-session-account';
const FORMAT_VERSION = 2;
const TTL_MS = 2 * 60 * 60 * 1000;

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function currentHandoffAccountId(): string | null {
  const store = storage();
  if (!store) return null;
  try {
    const id = store.getItem(ACCOUNT_KEY);
    return id && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

function parseHandoff(raw: string | null): DirectionExploreHandoff | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DirectionExploreHandoff;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function isExpired(handoff: DirectionExploreHandoff): boolean {
  if (!handoff.expiresAt) return false;
  const at = Date.parse(handoff.expiresAt);
  return Number.isFinite(at) && Date.now() > at;
}

function accountMatches(handoff: DirectionExploreHandoff): boolean {
  if (!handoff.userId) return true;
  const current = currentHandoffAccountId();
  return Boolean(current && current === handoff.userId);
}

function destinationMatches(handoff: DirectionExploreHandoff, destination?: HandoffDestination): boolean {
  if (!destination) return true;
  if (!handoff.destination) return destination === 'DESIGN';
  return handoff.destination === destination;
}

function usable(handoff: DirectionExploreHandoff | null, destination?: HandoffDestination): DirectionExploreHandoff | null {
  if (!handoff) return null;
  if (handoff.consumed) return null;
  if (isExpired(handoff)) return null;
  if (!accountMatches(handoff)) return null;
  if (!destinationMatches(handoff, destination)) return null;
  return handoff;
}

export function writeDirectionExploreHandoff(
  payload: DirectionExploreHandoff,
  destination?: HandoffDestination,
): boolean {
  const store = storage();
  if (!store) return false;
  const now = Date.now();
  const userId = payload.userId ?? currentHandoffAccountId();
  const next: DirectionExploreHandoff = {
    ...payload,
    formatVersion: FORMAT_VERSION,
    userId,
    destination: destination ?? payload.destination ?? 'DESIGN',
    createdAt: payload.createdAt ?? new Date(now).toISOString(),
    expiresAt: payload.expiresAt ?? new Date(now + TTL_MS).toISOString(),
    consumed: false,
  };
  try {
    store.removeItem(DISMISSED_KEY);
    store.setItem(KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function readDirectionExploreHandoff(destination?: HandoffDestination): DirectionExploreHandoff | null {
  const store = storage();
  if (!store) return null;
  try {
    return usable(parseHandoff(store.getItem(KEY)), destination);
  } catch {
    return null;
  }
}

export function consumeDirectionExploreHandoff(destination?: HandoffDestination): DirectionExploreHandoff | null {
  const current = readDirectionExploreHandoff(destination);
  if (!current) return null;
  const store = storage();
  if (!store) return current;
  try {
    store.setItem(KEY, JSON.stringify({ ...current, consumed: true }));
  } catch {
    /* keep in-memory result even if persistence fails */
  }
  return current;
}

export function clearDirectionExploreHandoff(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Explicitly dismisses the current provenance handoff so Back / step changes do not re-inject stale context. */
export function dismissDirectionExploreHandoff(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(KEY);
    store.setItem(DISMISSED_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function isDirectionExploreHandoffDismissed(): boolean {
  const store = storage();
  if (!store) return false;
  try {
    return store.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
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
    destination: 'DESIGN',
  };
}

/** Session handoff first; otherwise the accepted trial stored on the server draft (unless user dismissed). */
export async function resolveDirectionExploreHandoff(
  token: string,
  destination: HandoffDestination = 'DESIGN',
): Promise<DirectionExploreHandoff | null> {
  if (isDirectionExploreHandoffDismissed()) return null;
  const local = readDirectionExploreHandoff(destination);
  if (local?.trialWhat?.trim() || local?.trialDiscover?.trim() || local?.sourceExcerpt?.trim() || local?.statement?.trim()) {
    return local;
  }
  if (destination !== 'DESIGN') return local;
  try {
    const exp = await fetchDirectionExploration(token);
    return handoffFromExplorationDraft(exp.draft);
  } catch {
    return local;
  }
}
