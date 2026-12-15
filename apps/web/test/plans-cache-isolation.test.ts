import { describe, expect, it, vi } from 'vitest';
import type { PlanRow } from '@/lib/journey-api';

let resolveA: ((rows: PlanRow[]) => void) | null = null;
const mockJourneyPlans = vi.fn((token: string) => {
  if (token === 'token-a') {
    return new Promise<PlanRow[]>((resolve) => {
      resolveA = resolve;
    });
  }
  return Promise.resolve([{ id: 'plan-b', title: 'Plan de B' } as PlanRow]);
});

vi.mock('@/lib/journey-api', () => ({
  journeyPlans: (token: string) => mockJourneyPlans(token),
}));

import { fetchPlansList, invalidatePlansListCache } from '../lib/plans-cache';

describe('plans-cache in-flight isolation across logout/account switch (V11.4 B2)', () => {
  it('never repopulates cache with a late-resolving response from a logged-out account', async () => {
    invalidatePlansListCache();
    const inFlightA = fetchPlansList('token-a', { userId: 'user-a', force: true });

    // User A logs out while request A is still in flight
    invalidatePlansListCache();

    // User B logs in and fetches plans
    const rowsB = await fetchPlansList('token-b', { userId: 'user-b' });
    expect(rowsB.map((r) => r.id)).toEqual(['plan-b']);

    // Late response from User A arrives AFTER logout & switch to B
    resolveA?.([{ id: 'plan-a-secret', title: 'Secreto de A' } as PlanRow]);
    await inFlightA;

    // Subsequent cache read for User B still sees ONLY User B's plans (never poisoned by A)
    const rowsB2 = await fetchPlansList('token-b', { userId: 'user-b' });
    expect(rowsB2.map((r) => r.id)).toEqual(['plan-b']);
  });
});
