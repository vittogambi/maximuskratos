import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchAuthedMock = vi.fn();
vi.mock('@/lib/api', () => ({
  fetchAuthed: (...args: unknown[]) => fetchAuthedMock(...args),
}));

import {
  clearLifeFlights,
  getLifeSessionGeneration,
  getLifeShared,
  postLife,
  setLifeSessionScope,
} from '@/lib/life/life-client';
import { peekWeekSection, writeWeekSection, clearMemberSectionCache } from '@/lib/member-section-cache';
import type { SnapshotResponse, TemplateResponse } from '@/lib/life/life-types';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('life-client account & session generation isolation (F07)', () => {
  beforeEach(() => {
    fetchAuthedMock.mockReset();
    setLifeSessionScope(null);
    clearLifeFlights();
  });

  it('deduplicates concurrent reads for the same account and generation', async () => {
    const d = deferred<Response>();
    fetchAuthedMock.mockReturnValue(d.promise);

    setLifeSessionScope('user-a');
    const p1 = getLifeShared('token-a', '/life/snapshot', 'user-a');
    const p2 = getLifeShared('token-a', '/life/snapshot', 'user-a');

    expect(fetchAuthedMock).toHaveBeenCalledTimes(1);
    d.resolve(new Response(JSON.stringify({ mode: 'ABSENT', weekStart: '2026-12-07' }), { status: 200 }));

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.status).toBe(200);
    expect(r1.stale).toBeUndefined();
    expect(r2.body).toEqual(r1.body);
  });

  it('marks late responses from a previous account as stale and opens a fresh request for the new account', async () => {
    const dA = deferred<Response>();
    const dB = deferred<Response>();
    fetchAuthedMock.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);

    setLifeSessionScope('user-a');
    const pA = getLifeShared('token-a', '/life/snapshot', 'user-a');

    // Account switches before user-a request finishes
    const genBefore = getLifeSessionGeneration();
    setLifeSessionScope('user-b');
    expect(getLifeSessionGeneration()).toBeGreaterThan(genBefore);

    const pB = getLifeShared('token-b', '/life/snapshot', 'user-b');
    expect(fetchAuthedMock).toHaveBeenCalledTimes(2);

    dB.resolve(new Response(JSON.stringify({ owner: 'B' }), { status: 200 }));
    dA.resolve(new Response(JSON.stringify({ owner: 'A' }), { status: 200 }));

    const [resA, resB] = await Promise.all([pA, pB]);
    expect(resA.stale).toBe(true);
    expect(resB.stale).toBeUndefined();
    expect(resB.body).toEqual({ owner: 'B' });
  });

  it('invalidates in-flight reads on clearLifeFlights (e.g. foundation confirm)', async () => {
    const d1 = deferred<Response>();
    const d2 = deferred<Response>();
    fetchAuthedMock.mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);

    setLifeSessionScope('user-a');
    const p1 = getLifeShared('token-a', '/life/snapshot', 'user-a');
    clearLifeFlights();
    const p2 = getLifeShared('token-a', '/life/snapshot', 'user-a');

    expect(fetchAuthedMock).toHaveBeenCalledTimes(2);
    d1.resolve(new Response(JSON.stringify({ mode: 'PRE_CONFIRM' }), { status: 403 }));
    d2.resolve(new Response(JSON.stringify({ mode: 'ABSENT' }), { status: 200 }));

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.stale).toBe(true);
    expect(r2.stale).toBeUndefined();
    expect(r2.status).toBe(200);
  });

  it('invalidates member section cache after a successful life write', async () => {
    writeWeekSection({
      userId: 'user-a',
      template: { today: '2026-12-22' } as unknown as TemplateResponse,
      snapshot: { mode: 'REALIZED' } as unknown as SnapshotResponse,
    });
    expect(peekWeekSection('user-a')).not.toBeNull();
    fetchAuthedMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const result = await postLife('token-a', '/life/activity-logs', { title: 'Caminar' });
    expect(result.status).toBe(200);
    expect(peekWeekSection('user-a')).toBeNull();
    clearMemberSectionCache();
  });
});
