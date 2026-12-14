import { describe, expect, it, vi } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '../app/prototipos/vida/v4/catalog';
import {
  createFoundationIntegrationAdapter,
  draftToPrototypeState,
  prototypeStateToDraft,
} from '../app/prototipos/experiencia/foundation-adapter';
import { freshDraft } from '../app/prototipos/experiencia/experience-model';
import { v2Habitual } from '../app/prototipos/experiencia/prototype-life';

describe('V3.2 Foundation integration adapter (decoupled from sessionStorage)', () => {
  it('roundtrips V3.2 Draft <-> PrototypeState <-> DraftPayload preserving wishes, metrics and skippedGroups', () => {
    const wish = activityFromSuggestion(suggestionByKey('read')!, 'wish-1', 'ASPIRATIONAL');
    const metric = activityFromSuggestion(suggestionByKey('water')!, 'metric-1', 'INCORPORATED');
    const draft = {
      ...freshDraft(),
      scene: 'review' as const,
      activities: [...v2Habitual(), wish, metric],
      overloadAccepted: false,
      focusDay: 3,
    };

    const transport = vi.fn(async () => ({
      status: 200,
      body: { revision: 2, planningHash: 'hash-v2' },
    }));
    const adapter = createFoundationIntegrationAdapter(transport);
    const payload = adapter.toPayload(draft);
    expect(payload.step).toBe(5);
    expect(payload.metrics).toHaveLength(1);
    expect(payload.activities.some((a) => a.incorporation === 'ASPIRATIONAL')).toBe(true);

    const hydrated = adapter.hydrateFromRemote(2, 'hash-v2', {
      ...payload,
      skippedGroups: ['relations'],
    });
    expect(hydrated.scene).toBe('review');
    expect(hydrated.sleepMode).toBe('clock');
    expect(hydrated.sleepStart).toBe('23:00');
    expect(hydrated.sleepEnd).toBe('07:00');
    expect(hydrated.activities.some((a) => a.role === 'metric')).toBe(true);
    expect(hydrated.activities.some((a) => a.incorporation === 'ASPIRATIONAL')).toBe(true);

    const repacked = adapter.toPayload(hydrated);
    expect(repacked.skippedGroups).toEqual(['relations']);
  });

  it('tracks revision, blocks confirmation while unsaved/conflicted, and surfaces 409 conflicts safely', async () => {
    const draft = { ...freshDraft(), scene: 'insight' as const, activities: v2Habitual() };
    const transport = vi
      .fn()
      .mockResolvedValueOnce({ status: 200, body: { revision: 1, planningHash: 'h1' } })
      .mockResolvedValueOnce({
        status: 409,
        body: { revision: 3, payload: { step: 4, activities: [], metrics: [], skippedGroups: [] } },
      });

    const adapter = createFoundationIntegrationAdapter(transport);
    expect(adapter.canConfirm(draft)).toBe(false);

    const first = await adapter.saveDraft(draft);
    expect(first.ok).toBe(true);
    expect(adapter.canConfirm(draft)).toBe(true);

    const modified = {
      ...draft,
      activities: draft.activities.map((a) =>
        a.id === 'piano' ? { ...a, schedule: { kind: 'weekly_hours' as const, minutes: 360 } } : a,
      ),
    };
    expect(adapter.canConfirm(modified)).toBe(false);

    const conflict = await adapter.saveDraft(modified);
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) {
      expect(conflict.kind).toBe('conflict');
      expect(conflict.remoteRevision).toBe(3);
    }
    expect(adapter.canConfirm(modified)).toBe(false);
  });

  it('hydrates flexible sleep schedule back into sleepMode=flex without losing minutes', () => {
    const base = { ...freshDraft(), scene: 'pick' as const, activities: v2Habitual() };
    base.activities[0] = {
      ...base.activities[0],
      schedule: { kind: 'weekly_hours', minutes: 450 * 7 },
    };
    const protoState = draftToPrototypeState(base);
    const back = prototypeStateToDraft(protoState);
    expect(back.sleepMode).toBe('flex');
    expect(back.sleepFlexMinutes).toBe(450);
  });
});
