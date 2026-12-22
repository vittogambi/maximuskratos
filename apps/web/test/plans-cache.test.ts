import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPlansList, invalidatePlansListCache, peekPlansListCache } from '@/lib/plans-cache';
import * as journey from '@/lib/journey-api';

describe('fetchPlansList', () => {
  afterEach(() => {
    invalidatePlansListCache();
    vi.restoreAllMocks();
  });

  it('reuses cache within TTL for same user', async () => {
    const spy = vi.spyOn(journey, 'journeyPlans').mockResolvedValue([
      { id: 'p1', title: 'T', outcome: 'O', priorityNote: null, linkKind: null, valueRef: null, purposeRevisionId: null, status: 'ACTIVE', actions: [] },
    ]);
    const rows1 = await fetchPlansList('token-abc', { userId: 'u1' });
    const rows2 = await fetchPlansList('token-abc', { userId: 'u1' });
    expect(rows1).toEqual(rows2);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('misses cache when user changes', async () => {
    const spy = vi.spyOn(journey, 'journeyPlans').mockResolvedValue([
      { id: 'p1', title: 'T', outcome: 'O', priorityNote: null, linkKind: null, valueRef: null, purposeRevisionId: null, status: 'ACTIVE', actions: [] },
    ]);
    await fetchPlansList('token-abc', { userId: 'u1' });
    await fetchPlansList('token-abc', { userId: 'u2' });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('force bypasses cache', async () => {
    const spy = vi.spyOn(journey, 'journeyPlans').mockResolvedValue([
      { id: 'p1', title: 'T', outcome: 'O', priorityNote: null, linkKind: null, valueRef: null, purposeRevisionId: null, status: 'ACTIVE', actions: [] },
    ]);
    await fetchPlansList('token-abc', { userId: 'u1' });
    await fetchPlansList('token-abc', { userId: 'u1', force: true });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('does not cache without userId', async () => {
    const spy = vi.spyOn(journey, 'journeyPlans').mockResolvedValue([
      { id: 'p1', title: 'T', outcome: 'O', priorityNote: null, linkKind: null, valueRef: null, purposeRevisionId: null, status: 'ACTIVE', actions: [] },
    ]);
    await fetchPlansList('token-abc');
    await fetchPlansList('token-abc');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('does not peek an expired cache entry', async () => {
    vi.spyOn(journey, 'journeyPlans').mockResolvedValue([
      { id: 'p1', title: 'T', outcome: 'O', priorityNote: null, linkKind: null, valueRef: null, purposeRevisionId: null, status: 'ACTIVE', actions: [] },
    ]);
    await fetchPlansList('token-abc', { userId: 'u1' });
    expect(peekPlansListCache('u1')?.[0]?.id).toBe('p1');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 21_000);
    expect(peekPlansListCache('u1')).toBeNull();
  });

  it('clears cache on invalidatePlansListCache', async () => {
    const spy = vi.spyOn(journey, 'journeyPlans').mockResolvedValue([
      { id: 'p1', title: 'T', outcome: 'O', priorityNote: null, linkKind: null, valueRef: null, purposeRevisionId: null, status: 'ACTIVE', actions: [] },
    ]);
    await fetchPlansList('token-abc', { userId: 'u1' });
    invalidatePlansListCache();
    await fetchPlansList('token-abc', { userId: 'u1' });
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
