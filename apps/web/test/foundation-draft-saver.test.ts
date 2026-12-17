import { describe, expect, it } from 'vitest';
import { stateToPayload } from '../app/prototipos/vida/draft-map';
import { FoundationDraftSaver } from '../app/prototipos/vida/foundation-draft-saver';
import { emptyState, type PrototypeState } from '../app/prototipos/vida/v4/model';

function sample(times: number): PrototypeState {
  const state = emptyState();
  return {
    ...state,
    activities: [
      {
        id: 'recover',
        catalogKey: 'recover',
        name: 'Recuperación',
        type: 'sleep',
        reviewGroup: 'rest_care',
        placement: 'flex',
        role: 'life',
        commitment: 'DESIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
        schedule: {
          kind: 'weekly_count',
          times,
          minutesEach: 300,
          daysAllowed: [],
          moment: null,
          anchors: [],
        },
      },
    ],
  };
}

describe('FoundationDraftSaver', () => {
  it('does not requeue a 400 and ignores a late 400 after a newer edit', async () => {
    let release400: (value: { status: number; body: Record<string, unknown> }) => void = () => undefined;
    const first = new Promise<{ status: number; body: Record<string, unknown> }>((resolve) => {
      release400 = resolve;
    });
    let saw32: () => void = () => undefined;
    const started32 = new Promise<void>((resolve) => {
      saw32 = resolve;
    });
    const calls: number[] = [];
    const saver = new FoundationDraftSaver(async ({ payload }) => {
      const times = (payload.activities[0]?.schedule as { times?: number }).times;
      calls.push(times ?? -1);
      if (times === 32) {
        saw32();
        return first;
      }
      return { status: 200, body: { revision: calls.length, planningHash: 'h' } };
    }, stateToPayload);

    const p32 = saver.enqueueAndFlush(sample(32));
    await started32;
    const p3 = saver.enqueueAndFlush(sample(3));
    release400({
      status: 400,
      body: {
        code: 'SCHEDULE_SHAPE',
        message: 'Puedes elegir entre 1 y 21 veces por semana.',
        details: { activityId: 'recover', field: 'times', value: 32 },
      },
    });
    await p32;
    const recent = await p3;
    expect(recent.ok).toBe(true);
    expect(saver.canConfirm(sample(3))).toBe(true);
    expect(calls.filter((times) => times === 32)).toEqual([32]);
    expect(calls.at(-1)).toBe(3);
    expect(saver.error).toBeNull();
  });

  it('blocks confirm while a rejected edit is the current version', async () => {
    const saver = new FoundationDraftSaver(async () => {
      return {
        status: 400,
        body: { code: 'SCHEDULE_SHAPE', message: 'Puedes elegir entre 1 y 21 veces por semana.', details: { field: 'times', value: 32 } },
      };
    }, stateToPayload);
    const result = await saver.enqueueAndFlush(sample(32));
    expect(result.ok).toBe(false);
    expect(saver.canConfirm(sample(32))).toBe(false);
    expect(saver.error?.status).toBe(400);
  });

  it('does not treat a 409 as confirmation material', async () => {
    const saver = new FoundationDraftSaver(async () => {
      return { status: 409, body: { code: 'CONFLICT_REVISION', message: 'Ese borrador cambió en otra sesión.' } };
    }, stateToPayload);
    saver.hydrate(4, 'hash', sample(3));
    const result = await saver.enqueueAndFlush(sample(3));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.kind).toBe('conflict');
    expect(saver.canConfirm(sample(3))).toBe(false);
    expect(saver.revision).toBe(4);
  });

  it('keeps the accepted revision until the person explicitly reapplies the rejected edit', async () => {
    const calls: number[] = [];
    const saver = new FoundationDraftSaver(async ({ expectedRevision }) => {
      calls.push(expectedRevision);
      if (expectedRevision === 1) {
        return { status: 409, body: { code: 'CONFLICT_REVISION', revision: 2, message: 'Ese borrador cambió en otra sesión.' } };
      }
      return { status: 200, body: { revision: expectedRevision + 1, planningHash: 'h' } };
    }, stateToPayload);
    saver.hydrate(1, 'h', sample(1));
    const rejected = await saver.enqueueAndFlush(sample(3));
    expect(rejected.ok).toBe(false);
    expect(saver.revision).toBe(1);
    expect(saver.pending).toBeNull();
    const again = await saver.flush();
    expect(again.ok).toBe(false);
    expect(calls).toEqual([1]);
    saver.adoptRevision(2);
    const kept = await saver.enqueueAndFlush(sample(3));
    expect(kept.ok).toBe(true);
    expect(calls).toEqual([1, 2]);
  });
});
