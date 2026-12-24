'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { clearLifeFlights } from '@/lib/life/life-client';
import { activityFromSuggestion, suggestionByKey } from '@/lib/life/catalog';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import type { Activity, Schedule } from '@/lib/life/model';
import {
  analyzeWeek,
  excessMinutes,
  formatMinutes,
  remainingMinutes,
  scheduleContribution,
  weekLoadMinutes,
} from '@/lib/life/time';
import { inventoryReady } from '@/lib/life/progression';
import { isDraftPayload, payloadToState } from '@/lib/life/draft-map';
import { type FlushResult } from '@/features/foundation/foundation-draft-saver';
import {
  foundationFetch,
  foundationUserMessage,
  saveStatusLabel,
  type FoundationSaveKind,
} from '@/features/foundation/foundation-client';
import {
  createFoundationIntegrationAdapter,
  prototypeStateToDraft,
} from '@/features/foundation/foundation-adapter';
import {
  applySchedule,
  askFromSaved,
  currentActivity,
  ensureSleep,
  freshDraft,
  initialAsk,
  displayNameForPick,
  lifeSuggestions,
  queueFromPicks,
  scheduleFromAsk,
  sleepActivity,
  suggestedClockAsk,
  visibleHabitualActivities,
  type Ask,
  type Draft,
  type Scene,
} from '@/lib/life/experience-model';
import {
  ActivityConfigureScene,
  ActivityPickScene,
  DoneScene,
  InsightScene,
  MapScene,
  ReviewScene,
  SleepClockScene,
  SleepFlexScene,
  SleepModeScene,
  WelcomeScene,
} from '@/features/foundation/FoundationScenes';
import { WeeklyTimeline } from '@/features/foundation/Visualizations';
import styles from '@/components/time/FoundationTokens.module.css';
import { DirectionalStage, MkMotionProvider } from '@/components/motion/MkMotion';

const RAIL_STAGES = ['Descanso', 'Actividades', 'Tiempos', 'Mapa', 'Comprensión'] as const;

const SCENE_ORDER: Record<Scene, number> = {
  welcome: 0,
  hours: 1,
  'sleep-mode': 1,
  'sleep-clock': 2,
  'sleep-flex': 2,
  pick: 3,
  activity: 4,
  map: 5,
  insight: 6,
  review: 7,
  done: 8,
  home: 9,
  day: 9,
  agenda: 9,
};

function sceneIndex(scene: Scene): number {
  if (scene === 'hours' || scene === 'sleep-mode' || scene === 'sleep-clock' || scene === 'sleep-flex') return 0;
  if (scene === 'pick') return 1;
  if (scene === 'activity') return 2;
  if (scene === 'map') return 3;
  return 4;
}

function timeProgress(draft: Draft): { index: number; total: number } {
  const life = draft.activities.filter((item) => item.incorporation === 'INCORPORATED' && item.role === 'life');
  const done = life.filter((item) => item.configured && !draft.queue.includes(item.id)).length;
  return { index: done + (draft.queue.length ? 1 : 0), total: Math.max(life.length, done + draft.queue.length) };
}

function needsModeStep(item: Activity): boolean {
  if (item.configured) return false;
  return item.type === 'work' || item.type === 'learning' || item.type === 'transit' || item.type === 'care';
}

export function FoundationV4App({
  onConfirmed,
  onContinue,
}: {
  token: string;
  onConfirmed: () => void;
  onContinue?: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => freshDraft());
  const [direction, setDirection] = useState<1 | -1>(1);
  const [ready, setReady] = useState(false);
  const [extras, setExtras] = useState<'off' | 'wish' | 'metric'>('off');
  const [query, setQuery] = useState('');
  const [sleepPreview, setSleepPreview] = useState<Schedule | null>(null);
  const [saveKind, setSaveKind] = useState<FoundationSaveKind>('loading');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [conflictRemote, setConflictRemote] = useState<{ revision: number; draft: Draft | null } | null>(null);

  const skipSave = useRef(true);
  const confirmKeyRef = useRef<string | null>(null);
  const confirmLockRef = useRef(false);
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;

  const adapterRef = useRef(
    createFoundationIntegrationAdapter(async ({ expectedRevision, payload }) =>
      foundationFetch('/life/foundation/draft', {
        method: 'PUT',
        body: JSON.stringify({ expectedRevision, payload }),
      }),
    ),
  );
  const adapter = adapterRef.current;

  const applyFlush = useCallback(
    async (result: FlushResult) => {
      if (result.ok) {
        setError(null);
        setSaveKind(adapter.saver.hasUnsaved ? 'pending' : 'saved');
        return result;
      }
      setSaveKind(result.kind);
      if (result.kind === 'conflict') {
        const latest = await foundationFetch('/life/foundation', { method: 'GET' });
        const remoteDraft = isDraftPayload(latest.body.payload)
          ? prototypeStateToDraft(payloadToState(latest.body.payload))
          : null;
        const remoteRev = Number(latest.body.revision ?? result.remoteRevision ?? adapter.saver.revision);
        setConflictRemote({ revision: remoteRev, draft: remoteDraft });
        setError(result.message);
        return result;
      }
      setError(result.message);
      return result;
    },
    [adapter],
  );

  const persist = useCallback(
    async (next: Draft) => {
      if (adapter.saver.sessionLocked) {
        setSaveKind('session');
        setError('Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.');
        return null;
      }
      setSaveKind('saving');
      const result = await adapter.saveDraft(next);
      return applyFlush(result);
    },
    [adapter, applyFlush],
  );

  useEffect(() => {
    let cancelled = false;
    void foundationFetch('/life/foundation', { method: 'GET' }).then((result) => {
      if (cancelled) return;
      if (result.status === 401) {
        adapter.saver.sessionLocked = true;
        const msg = foundationUserMessage(401, String(result.body.message ?? ''));
        setSaveKind(msg.kind);
        setError(msg.text);
        setReady(true);
        return;
      }
      if (result.status >= 400 || result.status === 0) {
        const msg = foundationUserMessage(result.status, String(result.body.message ?? ''));
        setSaveKind(msg.kind);
        setError(msg.text);
        setReady(true);
        return;
      }
      if (result.body.confirmed) {
        onConfirmedRef.current();
        return;
      }
      skipSave.current = true;
      const rev = Number(result.body.revision ?? 0);
      const hash = (result.body.planningHash as string | null) ?? null;
      if (isDraftPayload(result.body.payload) && result.body.payload.activities.length > 0) {
        const hydrated = adapter.hydrateFromRemote(rev, hash, result.body.payload);
        setDraft(hydrated);
      } else {
        const empty = freshDraft();
        adapter.saver.hydrate(rev, hash, {
          step: 0,
          view: 'day',
          focusDay: 1,
          activities: [],
          skippedGroups: [],
          confirmed: false,
          overloadAccepted: false,
          nextId: 1,
        });
        setDraft(empty);
      }
      setReady(true);
      setSaveKind('saved');
    });
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  useEffect(() => {
    if (!ready || draft.confirmed || draft.scene === 'done') return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (conflictRemote) return;
    if (draft.activities.length === 0) return;
    void persist(draft);
  }, [draft, ready, persist, conflictRemote]);

  const report = useMemo(() => analyzeWeek(draft.activities), [draft.activities]);
  const load = weekLoadMinutes(report);
  const undescribed = remainingMinutes(report);
  const excess = excessMinutes(report);
  const activity = currentActivity(draft);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const sync = () => {
      const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      root.style.setProperty('--mk-keyboard-inset', `${covered >= 120 ? Math.round(covered) : 0}px`);
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      root.style.removeProperty('--mk-keyboard-inset');
    };
  }, []);

  const stepKey = `${draft.scene}-${activity?.id ?? ''}-${draft.modeStep ? 'm' : 'd'}`;

  const resetScrollForNewStep = useCallback(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.requestAnimationFrame(() => {
      const heading = document.querySelector<HTMLElement>('main[data-screen] h1');
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    });
  }, []);

  type NavSnapshot = {
    scene: Scene;
    queue: string[];
    modeStep: boolean;
    resume: Scene | null;
    ask: Ask | null;
  };
  const navHistoryRef = useRef<NavSnapshot[]>([]);

  function pushNavHistory(current: Draft) {
    const snap: NavSnapshot = {
      scene: current.scene,
      queue: [...current.queue],
      modeStep: current.modeStep,
      resume: current.resume,
      ask: current.ask,
    };
    const last = navHistoryRef.current[navHistoryRef.current.length - 1];
    if (
      last &&
      last.scene === snap.scene &&
      last.queue[0] === snap.queue[0] &&
      last.modeStep === snap.modeStep &&
      last.resume === snap.resume
    ) {
      return;
    }
    navHistoryRef.current = [...navHistoryRef.current.slice(-24), snap];
  }

  function popNavHistory(fallbackScene: Scene) {
    setDirection(-1);
    setSleepFocusRangeId(null);
    setDraft((current) => {
      const stack = navHistoryRef.current;
      const prev = stack.length > 0 ? stack[stack.length - 1] : null;
      if (prev) {
        navHistoryRef.current = stack.slice(0, -1);
        const restoredTarget = prev.queue[0]
          ? current.activities.find((item) => item.id === prev.queue[0])
          : undefined;
        return {
          ...current,
          scene: prev.scene,
          queue: prev.queue,
          modeStep: prev.modeStep,
          resume: prev.resume,
          ask:
            prev.scene === 'activity' && restoredTarget
              ? (askFromSaved(restoredTarget) ?? prev.ask ?? initialAsk(restoredTarget))
              : prev.ask,
          editorId: null,
        };
      }
      return {
        ...current,
        scene: fallbackScene,
        resume: null,
        modeStep: false,
        editorId: null,
      };
    });
  }

  const pendingSchedule = activity && draft.ask && !draft.modeStep ? scheduleFromAsk(draft.ask) : null;

  const previewActivities = useMemo(() => {
    if (draft.scene === 'activity' && activity && pendingSchedule) {
      return draft.activities.map((item) => (item.id === activity.id ? applySchedule(item, pendingSchedule) : item));
    }
    if (draft.scene === 'sleep-clock' && sleepPreview) {
      const base = ensureSleep(draft);
      return base.activities.map((item) => (item.role === 'rest' ? applySchedule(item, sleepPreview) : item));
    }
    if (draft.scene === 'sleep-flex') {
      const base = ensureSleep(draft);
      const flexSchedule: Schedule = { kind: 'weekly_hours', minutes: Math.max(60, draft.sleepFlexMinutes) * 7 };
      return base.activities.map((item) => (item.role === 'rest' ? applySchedule(item, flexSchedule) : item));
    }
    return draft.activities;
  }, [draft, activity, pendingSchedule, sleepPreview]);

  const previewReport = useMemo(() => analyzeWeek(previewActivities), [previewActivities]);

  function patch(partial: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function go(scene: Scene, options?: { recordHistory?: boolean }) {
    setDraft((current) => {
      const nextDir = (SCENE_ORDER[scene] ?? 0) >= (SCENE_ORDER[current.scene] ?? 0) ? 1 : -1;
      setDirection(nextDir);
      if (options?.recordHistory ?? nextDir === 1) {
        pushNavHistory(current);
      }
      return { ...current, scene, editorId: null };
    });
  }

  function saveSleepSchedule(schedule: Schedule) {
    setDirection(1);
    setDraft((current) => {
      pushNavHistory(current);
      const base = ensureSleep(current);
      const rest = base.activities.find((item) => item.role === 'rest');
      if (!rest) return base;
      const activities = base.activities.map((item) => (item.id === rest.id ? applySchedule(item, schedule) : item));
      return {
        ...base,
        sleepMode: schedule.kind === 'clock' ? 'clock' : 'flex',
        scene: base.resume ?? 'pick',
        resume: null,
        activities,
      };
    });
  }

  function saveSleepFlex() {
    setDirection(1);
    setDraft((current) => {
      pushNavHistory(current);
      const base = ensureSleep(current);
      const rest = base.activities.find((item) => item.role === 'rest');
      if (!rest) return base;
      const schedule: Schedule = { kind: 'weekly_hours', minutes: Math.max(60, base.sleepFlexMinutes) * 7 };
      const activities = base.activities.map((item) => (item.id === rest.id ? applySchedule(item, schedule) : item));
      return {
        ...base,
        sleepMode: 'flex',
        scene: base.resume ?? 'pick',
        resume: null,
        activities,
      };
    });
  }

  function toggleFrequent(key: string) {
    setDraft((current) => {
      const found = current.activities.find((item) => item.catalogKey === key && item.incorporation === 'INCORPORATED');
      if (found) {
        return { ...current, activities: current.activities.filter((item) => item.id !== found.id) };
      }
      const suggestion = suggestionByKey(key);
      if (!suggestion) return current;
      const created = activityFromSuggestion(suggestion, `act-${current.nextId}`, 'INCORPORATED');
      return { ...current, activities: [...current.activities, created], nextId: current.nextId + 1 };
    });
  }

  function removeActivityById(id: string) {
    setDraft((current) => ({
      ...current,
      activities: current.activities.filter((item) => item.id !== id),
      queue: current.queue.filter((item) => item !== id),
    }));
  }

  function addCustom(name: string) {
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    const needle = trimmed.toLowerCase();
    const match = lifeSuggestions().find((item) => {
      const label = displayNameForPick(item.key, item.name).toLowerCase();
      return item.name.toLowerCase() === needle || label === needle;
    });
    if (match) {
      toggleFrequent(match.key);
      setQuery('');
      return;
    }
    setDraft((current) => {
      const created: Activity = {
        id: `act-${current.nextId}`,
        catalogKey: null,
        name: trimmed,
        type: 'other',
        reviewGroup: 'transit_other',
        placement: 'flex',
        role: 'life',
        commitment: 'DESIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        schedule: { kind: 'unset' },
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: false,
        existingActivityId: null,
      };
      return { ...current, activities: [...current.activities, created], nextId: current.nextId + 1 };
    });
    setQuery('');
  }

  function addWish(name: string, catalogKey: string | null = null) {
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    setDraft((current) => {
      const exists = current.activities.some(
        (item) => item.incorporation === 'ASPIRATIONAL' && item.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (exists) return current;
      const suggestion = catalogKey ? suggestionByKey(catalogKey) : null;
      const created: Activity = suggestion
        ? activityFromSuggestion(suggestion, `wish-${current.nextId}`, 'ASPIRATIONAL')
        : {
            id: `wish-${current.nextId}`,
            catalogKey: null,
            name: trimmed,
            type: 'other',
            reviewGroup: 'transit_other',
            placement: 'flex',
            role: 'life',
            commitment: 'DESIRED',
            tracking: 'NONE',
            incorporation: 'ASPIRATIONAL',
            schedule: { kind: 'unset' },
            exclusive: false,
            compatibleWith: [],
            territory: null,
            configured: true,
            existingActivityId: null,
          };
      return { ...current, activities: [...current.activities, created], nextId: current.nextId + 1 };
    });
  }

  function removeWish(id: string) {
    setDraft((current) => ({
      ...current,
      activities: current.activities.filter((item) => item.id !== id),
    }));
  }

  function toggleMetric(key: string) {
    setDraft((current) => {
      const existing = current.activities.find((item) => item.role === 'metric' && item.catalogKey === key);
      if (existing) {
        return { ...current, activities: current.activities.filter((item) => item.id !== existing.id) };
      }
      const suggestion = suggestionByKey(key);
      if (!suggestion) return current;
      const created = activityFromSuggestion(suggestion, `metric-${current.nextId}`, 'INCORPORATED');
      return { ...current, activities: [...current.activities, created], nextId: current.nextId + 1 };
    });
  }

  function allowTogether(a: string, b: string) {
    setError(null);
    setDraft((current) => ({
      ...current,
      activities: current.activities.map((item) => {
        if (item.id !== a && item.id !== b) return item;
        const other = item.id === a ? b : a;
        if (item.compatibleWith.includes(other)) return item;
        return { ...item, compatibleWith: [...item.compatibleWith, other] };
      }),
    }));
  }

  function commitTogether(a: string, b: string) {
    setDirection(1);
    setError(null);
    setDraft((current) => {
      const target = currentActivity(current);
      if (!target || !current.ask) return current;
      const schedule = scheduleFromAsk(current.ask);
      if (!schedule) return current;
      const activities = current.activities.map((item) => {
        const base = item.id === target.id ? applySchedule(item, schedule) : item;
        if (base.id !== a && base.id !== b) return base;
        const other = base.id === a ? b : a;
        if (base.compatibleWith.includes(other)) return base;
        return { ...base, compatibleWith: [...base.compatibleWith, other] };
      });
      const rest = current.queue.slice(1);
      if (current.resume) {
        return { ...current, activities, queue: [], ask: null, modeStep: false, scene: current.resume, resume: null };
      }
      const next = activities.find((item) => item.id === rest[0]);
      return {
        ...current,
        activities,
        queue: rest,
        scene: next ? 'activity' : 'map',
        ask: next ? (askFromSaved(next) ?? initialAsk(next)) : null,
        modeStep: Boolean(next && needsModeStep(next)),
      };
    });
  }

  function applyWorkPause(workActivityId: string, splitRanges: import('@/lib/life/model').ClockRange[]) {
    setDirection(1);
    setDraft((current) => {
      const target = currentActivity(current);
      const currentSched = current.ask ? scheduleFromAsk(current.ask) : null;
      const activities = current.activities.map((item) => {
        if (item.id === workActivityId) {
          return applySchedule(item, { kind: 'clock', ranges: splitRanges });
        }
        if (target && item.id === target.id && currentSched && target.id !== workActivityId) {
          return applySchedule(item, currentSched);
        }
        return item;
      });
      const rest = current.queue.slice(1);
      if (current.resume) {
        return { ...current, activities, queue: [], ask: null, modeStep: false, scene: current.resume, resume: null };
      }
      const next = activities.find((item) => item.id === rest[0]);
      return {
        ...current,
        activities,
        queue: rest,
        scene: next ? 'activity' : 'map',
        ask: next ? (askFromSaved(next) ?? initialAsk(next)) : null,
        modeStep: Boolean(next && needsModeStep(next)),
      };
    });
  }

  function startTimes() {
    setDirection(1);
    setDraft((current) => {
      pushNavHistory(current);
      const queue = queueFromPicks(current.activities);
      const first = current.activities.find((item) => item.id === queue[0]);
      return {
        ...current,
        scene: queue.length ? 'activity' : 'map',
        queue,
        ask: first ? (askFromSaved(first) ?? initialAsk(first)) : null,
        modeStep: Boolean(first && needsModeStep(first)),
      };
    });
  }

  function jumpToActivity(id: string) {
    setDirection(1);
    setDraft((current) => {
      const target = current.activities.find((item) => item.id === id);
      if (!target) return current;
      pushNavHistory(current);
      const rest = current.queue.filter((item) => item !== id);
      return {
        ...current,
        scene: 'activity',
        queue: [id, ...rest],
        ask: askFromSaved(target) ?? initialAsk(target),
        modeStep: false,
      };
    });
  }

  function commitAsk() {
    setDirection(1);
    setDraft((current) => {
      const target = currentActivity(current);
      if (!target || !current.ask) return current;
      const schedule = scheduleFromAsk(current.ask);
      if (!schedule) return current;
      const activities = current.activities.map((item) => (item.id === target.id ? applySchedule(item, schedule) : item));
      if (current.resume) {
        return { ...current, activities, queue: [], ask: null, modeStep: false, scene: current.resume, resume: null };
      }
      pushNavHistory({ ...current, activities });
      const rest = current.queue.slice(1);
      const next = activities.find((item) => item.id === rest[0]);
      return {
        ...current,
        activities,
        queue: rest,
        scene: next ? 'activity' : 'map',
        ask: next ? (askFromSaved(next) ?? initialAsk(next)) : null,
        modeStep: Boolean(next && needsModeStep(next)),
      };
    });
  }

  function commitUnquantified() {
    setDirection(1);
    setDraft((current) => {
      const target = currentActivity(current);
      if (!target) return current;
      const activities = current.activities.map((item) =>
        item.id === target.id ? applySchedule(item, { kind: 'unquantified' }) : item,
      );
      if (current.resume) {
        return { ...current, activities, queue: [], ask: null, modeStep: false, scene: current.resume, resume: null };
      }
      pushNavHistory({ ...current, activities });
      const rest = current.queue.slice(1);
      const next = activities.find((item) => item.id === rest[0]);
      return {
        ...current,
        activities,
        queue: rest,
        scene: next ? 'activity' : 'map',
        ask: next ? (askFromSaved(next) ?? initialAsk(next)) : null,
        modeStep: Boolean(next && needsModeStep(next)),
      };
    });
  }

  const [sleepFocusRangeId, setSleepFocusRangeId] = useState<string | null>(null);

  function editActivity(id: string, resume: Scene, rangeId?: string | null) {
    setDirection(1);
    setSleepFocusRangeId(rangeId ?? null);
    setDraft((current) => {
      const item = current.activities.find((row) => row.id === id);
      if (!item) return current;
      pushNavHistory(current);
      if (item.role === 'rest') {
        return {
          ...current,
          resume,
          scene: item.schedule.kind === 'weekly_hours' ? 'sleep-flex' : 'sleep-clock',
        };
      }
      return {
        ...current,
        resume,
        queue: [item.id],
        ask: askFromSaved(item) ?? initialAsk(item),
        modeStep: false,
        scene: 'activity',
      };
    });
  }

  async function confirmRoutine() {
    if (confirming || confirmLockRef.current) return;
    confirmLockRef.current = true;
    setConfirming(true);
    setError(null);
    try {
      const saved = await persist(draft);
      if (!saved || !saved.ok) {
        return;
      }
      if (!confirmKeyRef.current) {
        confirmKeyRef.current = `f-v4-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      }
      const res = await foundationFetch('/life/foundation/confirm', {
        method: 'POST',
        body: JSON.stringify({
          commandKey: confirmKeyRef.current,
          expectedRevision: adapter.saver.revision,
        }),
      });
      if (res.status >= 400 || res.status === 0) {
        const msg = foundationUserMessage(res.status, String(res.body.message ?? ''));
        setError(msg.text);
        setSaveKind(msg.kind);
        return;
      }
      clearLifeFlights();
      setDirection(1);
      setDraft((current) => ({ ...current, confirmed: true, scene: 'done' }));
    } catch {
      setError('No pudimos confirmar tu rutina. Revisa tu conexión e inténtalo de nuevo.');
      setSaveKind('error');
    } finally {
      confirmLockRef.current = false;
      setConfirming(false);
    }
  }

  const rest = sleepActivity(draft);
  const restPart = rest ? scheduleContribution(rest) : { reserved: 0, estimated: 0 };
  const restHoursText = restPart.reserved + restPart.estimated > 0 ? formatMinutes(restPart.reserved + restPart.estimated) : null;
  const others = draft.activities.filter((item) => item.role === 'life' && item.incorporation === 'INCORPORATED');
  const wishes = draft.activities.filter((item) => item.role === 'life' && item.incorporation === 'ASPIRATIONAL');
  const metrics = draft.activities.filter((item) => item.role === 'metric');
  const selected = new Set(others.map((item) => item.catalogKey).filter((item): item is string => Boolean(item)));
  const canPick = inventoryReady(draft.activities);

  const hasLocalProposal = weekLoadMinutes(previewReport) !== weekLoadMinutes(report);
  const rawSaveLabel = saveStatusLabel(saveKind, adapter.saver.hasUnsaved && saveKind === 'saved');
  const headerSave =
    draft.confirmed
      ? 'Rutina confirmada'
      : saveKind === 'saved'
        ? hasLocalProposal
          ? 'Cambios por aplicar'
          : 'Borrador guardado'
        : saveKind === 'saving'
          ? 'Guardando borrador…'
          : rawSaveLabel;
  const isWelcome = draft.scene === 'welcome';
  const isWide = isWelcome || draft.scene === 'map' || draft.scene === 'insight';
  const showRail = !isWelcome && draft.scene !== 'done';
  const showContextPanel =
    draft.scene === 'sleep-clock' ||
    draft.scene === 'sleep-flex' ||
    draft.scene === 'pick' ||
    draft.scene === 'activity';
  const activeStageIndex = sceneIndex(draft.scene);
  const progress = timeProgress(draft);

  if (!ready) {
    return (
      <main
        data-ready="0"
        data-mk-surface="member"
        aria-busy="true"
        aria-live="polite"
        className={styles.page}
        style={{ display: 'grid', placeItems: 'center' }}
      >
        <div className={styles.loadingCard}>
          <span className="auth-spinner" aria-hidden="true" />
          <p className={styles.note} style={{ margin: 0 }}>Preparando tu rutina…</p>
        </div>
      </main>
    );
  }

  return (
    <MkMotionProvider>
      <div className={styles.page} data-ready="1" data-mk-surface="member" data-save={saveKind}>
        <div className={styles.saveStatusBar}>
          <span className={styles.savePill} role="status" aria-live="polite" data-state={saveKind}>
            <span
              className={styles.saveDot}
              data-saving={saveKind === 'saving' || confirming ? '1' : '0'}
              style={{
                background:
                  saveKind === 'error' || saveKind === 'conflict'
                    ? 'var(--color-error, #e87979)'
                    : saveKind === 'saving' || confirming
                      ? 'var(--mk-gold, #d9b87b)'
                      : 'var(--color-success, #80c5a5)',
              }}
              aria-hidden="true"
            />
            <span>{confirming ? 'Confirmando tu rutina…' : headerSave}</span>
            {saveKind === 'error' && !confirming ? (
              <button
                type="button"
                className={styles.inlineToggleBtn}
                style={{ marginLeft: '6px', minHeight: '28px', padding: '0 8px' }}
                onClick={() => void persist(draft)}
              >
                Reintentar
              </button>
            ) : null}
          </span>
        </div>

        {error && !conflictRemote && !(draft.scene === 'review' && error.includes('horarios que coinciden')) ? (
          <div style={{ maxWidth: 680, margin: '8px auto 0', padding: '0 16px' }}>
            <div className={styles.alertBox} role="alert">
              <span>{error}</span>
            </div>
          </div>
        ) : null}

        <div
          className={[
            styles.frame,
            !showRail ? styles.frameWelcome : !showContextPanel ? styles.frameWideMain : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {showRail ? (
            <aside className={styles.rail} aria-label="Etapas de Fundación">
              <div className={styles.brandLockup}>
                <img src="/brand/mk-shield.png" alt="" width={24} height={26} />
                <span className={styles.brandWordmark}>Maximus Kratos</span>
              </div>
              <ol className={styles.railList}>
                {RAIL_STAGES.map((label, idx) => {
                  const done = idx < activeStageIndex;
                  const current = idx === activeStageIndex;
                  return (
                    <li
                      key={label}
                      className={styles.railItem}
                      data-state={current ? 'current' : done ? 'done' : undefined}
                    >
                      <span className={styles.railNum}>
                        {done ? <Check size={12} aria-hidden="true" /> : idx + 1}
                      </span>
                      <span>{label}</span>
                    </li>
                  );
                })}
              </ol>
            </aside>
          ) : null}

          <main className={styles.main} data-screen={draft.scene}>
            <DirectionalStage stageKey={stepKey} direction={direction} onSceneEnter={resetScrollForNewStep}>
              {draft.scene === 'welcome' ? <WelcomeScene onStart={() => go('sleep-mode')} /> : null}

              {draft.scene === 'hours' || draft.scene === 'sleep-mode' ? (
                <SleepModeScene
                  mode={draft.activities.some((a) => a.role === 'rest' && a.configured) ? draft.sleepMode : null}
                  onSelectMode={(sleepMode) => {
                    setDirection(1);
                    setDraft((current) => {
                      pushNavHistory(current);
                      return { ...current, sleepMode, scene: sleepMode === 'clock' ? 'sleep-clock' : 'sleep-flex' };
                    });
                  }}
                  onUnquantified={() => saveSleepSchedule({ kind: 'unquantified' })}
                  onBack={() => popNavHistory('welcome')}
                />
              ) : null}

              {draft.scene === 'sleep-clock' ? (
                <SleepClockScene
                  draft={draft}
                  before={report}
                  after={previewReport}
                  initialEditRangeId={sleepFocusRangeId}
                  onBack={() => popNavHistory(draft.resume ?? 'sleep-mode')}
                  onSwitchFlex={() => {
                    setDirection(1);
                    patch({ sleepMode: 'flex', scene: 'sleep-flex' });
                  }}
                  onSave={(sched) => { setSleepFocusRangeId(null); saveSleepSchedule(sched); }}
                  onPreview={setSleepPreview}
                />
              ) : null}

              {draft.scene === 'sleep-flex' ? (
                <SleepFlexScene
                  minutesPerDay={draft.sleepFlexMinutes}
                  before={report}
                  after={previewReport}
                  onMinutes={(sleepFlexMinutes) =>
                    patch({ sleepFlexMinutes, sleepHours: Math.round(sleepFlexMinutes / 60) })
                  }
                  onBack={() => popNavHistory(draft.resume ?? 'sleep-mode')}
                  onSwitchClock={() => {
                    setDirection(1);
                    patch({ sleepMode: 'clock', scene: 'sleep-clock' });
                  }}
                  onSave={saveSleepFlex}
                />
              ) : null}

              {draft.scene === 'pick' ? (
                <ActivityPickScene
                  selected={selected}
                  count={others.length}
                  query={query}
                  extras={extras}
                  canContinue={canPick && Boolean(rest)}
                  restHours={restHoursText ?? ''}
                  chosen={others}
                  wishes={wishes}
                  metrics={metrics}
                  onQuery={setQuery}
                  onToggle={toggleFrequent}
                  onRemoveById={removeActivityById}
                  onCustom={() => addCustom(query)}
                  onRename={(id, name) =>
                    setDraft((current) => ({
                      ...current,
                      activities: current.activities.map((item) => (item.id === id ? { ...item, name } : item)),
                    }))
                  }
                  onAddWish={addWish}
                  onRemoveWish={removeWish}
                  onToggleMetric={toggleMetric}
                  onExtras={setExtras}
                  onBack={() => popNavHistory(draft.sleepMode === 'clock' ? 'sleep-clock' : 'sleep-flex')}
                  onNext={startTimes}
                />
              ) : null}

              {draft.scene === 'activity' && activity && draft.ask ? (
                <ActivityConfigureScene
                  activity={activity}
                  allLife={others}
                  ask={draft.ask}
                  modeStep={draft.modeStep}
                  resume={draft.resume}
                  index={progress.index}
                  total={progress.total}
                  before={report}
                  after={previewReport}
                  onJump={jumpToActivity}
                  onAsk={(ask) => patch({ ask })}
                  onMode={(ask) => {
                    setDirection(1);
                    patch({ ask, modeStep: false });
                  }}
                  onDefineClockSchedule={() => {
                    setDirection(1);
                    setDraft((current) => {
                      const target = currentActivity(current);
                      if (!target) return current;
                      pushNavHistory(current);
                      return {
                        ...current,
                        ask: suggestedClockAsk(target, current.ask),
                        modeStep: false,
                      };
                    });
                  }}
                  onChangeMode={() => {
                    setDirection(1);
                    setDraft((current) => {
                      pushNavHistory(current);
                      return { ...current, modeStep: true };
                    });
                  }}
                  onUnquantified={commitUnquantified}
                  onApplyWorkPause={applyWorkPause}
                  onAllowTogether={allowTogether}
                  onCommitTogether={commitTogether}
                  onBack={() => {
                    if (draft.resume) {
                      popNavHistory(draft.resume);
                      return;
                    }
                    popNavHistory('pick');
                  }}
                  onNext={commitAsk}
                />
              ) : null}

              {draft.scene === 'map' ? (
                <MapScene
                  draft={draft}
                  onEdit={(id, rangeId) => editActivity(id, 'map', rangeId)}
                  onBack={() => popNavHistory('pick')}
                  onNext={() => go('insight')}
                />
              ) : null}

              {draft.scene === 'insight' ? (
                <InsightScene
                  draft={draft}
                  report={report}
                  load={load}
                  undescribed={undescribed}
                  excess={excess}
                  onAccept={(overloadAccepted) => patch({ overloadAccepted })}
                  onEdit={(id) => editActivity(id, 'insight')}
                  onAllowTogether={allowTogether}
                  onBack={() => popNavHistory('map')}
                  onNext={() => go('review')}
                />
              ) : null}

              {draft.scene === 'review' ? (
                <ReviewScene
                  draft={draft}
                  excess={excess}
                  confirming={confirming}
                  confirmError={error && !conflictRemote ? error : null}
                  onEdit={(id, rangeId) => {
                    setError(null);
                    editActivity(id, 'review', rangeId);
                  }}
                  onAccept={(overloadAccepted) => patch({ overloadAccepted })}
                  onAllowTogether={(a, b) => {
                    setError(null);
                    setDraft((current) => ({
                      ...current,
                      activities: current.activities.map((item) => {
                        if (item.id !== a && item.id !== b) return item;
                        const other = item.id === a ? b : a;
                        if (item.compatibleWith.includes(other)) return item;
                        return { ...item, compatibleWith: [...item.compatibleWith, other] };
                      }),
                    }));
                  }}
                  onBack={() => popNavHistory('insight')}
                  onNext={() => void confirmRoutine()}
                />
              ) : null}

              {draft.scene === 'done' ? (
                <DoneScene
                  count={visibleHabitualActivities(draft.activities).length}
                  loadMinutes={load}
                  flexibleMinutes={report.estimatedMinutes}
                  activities={draft.activities}
                  onNext={() => onConfirmed()}
                />
              ) : null}
            </DirectionalStage>
          </main>

          {showContextPanel ? (
            <aside className={styles.context} aria-label="Semana en construcción">
              <WeeklyTimeline activities={previewActivities} compact />
            </aside>
          ) : null}
        </div>

        <BottomSheet
          open={conflictRemote !== null}
          title="Tu rutina cambió en otra sesión"
          onOpenChange={(open) => {
            if (!open) setConflictRemote(null);
          }}
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <p className={styles.note}>
              Otra pestaña guardó cambios más recientes. Elige si cargar la versión guardada o mantener tu edición actual.
            </p>
            <Button
              variant="primary"
              block
              onClick={() => {
                if (!conflictRemote) return;
                if (conflictRemote.draft) {
                  skipSave.current = true;
                  setDraft(conflictRemote.draft);
                }
                adapter.saver.revision = conflictRemote.revision;
                setConflictRemote(null);
                setError(null);
                setSaveKind('saved');
              }}
            >
              Cargar la versión guardada
            </Button>
            <Button
              variant="secondary"
              block
              onClick={() => {
                if (!conflictRemote) return;
                adapter.saver.revision = conflictRemote.revision;
                setConflictRemote(null);
                setError(null);
                void persist(draft);
              }}
            >
              Seguir con lo mío
            </Button>
          </div>
        </BottomSheet>
      </div>
    </MkMotionProvider>
  );
}
