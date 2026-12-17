'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { activityFromSuggestion, suggestionByKey } from '@/app/prototipos/vida/v4/catalog';
import type { Activity, Schedule } from '@/app/prototipos/vida/v4/model';
import {
  analyzeWeek,
  excessMinutes,
  formatMinutes,
  remainingMinutes,
  scheduleContribution,
  weekLoadMinutes,
} from '@/app/prototipos/vida/v4/time';
import { inventoryReady } from '@/app/prototipos/vida/v4/progression';
import { santiagoToday, weekdayFromIso } from '@/lib/life-week';
import { DailySurface } from './DailySurface';
import { confirmLife, prepareWeek, applySessionOp, v2Habitual, clockRange, incorporated } from './prototype-life';
import {
  STORAGE_KEY,
  applySchedule,
  askFromSaved,
  currentActivity,
  ensureSleep,
  freshDraft,
  initialAsk,
  lifeSuggestions,
  queueFromPicks,
  scheduleFromAsk,
  sleepActivity,
  type Draft,
  type Scene,
} from './experience-model';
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
} from './components/FoundationScenes';
import { WeeklyTimeBudget, WeeklyTimeline } from './components/Visualizations';
import { DirectionalStage, MkMotionProvider } from '@/components/motion/MkMotion';
import styles from './components/FoundationTokens.module.css';

/* Aligned 1:1 with mobile 5-stage progress (1 de 5 .. 5 de 5) */
const RAIL_STAGES = [
  'Descanso',
  'Actividades',
  'Tiempos',
  'Mapa',
  'Comprensión',
] as const;

function validSceneParam(value: string | null): Scene | null {
  const allowed: Scene[] = [
    'welcome',
    'sleep-mode',
    'sleep-clock',
    'sleep-flex',
    'pick',
    'activity',
    'map',
    'insight',
    'review',
    'done',
    'home',
    'day',
    'agenda',
  ];
  return value && allowed.includes(value as Scene) ? (value as Scene) : null;
}

function twentyActivitiesFixture(): Activity[] {
  const rest = incorporated('sleep', 'sleep', {
    kind: 'clock',
    ranges: [clockRange('sleep', [1, 2, 3, 4, 5, 6, 7], '23:00', '07:00')],
  });
  const base = lifeSuggestions()
    .slice(0, 19)
    .map((item, idx) => {
      const created = activityFromSuggestion(item, `act-${idx + 2}`, 'INCORPORATED');
      if (idx < 5) {
        return applySchedule(created, { kind: 'weekly_hours', minutes: 120 });
      }
      return created;
    });
  return [rest, ...base];
}

function loadDraft(): Draft {
  if (typeof window === 'undefined') return freshDraft();
  const params = new URLSearchParams(window.location.search);
  const fixture = params.get('fixture');

  if (fixture === 'twenty') {
    const acts = twentyActivitiesFixture();
    const pending = acts.filter((a) => a.role === 'life' && !a.configured);
    const first = pending[0] ?? acts[1];
    return {
      ...freshDraft(),
      scene: 'activity',
      activities: acts,
      nextId: 30,
      queue: pending.map((a) => a.id),
      ask: first ? initialAsk(first) : null,
      modeStep: false,
    };
  }

  if (fixture === 'flex') {
    const acts: Activity[] = [
      incorporated('sleep', 'sleep', { kind: 'weekly_hours', minutes: 56 * 60 }),
      incorporated('work', 'work', { kind: 'weekly_hours', minutes: 35 * 60 }),
      incorporated('family', 'family', { kind: 'weekly_hours', minutes: 14 * 60 }),
    ];
    return {
      ...freshDraft(),
      scene: validSceneParam(params.get('scene')) ?? 'map',
      activities: acts,
      nextId: 10,
    };
  }

  if (fixture === 'complex') {
    const hoy = params.get('hoy');
    const iso = hoy && /^\d{4}-\d{2}-\d{2}$/.test(hoy) ? hoy : '2026-12-28';
    const shiftRest = incorporated('sleep', 'sleep', {
      kind: 'clock',
      ranges: [
        clockRange('s1', [7, 1, 2, 3, 4], '23:00', '07:00'),
        clockRange('s2', [5, 6], '08:00', '16:00'),
      ],
    });
    const nightShift = incorporated('work', 'work', {
      kind: 'clock',
      ranges: [clockRange('w1', [1, 2, 3, 4], '09:00', '17:00')],
    });
    const shortA: Activity = {
      id: 'short-a',
      catalogKey: null,
      name: 'Preparación matinal breve',
      type: 'care',
      reviewGroup: 'rest_care',
      placement: 'pillar',
      role: 'life',
      commitment: 'REQUIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      schedule: { kind: 'clock', ranges: [clockRange('sa', [1, 2, 3], '07:30', '08:00')] },
      exclusive: true,
      compatibleWith: [],
      territory: null,
      configured: true,
    };
    const shortB: Activity = {
      id: 'short-b',
      catalogKey: null,
      name: 'Revisión estratégica semanal de proyectos personales',
      type: 'learning',
      reviewGroup: 'work_study',
      placement: 'pillar',
      role: 'life',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      schedule: { kind: 'clock', ranges: [clockRange('sb', [1, 2, 3], '08:00', '08:30')] },
      exclusive: true,
      compatibleWith: [],
      territory: null,
      configured: true,
    };
    const simultaneousA: Activity = {
      id: 'sim-a',
      catalogKey: 'commute',
      name: 'Trasladarme',
      type: 'transit',
      reviewGroup: 'transit_other',
      placement: 'pillar',
      role: 'life',
      commitment: 'REQUIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      schedule: { kind: 'clock', ranges: [clockRange('ta', [1, 2, 3, 4], '17:00', '18:00')] },
      exclusive: true,
      compatibleWith: ['sim-b'],
      territory: null,
      configured: true,
    };
    const simultaneousB: Activity = {
      id: 'sim-b',
      catalogKey: null,
      name: 'Escuchar audiolibro',
      type: 'learning',
      reviewGroup: 'sport_personal',
      placement: 'flex',
      role: 'life',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      schedule: { kind: 'clock', ranges: [clockRange('tb', [1, 2, 3, 4], '17:00', '18:00')] },
      exclusive: true,
      compatibleWith: ['sim-a'],
      territory: null,
      configured: true,
    };
    const acts = [shiftRest, nightShift, shortA, shortB, simultaneousA, simultaneousB];
    const wd = weekdayFromIso(iso);
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (wd - 1));
    const weekStart = d.toISOString().slice(0, 10);
    const life = prepareWeek(confirmLife(acts), weekStart);
    return {
      ...freshDraft(),
      scene: validSceneParam(params.get('scene')) ?? 'agenda',
      activities: acts,
      nextId: 20,
      confirmed: true,
      habitual: life.habitual,
      weeks: life.weeks,
      viewIso: iso,
      focusDay: weekdayFromIso(iso),
    };
  }

  if (fixture === 'v2' || fixture === 'v2-prepared' || fixture === 'v2-modified') {
    const hoy = params.get('hoy');
    const iso = hoy && /^\d{4}-\d{2}-\d{2}$/.test(hoy) ? hoy : santiagoToday();
    const habitual = v2Habitual();
    let life = confirmLife(habitual);
    const requestedScene = validSceneParam(params.get('scene'));
    if (fixture === 'v2-prepared' || fixture === 'v2-modified') {
      const wd = weekdayFromIso(iso);
      const d = new Date(`${iso}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() - (wd - 1));
      const weekStart = d.toISOString().slice(0, 10);
      life = prepareWeek(life, weekStart);
      if (fixture === 'v2-modified') {
        const gym = life.weeks[weekStart]?.occurrences.find((row) => row.activityId === 'gym');
        if (gym) {
          life = applySessionOp(life, weekStart, gym.id, 'place', { day: 1, start: '19:00' });
        }
      }
    }
    const baseScene: Scene = requestedScene ?? (fixture === 'v2' ? 'home' : 'day');
    const draft: Draft = {
      ...freshDraft(),
      scene: baseScene,
      activities: habitual,
      nextId: 20,
      confirmed: true,
      habitual: life.habitual,
      weeks: life.weeks,
      viewIso: iso,
      focusDay: weekdayFromIso(iso),
    };
    if (baseScene === 'activity') {
      const gym = habitual.find((item) => item.id === 'gym');
      if (gym) {
        draft.queue = [gym.id];
        draft.ask = askFromSaved(gym) ?? initialAsk(gym);
        draft.modeStep = false;
      }
    }
    return draft;
  }

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return freshDraft();
    const parsed = JSON.parse(raw) as Partial<Draft>;
    return {
      ...freshDraft(),
      ...parsed,
      sleepFlexMinutes: parsed.sleepFlexMinutes ?? (parsed.sleepHours ?? 8) * 60,
      weeks: parsed.weeks ?? {},
      habitual: parsed.habitual ?? null,
      confirmed: Boolean(parsed.confirmed),
      weekOffset: parsed.weekOffset ?? 0,
      resume: parsed.resume ?? null,
      occurrenceId: parsed.occurrenceId ?? null,
      viewIso: parsed.viewIso ?? null,
    };
  } catch {
    return freshDraft();
  }
}

export function Experience() {
  const [draft, setDraft] = useState<Draft>(freshDraft);
  const [ready, setReady] = useState(false);
  const [extras, setExtras] = useState<'off' | 'wish' | 'metric'>('off');
  const [query, setQuery] = useState('');
  const [sleepPreview, setSleepPreview] = useState<Schedule | null>(null);

  useEffect(() => {
    setDraft(loadDraft());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    window.scrollTo(0, 0);
  }, [draft.scene, ready]);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  }, [draft, ready]);

  const report = useMemo(() => analyzeWeek(draft.activities), [draft.activities]);
  const load = weekLoadMinutes(report);
  const activityNow = currentActivity(draft);
  const pendingSchedule = activityNow && draft.ask && !draft.modeStep ? scheduleFromAsk(draft.ask) : null;

  const previewActivities = useMemo(() => {
    if (draft.scene === 'activity' && activityNow && pendingSchedule) {
      return draft.activities.map((item) => (item.id === activityNow.id ? applySchedule(item, pendingSchedule) : item));
    }
    if (draft.scene === 'sleep-clock' && sleepPreview) {
      const base = ensureSleep(draft);
      return base.activities.map((item) => (item.role === 'rest' ? applySchedule(item, sleepPreview) : item));
    }
    if (draft.scene === 'sleep-flex') {
      const base = ensureSleep(draft);
      const flexSchedule: Schedule = { kind: 'weekly_hours', minutes: draft.sleepFlexMinutes * 7 };
      return base.activities.map((item) => (item.role === 'rest' ? applySchedule(item, flexSchedule) : item));
    }
    return draft.activities;
  }, [draft, activityNow, pendingSchedule, sleepPreview]);

  const previewReport = useMemo(() => analyzeWeek(previewActivities), [previewActivities]);
  const undescribed = remainingMinutes(report);
  const excess = excessMinutes(report);
  const activity = currentActivity(draft);

  function patch(partial: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function go(scene: Draft['scene']) {
    patch({ scene, editorId: null });
  }

  function saveSleepSchedule(schedule: Schedule) {
    setDraft((current) => {
      const base = ensureSleep(current);
      const rest = base.activities.find((item) => item.role === 'rest');
      if (!rest) return base;
      const activities = base.activities.map((item) => (item.id === rest.id ? applySchedule(item, schedule) : item));
      return {
        ...base,
        scene: base.resume ?? 'pick',
        resume: null,
        activities,
        habitual: base.confirmed ? activities : base.habitual,
      };
    });
  }

  function saveSleepFlex() {
    setDraft((current) => {
      const base = ensureSleep(current);
      const rest = base.activities.find((item) => item.role === 'rest');
      if (!rest) return base;
      const schedule: Schedule = { kind: 'weekly_hours', minutes: base.sleepFlexMinutes * 7 };
      const activities = base.activities.map((item) => (item.id === rest.id ? applySchedule(item, schedule) : item));
      return {
        ...base,
        scene: base.resume ?? 'pick',
        resume: null,
        activities,
        habitual: base.confirmed ? activities : base.habitual,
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
    const match = lifeSuggestions().find((item) => item.name.toLowerCase() === trimmed.toLowerCase());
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

  function needsModeStep(item: Activity): boolean {
    if (item.configured) return false;
    return item.type === 'work' || item.type === 'learning' || item.type === 'transit' || item.type === 'care';
  }

  function startTimes() {
    setDraft((current) => {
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
    setDraft((current) => {
      const target = current.activities.find((item) => item.id === id);
      if (!target) return current;
      const rest = current.queue.filter((item) => item !== id);
      return {
        ...current,
        scene: 'activity',
        queue: [id, ...rest],
        ask: askFromSaved(target) ?? initialAsk(target),
        modeStep: needsModeStep(target),
      };
    });
  }

  function commitAsk() {
    if (!draft.ask || !activity) return;
    const schedule = scheduleFromAsk(draft.ask);
    if (!schedule) return;
    setDraft((current) => {
      const activities = current.activities.map((item) =>
        item.id === activity.id ? applySchedule(item, schedule) : item,
      );
      const queue = current.queue.slice(1);
      const back = current.resume === 'review' || current.resume === 'map' || current.resume === 'insight';
      if (current.resume && (back || queue.length === 0)) {
        const habitual = current.confirmed ? activities : current.habitual;
        return {
          ...current,
          activities,
          habitual,
          scene: current.resume,
          resume: null,
          ask: null,
          modeStep: false,
          queue,
        };
      }
      const next = activities.find((item) => item.id === queue[0]);
      return {
        ...current,
        activities,
        queue,
        scene: queue.length ? 'activity' : 'map',
        ask: next ? (askFromSaved(next) ?? initialAsk(next)) : null,
        modeStep: Boolean(next && needsModeStep(next)),
      };
    });
  }

  function editActivity(id: string, resume: Draft['scene'] | null = null) {
    setDraft((current) => {
      const target = current.activities.find((item) => item.id === id);
      if (!target) return current;
      if (target.role === 'rest') {
        return {
          ...current,
          scene: target.schedule.kind === 'weekly_hours' ? 'sleep-flex' : 'sleep-clock',
          resume: resume ?? current.scene,
          editorId: null,
        };
      }
      return {
        ...current,
        scene: 'activity',
        queue: [id, ...current.queue.filter((item) => item !== id)],
        ask: askFromSaved(target) ?? initialAsk(target),
        modeStep: false,
        editorId: null,
        resume: resume ?? current.resume,
      };
    });
  }

  function enterDaily(current: Draft): Draft {
    const life =
      current.confirmed && current.habitual
        ? { habitual: current.habitual, weeks: current.weeks }
        : confirmLife(current.activities);
    const iso = current.viewIso ?? santiagoToday();
    return {
      ...current,
      scene: 'home',
      confirmed: true,
      habitual: life.habitual,
      weeks: life.weeks,
      viewIso: iso,
      focusDay: weekdayFromIso(iso),
      occurrenceId: null,
    };
  }

  if (draft.scene === 'home' || draft.scene === 'day' || draft.scene === 'agenda') {
    return (
      <DailySurface
        draft={draft}
        onDraft={(recipe) => setDraft((current) => recipe(current))}
        onScene={(scene) => setDraft((current) => ({ ...current, scene, editorId: null, occurrenceId: null }))}
      />
    );
  }

  const selected = new Set(
    draft.activities.filter((item) => item.incorporation === 'INCORPORATED').map((item) => item.catalogKey),
  );
  const others = draft.activities.filter((item) => item.incorporation === 'INCORPORATED' && item.role === 'life');
  const canPick = inventoryReady(draft.activities) || others.length >= 2;
  const activeIdx = sceneIndex(draft.scene);
  const isWelcome = draft.scene === 'welcome';
  const showRail = !isWelcome && draft.scene !== 'done';
  const showContextPanel =
    draft.scene === 'sleep-mode' ||
    draft.scene === 'sleep-clock' ||
    draft.scene === 'sleep-flex' ||
    draft.scene === 'pick' ||
    draft.scene === 'activity';

  const frameClass = isWelcome || draft.scene === 'done'
    ? `${styles.frame} ${styles.frameWelcome}`
    : showContextPanel
      ? styles.frame
      : `${styles.frame} ${styles.frameWideMain}`;

  const rest = sleepActivity(draft);
  const restPart = rest ? scheduleContribution(rest) : { reserved: 0, estimated: 0 };
  const restHoursText = formatMinutes(restPart.reserved + restPart.estimated);

  return (
    <MkMotionProvider>
      <div
        className={styles.page}
        data-mk-surface="member"
        data-ready={ready ? '1' : '0'}
      data-scene={draft.scene}
    >
      <p className={styles.protoBar}>
        <i className={styles.protoDot} aria-hidden="true" />
        <span>Prototipo aislado. No escribe ni guarda datos en tu cuenta.</span>
      </p>

      <div className={frameClass}>
        {showRail ? (
          <aside className={styles.rail} aria-label="Recorrido de Fundación">
            <div className={styles.brandLockup}>
              <img src="/brand/mk-shield.png" alt="" width={24} height={26} />
              <span className={styles.brandWordmark}>Maximus Kratos</span>
            </div>
            <ol className={styles.railList}>
              {RAIL_STAGES.map((label, index) => {
                const state = index === activeIdx ? 'current' : index < activeIdx ? 'done' : 'idle';
                return (
                  <li key={label} className={styles.railItem} data-state={state} data-on={state === 'current' ? '1' : undefined}>
                    <span className={styles.railNum} aria-hidden="true">
                      {state === 'done' ? <Check size={12} strokeWidth={2.5} /> : index + 1}
                    </span>
                    <span>{label}</span>
                  </li>
                );
              })}
            </ol>
          </aside>
        ) : null}

        <main className={styles.main}>
          <DirectionalStage stageKey={`${draft.scene}-${activity?.id ?? ''}`}>
          {draft.scene === 'welcome' ? (
            <WelcomeScene onStart={() => go('sleep-mode')} />
          ) : null}

          {draft.scene === 'hours' || draft.scene === 'sleep-mode' ? (
            <SleepModeScene
              mode={draft.sleepMode}
              onSelectMode={(sleepMode) =>
                patch({ sleepMode, scene: sleepMode === 'clock' ? 'sleep-clock' : 'sleep-flex' })
              }
              onBack={() => go('welcome')}
            />
          ) : null}

          {draft.scene === 'sleep-clock' ? (
            <SleepClockScene
              draft={draft}
              before={report}
              after={previewReport}
              onBack={() => go('sleep-mode')}
              onSwitchFlex={() => patch({ sleepMode: 'flex', scene: 'sleep-flex' })}
              onSave={saveSleepSchedule}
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
              onBack={() => go('sleep-mode')}
              onSwitchClock={() => patch({ sleepMode: 'clock', scene: 'sleep-clock' })}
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
              restHours={restHoursText}
              chosen={others}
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
              onExtras={setExtras}
              onBack={() => go(draft.sleepMode === 'clock' ? 'sleep-clock' : 'sleep-flex')}
              onNext={startTimes}
            />
          ) : null}

          {draft.scene === 'activity' && activity && draft.ask ? (
            <ActivityConfigureScene
              activity={activity}
              allLife={others}
              ask={draft.ask}
              modeStep={draft.modeStep}
              index={timeProgress(draft).index}
              total={timeProgress(draft).total}
              before={report}
              after={previewReport}
              onJump={jumpToActivity}
              onAsk={(ask) => patch({ ask })}
              onMode={(ask) => patch({ ask, modeStep: false })}
              onChangeMode={() => patch({ modeStep: true })}
              onBack={() => {
                if (!draft.modeStep && needsModeStep({ ...activity, configured: false })) {
                  patch({ modeStep: true });
                  return;
                }
                if (draft.resume) {
                  go(draft.resume);
                  return;
                }
                go('pick');
              }}
              onNext={commitAsk}
            />
          ) : null}

          {draft.scene === 'map' ? (
            <MapScene
              draft={draft}
              onEdit={(id) => editActivity(id, 'map')}
              onBack={() => go('pick')}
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
              onBack={() => go('map')}
              onNext={() => go('review')}
            />
          ) : null}

          {draft.scene === 'review' ? (
            <ReviewScene
              draft={draft}
              excess={excess}
              onEdit={(id) => editActivity(id, 'review')}
              onAccept={(overloadAccepted) => patch({ overloadAccepted })}
              onAllowTogether={(a, b) =>
                setDraft((current) => ({
                  ...current,
                  activities: current.activities.map((item) => {
                    if (item.id !== a && item.id !== b) return item;
                    const other = item.id === a ? b : a;
                    if (item.compatibleWith.includes(other)) return item;
                    return { ...item, compatibleWith: [...item.compatibleWith, other] };
                  }),
                }))
              }
              onBack={() => go('insight')}
              onNext={() => go('done')}
            />
          ) : null}

          {draft.scene === 'done' ? (
            <DoneScene
              count={draft.activities.filter((item) => item.incorporation === 'INCORPORATED' && item.configured).length}
              loadMinutes={load}
              flexibleMinutes={report.estimatedMinutes}
              activities={draft.activities}
              onNext={() => setDraft((current) => enterDaily(current))}
            />
          ) : null}
          </DirectionalStage>
        </main>

        {showContextPanel ? (
          <aside className={styles.context} aria-label="Semana en construcción">
            <WeeklyTimeBudget before={report} after={previewReport} />
            <WeeklyTimeline activities={previewActivities} compact />
          </aside>
        ) : null}
      </div>
    </div>
    </MkMotionProvider>
  );
}

function sceneIndex(scene: Draft['scene']): number {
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
