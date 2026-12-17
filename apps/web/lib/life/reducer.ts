import { activityFromSuggestion, reviewGroupForType, suggestionByKey } from '@/lib/life/catalog';
import { allocatedId, emptyState, type Activity, type ActivityType, type PrototypeState, type ReviewGroup, type Schedule, type WeekView } from '@/lib/life/model';
import { confirmationBlockers } from '@/lib/life/sufficiency';
import { analyzeWeek, overloadWarning } from '@/lib/life/time';

export type PrototypeAction =
  | { type: 'step'; step: number }
  | { type: 'intent'; key: string; incorporation: Activity['incorporation'] }
  | { type: 'sleepMode'; mode: 'clock' | 'duration' }
  | { type: 'custom'; name: string; activityType: ActivityType; incorporation?: Activity['incorporation'] }
  | { type: 'remove'; id: string }
  | { type: 'patch'; id: string; patch: Partial<Activity> }
  | { type: 'schedule'; id: string; schedule: Schedule }
  | { type: 'compatible'; a: string; b: string }
  | { type: 'skipGroup'; group: ReviewGroup }
  | { type: 'overload'; accepted: boolean }
  | { type: 'load'; state: PrototypeState }
  | { type: 'reset' }
  | { type: 'confirm' }
  | { type: 'view'; view: WeekView; day?: number };

function dirty(state: PrototypeState): Pick<PrototypeState, 'confirmed' | 'overloadAccepted'> {
  return { confirmed: false, overloadAccepted: false };
}

function mapActivity(state: PrototypeState, id: string, change: (activity: Activity) => Activity): PrototypeState {
  return {
    ...state,
    ...dirty(state),
    activities: state.activities.map((activity) => (activity.id === id ? change(activity) : activity)),
  };
}

export function prototypeReducer(state: PrototypeState, action: PrototypeAction): PrototypeState {
  switch (action.type) {
    case 'step':
      return { ...state, step: action.step, confirmed: action.step === 6 ? state.confirmed : false };
    case 'intent': {
      const suggestion = suggestionByKey(action.key);
      if (!suggestion) return state;
      const existing = state.activities.find((activity) => activity.catalogKey === action.key);
      if (existing && existing.incorporation === action.incorporation) {
        if (existing.configured) return state;
        return { ...state, ...dirty(state), activities: state.activities.filter((activity) => activity.id !== existing.id) };
      }
      if (existing) {
        return mapActivity(state, existing.id, (activity) => ({
          ...activityFromSuggestion(suggestion, activity.id, action.incorporation),
          name: activity.name,
        }));
      }
      const allocated = allocatedId(state);
      return {
        ...state,
        ...dirty(state),
        nextId: allocated.nextId,
        activities: [...state.activities, activityFromSuggestion(suggestion, allocated.id, action.incorporation)],
      };
    }
    case 'sleepMode': {
      let next = state;
      let rest = next.activities.find((activity) => activity.role === 'rest' && activity.incorporation === 'INCORPORATED');
      if (!rest) {
        next = prototypeReducer(state, { type: 'intent', key: 'sleep', incorporation: 'INCORPORATED' });
        rest = next.activities.find((activity) => activity.role === 'rest' && activity.incorporation === 'INCORPORATED');
      }
      if (!rest) return state;
      if (rest.configured) return next;
      const schedule =
        action.mode === 'clock'
          ? {
              kind: 'clock' as const,
              ranges: [{ id: `${rest.id}-r`, days: [1, 2, 3, 4, 5, 6, 7], start: '', end: '', spansNextDay: false }],
            }
          : { kind: 'duration' as const, days: [1, 2, 3, 4, 5, 6, 7], minutes: 0 };
      return mapActivity(next, rest.id, (activity) => ({ ...activity, schedule, configured: false }));
    }
    case 'custom': {
      const allocated = allocatedId(state);
      const activity: Activity = {
        id: allocated.id,
        catalogKey: null,
        name: action.name.trim() || 'Actividad',
        type: action.activityType,
        reviewGroup: reviewGroupForType(action.activityType),
        placement: action.activityType === 'work' || action.activityType === 'sleep' || action.activityType === 'transit' ? 'pillar' : 'flex',
        role: action.activityType === 'sleep' ? 'rest' : action.activityType === 'metric' ? 'metric' : 'life',
        commitment: 'DESIRED',
        tracking: 'NONE',
        incorporation: action.incorporation ?? 'INCORPORATED',
        schedule: { kind: 'unset' },
        exclusive: action.activityType !== 'metric',
        compatibleWith: [],
        territory: null,
        configured: false,
        existingActivityId: null,
      };
      return { ...state, ...dirty(state), nextId: allocated.nextId, activities: [...state.activities, activity] };
    }
    case 'remove':
      return {
        ...state,
        ...dirty(state),
        activities: state.activities
          .filter((activity) => activity.id !== action.id)
          .map((activity) => ({ ...activity, compatibleWith: activity.compatibleWith.filter((id) => id !== action.id) })),
      };
    case 'patch':
      return mapActivity(state, action.id, (activity) => ({ ...activity, ...action.patch, id: activity.id }));
    case 'schedule':
      return mapActivity(state, action.id, (activity) => ({ ...activity, schedule: action.schedule }));
    case 'compatible':
      return {
        ...state,
        ...dirty(state),
        activities: state.activities.map((activity) => {
          if (activity.id !== action.a && activity.id !== action.b) return activity;
          const other = activity.id === action.a ? action.b : action.a;
          const compatibleWith = activity.compatibleWith.includes(other)
            ? activity.compatibleWith
            : [...activity.compatibleWith, other];
          return { ...activity, compatibleWith };
        }),
      };
    case 'skipGroup': {
      if (action.group === 'rest_care') return state;
      const skippedGroups = state.skippedGroups.includes(action.group)
        ? state.skippedGroups.filter((group) => group !== action.group)
        : [...state.skippedGroups, action.group];
      return { ...state, skippedGroups };
    }
    case 'overload':
      return { ...state, overloadAccepted: action.accepted, confirmed: false };
    case 'load':
      return { ...emptyState(), ...action.state, overloadAccepted: action.state.overloadAccepted ?? false };
    case 'reset':
      return emptyState();
    case 'confirm': {
      const report = analyzeWeek(state.activities);
      if (confirmationBlockers(state.activities, report).length > 0) return state;
      if (overloadWarning(report) && !state.overloadAccepted) return state;
      return { ...state, confirmed: true, step: 6 };
    }
    case 'view':
      return { ...state, view: action.view, focusDay: action.day ?? state.focusDay };
    default:
      return state;
  }
}
