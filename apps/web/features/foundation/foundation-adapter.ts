/**
 * Decoupled integration adapter bridging V3.2 presentation state (`Draft`)
 * with the real `/fundacion` persistence contract (`PrototypeState`, `DraftPayload`, `FoundationDraftSaver`).
 *
 * Intentionally NOT wired as the default `/fundacion` route until human acceptance.
 * Preserves existing drafts (including wishes, metrics and skippedGroups) without migration or data loss.
 */
import { payloadToState, stateToPayload, type DraftPayload } from '@/lib/life/draft-map';
import {
  FoundationDraftSaver,
  type FlushResult,
  type PersistTransport,
} from '@/features/foundation/foundation-draft-saver';
import { emptyState, type PrototypeState, type ReviewGroup } from '@/lib/life/model';
import {
  askFromSaved,
  freshDraft,
  initialAsk,
  queueFromPicks,
  type Draft,
  type Scene,
} from '@/lib/life/experience-model';

export function sceneToStep(scene: Scene): number {
  if (scene === 'welcome') return 0;
  if (scene === 'hours' || scene === 'sleep-mode' || scene === 'sleep-clock' || scene === 'sleep-flex' || scene === 'pick') {
    return 1;
  }
  if (scene === 'activity') return 2;
  if (scene === 'map') return 3;
  if (scene === 'insight') return 4;
  return 5;
}

export function stepToScene(state: PrototypeState): Scene {
  const rest = state.activities.find((item) => item.role === 'rest' && item.incorporation === 'INCORPORATED');
  const restConfigured = Boolean(rest?.configured && rest.schedule.kind !== 'unset');
  const lifeConfigured = state.activities.filter(
    (item) => item.role === 'life' && item.incorporation === 'INCORPORATED' && item.configured,
  );
  if (state.step <= 0 && !restConfigured && state.activities.length === 0) return 'welcome';
  if (state.step <= 1) return restConfigured ? 'pick' : 'sleep-mode';
  if (state.step === 2) return 'activity';
  if (state.step === 3) return 'map';
  if (state.step === 4) return 'insight';
  if (state.step >= 5 && restConfigured && lifeConfigured.length >= 2) return 'review';
  return restConfigured ? 'pick' : 'sleep-mode';
}

export function draftToPrototypeState(
  draft: Draft,
  preserved?: { skippedGroups?: ReviewGroup[]; view?: PrototypeState['view'] },
): PrototypeState {
  return {
    ...emptyState(),
    step: sceneToStep(draft.scene),
    activities: structuredClone(draft.activities),
    skippedGroups: preserved?.skippedGroups ? [...preserved.skippedGroups] : [],
    confirmed: draft.confirmed,
    overloadAccepted: draft.overloadAccepted,
    nextId: draft.nextId,
    view: preserved?.view ?? 'day',
    focusDay: draft.focusDay >= 1 && draft.focusDay <= 7 ? draft.focusDay : 1,
  };
}

export function prototypeStateToDraft(state: PrototypeState): Draft {
  const base = freshDraft();
  const rest = state.activities.find((item) => item.role === 'rest' && item.incorporation === 'INCORPORATED');
  let sleepMode: 'clock' | 'flex' = base.sleepMode;
  let sleepStart = base.sleepStart;
  let sleepEnd = base.sleepEnd;
  let sleepDays = [...base.sleepDays];
  let sleepFlexMinutes = base.sleepFlexMinutes;

  if (rest?.schedule.kind === 'weekly_hours' && rest.schedule.minutes > 0) {
    sleepMode = 'flex';
    sleepFlexMinutes = Math.max(60, Math.round(rest.schedule.minutes / 7));
  } else if (rest?.schedule.kind === 'clock' && rest.schedule.ranges[0]) {
    sleepMode = 'clock';
    sleepStart = rest.schedule.ranges[0].start || sleepStart;
    sleepEnd = rest.schedule.ranges[0].end || sleepEnd;
    sleepDays = rest.schedule.ranges[0].days.length ? [...rest.schedule.ranges[0].days] : sleepDays;
  }

  const queue = queueFromPicks(state.activities);
  const firstPending =
    state.activities.find((item) => queue.includes(item.id) && !item.configured) ??
    state.activities.find((item) => item.id === queue[0]);

  return {
    ...base,
    scene: stepToScene(state),
    activities: structuredClone(state.activities),
    nextId: Math.max(state.nextId, state.activities.length + 1),
    queue,
    sleepMode,
    sleepStart,
    sleepEnd,
    sleepDays,
    sleepHours: Math.round(sleepFlexMinutes / 60),
    sleepFlexMinutes,
    ask: firstPending ? (askFromSaved(firstPending) ?? initialAsk(firstPending)) : null,
    modeStep: false,
    focusDay: state.focusDay >= 1 && state.focusDay <= 7 ? state.focusDay : 1,
    overloadAccepted: state.overloadAccepted,
    confirmed: state.confirmed,
    habitual: state.confirmed ? structuredClone(state.activities) : null,
  };
}

export type IntegrationAdapter = {
  readonly saver: FoundationDraftSaver;
  hydrateFromRemote: (revision: number, planningHash: string | null, payload: DraftPayload) => Draft;
  saveDraft: (draft: Draft) => Promise<FlushResult>;
  canConfirm: (draft: Draft) => boolean;
  toPayload: (draft: Draft) => DraftPayload;
};

export function createFoundationIntegrationAdapter(transport: PersistTransport): IntegrationAdapter {
  const saver = new FoundationDraftSaver(transport, stateToPayload);
  let preservedSkipped: ReviewGroup[] = [];
  let preservedView: PrototypeState['view'] = 'day';

  return {
    saver,
    hydrateFromRemote(revision, planningHash, payload) {
      const state = payloadToState(payload);
      preservedSkipped = [...state.skippedGroups];
      preservedView = state.view;
      saver.hydrate(revision, planningHash, state);
      return prototypeStateToDraft(state);
    },
    saveDraft(draft) {
      const state = draftToPrototypeState(draft, { skippedGroups: preservedSkipped, view: preservedView });
      return saver.enqueueAndFlush(state);
    },
    canConfirm(draft) {
      const state = draftToPrototypeState(draft, { skippedGroups: preservedSkipped, view: preservedView });
      return saver.canConfirm(state);
    },
    toPayload(draft) {
      const state = draftToPrototypeState(draft, { skippedGroups: preservedSkipped, view: preservedView });
      return stateToPayload(state, saver.planningHash);
    },
  };
}
