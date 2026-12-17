'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  Info,
  Moon,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { NumberField, TextField } from '@/components/ui/Field';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { COMMITMENT_COPY, GROUPS, INDICATORS, TYPE_LABEL, suggestionByKey } from '@/lib/life/catalog';
import { activityLineSummary } from '@/lib/life/copy';
import { projectAgenda, sleepClockOverlap, sleepNightIssues } from '@/lib/life/agenda';
import { explainConflicts } from '@/lib/life/conflict-copy';
import { restRangeTitle } from '@/lib/life/experience-model';
import { DAY_LABEL, DAY_SHORT, type Activity, type ActivityType, type ClockRange, type Schedule } from '@/lib/life/model';
import { computeWorkPausePreview, detectWorkMealIntersection } from '@/features/foundation/work-meal-schedule';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import {
  analyzeWeek,
  formatMinutes,
  parseClock,
  scheduleContribution,
  WEEK_MINUTES,
  type TimeReport,
} from '@/lib/life/time';
import { patternsToSchedule, type SleepPattern } from '@/lib/life/life-patterns';
import {
  FREQUENT,
  askTitle,
  buildTimeInsights,
  categoryLabel,
  commuteEstimateMinutes,
  countLabels,
  countNoun,
  dayLetters,
  displayNameForPick,
  lifeSuggestions,
  presentActivityName,
  presentNameByRaw,
  rangeMinutes,
  reviewActivitySummary,
  sleepBedtimeSentence,
  scheduleFromAsk,
  spansNextDay,
  toggleDay,
  type Ask,
  type Draft,
} from '@/lib/life/experience-model';
import { CompactClock, DaySelector, DurationPillsEditor, FrequencyCounter, NightIntervalBar } from '@/components/time/TimeControls';
import { TimeDistributionChart, WeeklyTimeBudget, WeeklyTimeline } from '@/features/foundation/Visualizations';
import { AnimatedMinutes, RevealBlock } from '@/components/motion/MkMotion';
import styles from '@/components/time/FoundationTokens.module.css';

/* ─── Shared Foundation Header ─── */

export function FoundationTop({
  back,
  step,
  stage,
  right,
  rightAction,
}: {
  back: () => void;
  step: string;
  stage: number;
  right?: string;
  rightAction?: { label: string; onClick: () => void };
}) {
  return (
    <header className={styles.topHeader}>
      <div className={styles.topBarRow}>
        <div className={styles.topBackGroup}>
          <button type="button" className={styles.backBtn} onClick={back} aria-label="Atrás">
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <span className={styles.stepLabel}>{step}</span>
        </div>
        {rightAction ? (
          <button type="button" className={styles.indexTrigger} onClick={rightAction.onClick}>
            <span>{rightAction.label}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        ) : right ? (
          <span className={styles.stepRight}>{right}</span>
        ) : null}
      </div>
      <div
        className={styles.stageTrack}
        role="progressbar"
        aria-valuenow={stage}
        aria-valuemin={1}
        aria-valuemax={5}
        aria-label={`Etapa ${stage} de 5`}
      >
        {[1, 2, 3, 4, 5].map((item) => (
          <i key={item} className={styles.stageSeg} data-on={item <= stage ? '1' : '0'} />
        ))}
      </div>
    </header>
  );
}

function SelectionCard({
  on,
  title,
  text,
  onClick,
  showArrow = false,
}: {
  on: boolean;
  title: string;
  text: string;
  onClick: () => void;
  showArrow?: boolean;
}) {
  return (
    <button type="button" className={on ? styles.optionCardOn : styles.optionCard} aria-pressed={on} onClick={onClick}>
      <span className={styles.optionCopy}>
        <strong>{title}</strong>
        <span>{text}</span>
      </span>
      {showArrow ? (
        <ChevronRight size={18} color="var(--v3-gold)" aria-hidden="true" />
      ) : (
        <span className={styles.checkCircle} aria-hidden="true">
          {on ? <Check size={14} strokeWidth={2.5} /> : null}
        </span>
      )}
    </button>
  );
}

function ActivityIdentity({ activity }: { activity: Activity }) {
  const color = typeColor(activity.type);
  const label = presentActivityName(activity);
  return (
    <div className={styles.activityHead}>
      <span
        className={styles.iconBadge}
        style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
      >
        <TypeMark type={activity.type} catalogKey={activity.catalogKey} size={22} />
      </span>
      <div className={styles.activityMeta}>
        <span className={styles.activityCategory}>{categoryLabel(activity.type)}</span>
        <span className={styles.activityName}>{label}</span>
      </div>
    </div>
  );
}

/* ─── 1. Welcome Scene (Specific Methodology Copy + Above-the-fold CTA + Balanced 2-col Desktop) ─── */

const EXAMPLE_DAYS = [
  { label: 'L', blocks: [{ top: 0, h: 29, c: '#7a7cc9' }, { top: 37, h: 37, c: '#54829e' }, { top: 79, h: 8, c: '#65b887' }, { top: 96, h: 4, c: '#7a7cc9' }] },
  { label: 'M', blocks: [{ top: 0, h: 29, c: '#7a7cc9' }, { top: 37, h: 37, c: '#54829e' }, { top: 96, h: 4, c: '#7a7cc9' }] },
  { label: 'X', blocks: [{ top: 0, h: 29, c: '#7a7cc9' }, { top: 37, h: 37, c: '#54829e' }, { top: 79, h: 8, c: '#65b887' }, { top: 96, h: 4, c: '#7a7cc9' }] },
  { label: 'J', blocks: [{ top: 0, h: 29, c: '#7a7cc9' }, { top: 37, h: 37, c: '#54829e' }, { top: 96, h: 4, c: '#7a7cc9' }] },
  { label: 'V', blocks: [{ top: 0, h: 29, c: '#7a7cc9' }, { top: 37, h: 37, c: '#54829e' }, { top: 79, h: 8, c: '#65b887' }, { top: 96, h: 4, c: '#7a7cc9' }] },
  { label: 'S', blocks: [{ top: 0, h: 33, c: '#7a7cc9' }, { top: 50, h: 20, c: '#cfa663' }, { top: 96, h: 4, c: '#7a7cc9' }] },
  { label: 'D', blocks: [{ top: 0, h: 33, c: '#7a7cc9' }, { top: 50, h: 13, c: '#cfa663' }, { top: 96, h: 4, c: '#7a7cc9' }] },
];

export function WelcomeScene({ onStart }: { onStart: () => void }) {
  return (
    <section className={`${styles.scene} ${styles.sceneWelcome}`}>
      <div className={styles.welcomeLayout}>
        <div className={styles.welcomeCopyCol}>
          <RevealBlock delay={0}>
            <div className={styles.brandHeader}>
              <div className={styles.brandLockup}>
                <img src="/brand/mk-shield.png" alt="" width={24} height={26} />
                <span className={styles.brandWordmark}>Maximus Kratos</span>
              </div>
            </div>
          </RevealBlock>

          <RevealBlock delay={0.05}>
            <div className={styles.welcomeHero}>
              <p className={styles.kicker}>Tu punto de partida</p>
              <h1 className={styles.heroTitle}>
                Gobierna tu vida.
                <br />
                Construye con propósito.
              </h1>
              <p className={styles.lead}>
                Empecemos por tu semana: lo que ya haces y el tiempo que quieres organizar.
              </p>
            </div>
          </RevealBlock>

          <RevealBlock delay={0.1}>
            <div className={styles.welcomeActions}>
              <Button variant="primary" size="lg" block onClick={onStart}>
                <span>Construir mi semana</span>
                <ArrowRight size={17} aria-hidden="true" />
              </Button>
              <p className={`${styles.note} ${styles.noteCenter}`}>
                Puedes completar lo que falta más adelante.
              </p>
            </div>
          </RevealBlock>
        </div>

        <RevealBlock delay={0.14} className={styles.welcomeVisualCol}>
          <div className={styles.welcomeCard}>
            <div className={styles.welcomeCardTop}>
              <div>
                <div className={styles.welcomeHours}>Ejemplo ilustrado. No son tus datos.</div>
              </div>
              <Calendar size={19} className={styles.welcomeCalIcon} aria-hidden="true" />
            </div>

            <div className={styles.illustrativeCols} aria-hidden="true">
              {EXAMPLE_DAYS.map((day) => (
                <div key={day.label} className={styles.illustrativeDay}>
                  <span className={styles.illustrativeDayLabel}>{day.label}</span>
                  <div className={styles.illustrativeTrack}>
                    {day.blocks.map((block, bIdx) => (
                      <span
                        key={`${day.label}-${bIdx}`}
                        className={styles.illustrativeBlock}
                        style={{
                          top: `${block.top}%`,
                          height: `${block.h}%`,
                          background: block.c,
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <ul className={styles.welcomeLegendRow} aria-label="Categorías del ejemplo">
              <li><i className={styles.dot} style={{ background: '#7a7cc9', marginRight: 0 }} />Descanso</li>
              <li><i className={styles.dot} style={{ background: '#54829e', marginRight: 0 }} />Trabajo</li>
              <li><i className={styles.dot} style={{ background: '#65b887', marginRight: 0 }} />Actividad física</li>
              <li><i className={styles.dot} style={{ background: '#cfa663', marginRight: 0 }} />Personal</li>
            </ul>
          </div>
        </RevealBlock>
      </div>
    </section>
  );
}

/* ─── 2. Sleep Mode Scene ─── */

export function SleepModeScene({
  mode,
  onSelectMode,
  onUnquantified,
  onBack,
}: {
  mode: 'clock' | 'flex' | null;
  onSelectMode: (mode: 'clock' | 'flex') => void;
  onUnquantified?: () => void;
  onBack: () => void;
}) {
  return (
    <section className={styles.scene}>
      <FoundationTop back={onBack} step="1 de 5. Tu descanso" stage={1} />

      <div className={styles.activityHead}>
        <span
          className={styles.iconBadge}
          style={{ background: 'rgba(110, 112, 184, 0.18)', color: '#9c9ee6' }}
        >
          <Moon size={22} aria-hidden="true" />
        </span>
        <div className={styles.activityMeta}>
          <span className={styles.activityCategory}>Descanso habitual</span>
          <span className={styles.activityName}>Tu ritmo base</span>
        </div>
      </div>

      <h1 className={styles.screenTitle}>¿Cómo sueles dormir?</h1>
      <p className={styles.lead}>
        Elige la opción que mejor representa tu descanso actual. No necesitas cuantificar horas si tu ritmo varía.
      </p>

      <div className={styles.optionStack}>
        <SelectionCard
          on={mode === 'clock'}
          showArrow
          title="Suelo dormir en un horario parecido"
          text="Por ejemplo, me acuesto cerca de las 23:00 y me levanto a las 07:00."
          onClick={() => onSelectMode('clock')}
        />
        <SelectionCard
          on={mode === 'flex'}
          showArrow
          title="Mi horario cambia"
          text="Prefiero indicar cuántas horas y minutos suelo dormir, incluso en turnos de día."
          onClick={() => onSelectMode('flex')}
        />
        {onUnquantified ? (
          <SelectionCard
            on={false}
            showArrow
            title="Mi descanso es irregular"
            text="Queda reconocido sin fijar horario ni duración. Podrás organizarlo cuando quieras."
            onClick={onUnquantified}
          />
        ) : null}
      </div>

      <p className={styles.note}>
        Puedes añadir o ajustar tus horarios cuando quieras.
      </p>
    </section>
  );
}

/* ─── 3. Sleep Clock Scene (Reversible Draft Editing + Zero Data Loss on Cancel + 24h Controls) ─── */

function initialSleepPatterns(draft: Draft): SleepPattern[] {
  const rest = draft.activities.find((item) => item.role === 'rest');
  if (rest?.schedule.kind === 'clock' && rest.schedule.ranges.length > 0) {
    return rest.schedule.ranges.map((range) => ({
      id: range.id,
      days: [...range.days],
      start: range.start,
      end: range.end,
      ...(range.label ? { label: range.label } : {}),
    }));
  }
  return [{ id: 'noche', days: [...draft.sleepDays], start: draft.sleepStart, end: draft.sleepEnd }];
}

function sleepShareText(_totalMinutes: number): string | null {
  return null;
}

function sleepSpanLine(days: number[], start: string, end: string, overnight: boolean): string {
  if (!start || !end || days.length === 0) return 'Sin horario';
  const ordered = [...days].sort((a, b) => a - b);
  const first = ordered[0] ?? 1;
  const next = first === 7 ? 1 : first + 1;
  if (days.length === 1 && overnight) return `${DAY_LABEL[first]} ${start} → ${DAY_LABEL[next].toLowerCase()} ${end}`;
  if (overnight) return `${sleepNightsHeadline(days, true)}. ${start} → día siguiente ${end}`;
  if (days.length === 1) return `${DAY_LABEL[first]} ${start} → ${end}`;
  return `${sleepNightsHeadline(days, false)}, ${start} → ${end}`;
}

function sleepNightsHeadline(days: number[], overnight = true): string {
  if (days.length === 7) return overnight ? 'Todas las noches' : 'Todos los días';
  if (days.length === 0) return 'Sin días elegidos';
  if (overnight && (days.join(',') === '1,2,3,4,7' || days.join(',') === '7,1,2,3,4')) return 'Noches de domingo a jueves';
  if (overnight && days.join(',') === '5,6') return 'Noches de viernes y sábado';
  return overnight ? `Noches: ${dayLetters(days)}` : dayLetters(days);
}

const NIGHT_PRESETS = [
  { label: 'Todas las noches', days: [1, 2, 3, 4, 5, 6, 7] },
  { label: 'Domingo a jueves', days: [7, 1, 2, 3, 4] },
  { label: 'Viernes y sábado', days: [5, 6] },
];

const GENERAL_DAY_PRESETS = [
  { label: 'Todos los días', days: [1, 2, 3, 4, 5, 6, 7] },
  { label: 'Lunes a viernes', days: [1, 2, 3, 4, 5] },
  { label: 'Fin de semana', days: [6, 7] },
];

const REST_LABEL_PRESETS = ['Descanso principal', 'Descanso nocturno', 'Siesta', 'Descanso complementario', 'Horario alternativo'] as const;

export function SleepClockScene({
  draft,
  before,
  after,
  initialEditRangeId,
  onBack,
  onSwitchFlex,
  onSave,
  onPreview,
}: {
  draft: Draft;
  before: TimeReport;
  after: TimeReport;
  initialEditRangeId?: string | null;
  onBack: () => void;
  onSwitchFlex: () => void;
  onSave: (schedule: Schedule) => void;
  onPreview: (schedule: Schedule | null) => void;
}) {
  const [patterns, setPatterns] = useState<SleepPattern[]>(() => initialSleepPatterns(draft));
  // Reversible editor buffer: changes inside the open editor never mutate saved patterns until applied.
  // ADD and EDIT preserve all other tramos intact; REPLACE is strictly opt-in when the user explicitly
  // chooses to move overlapping days from another tramo.
  const [editing, setEditing] = useState<{
    id: string;
    isNew: boolean;
    replaceOverlappingDays: boolean;
    draft: SleepPattern;
  } | null>(() => {
    const initial = initialSleepPatterns(draft);
    const targeted = initialEditRangeId ? initial.find((r) => r.id === initialEditRangeId) : null;
    if (targeted) {
      return { id: targeted.id, isNew: false, replaceOverlappingDays: false, draft: { ...targeted, days: [...targeted.days] } };
    }
    return initial.length === 1
      ? { id: initial[0].id, isNew: false, replaceOverlappingDays: false, draft: { ...initial[0], days: [...initial[0].days] } }
      : null;
  });
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  // Build candidate patterns WITHOUT silently stripping days from existing tramos!
  const buildMergedPatterns = (replaceDays: boolean): SleepPattern[] => {
    if (!editing) return patterns;
    const draftMins = editing.draft.start && editing.draft.end ? rangeMinutes(editing.draft.start, editing.draft.end) : 0;
    const draftConfigured = draftMins > 0 && editing.draft.days.length > 0;
    if (editing.isNew && !draftConfigured) return patterns;
    const others = patterns
      .filter((row) => row.id !== editing.id)
      .map((row) =>
        replaceDays
          ? { ...row, days: row.days.filter((d) => !editing.draft.days.includes(d)) }
          : row,
      )
      .filter((row) => row.days.length > 0);
    if (editing.isNew) return [...others, editing.draft];
    return patterns
      .map((row) => {
        if (row.id === editing.id) return editing.draft;
        return replaceDays ? { ...row, days: row.days.filter((d) => !editing.draft.days.includes(d)) } : row;
      })
      .filter((row) => row.id === editing.id || row.days.length > 0);
  };

  // Detect whether adding/editing this tramo genuinely collides in clock minutes with another saved tramo
  const rawNonDestructive = buildMergedPatterns(false);
  const rawSchedule = patternsToSchedule(rawNonDestructive);
  const rawOverlap = rawSchedule && rawSchedule.kind === 'clock' ? sleepClockOverlap(rawSchedule.ranges) : null;

  const effectiveForCalc: SleepPattern[] = buildMergedPatterns(Boolean(editing?.replaceOverlappingDays));
  const signature = JSON.stringify(effectiveForCalc);
  const schedule = patternsToSchedule(effectiveForCalc);
  const issues = sleepNightIssues(schedule && schedule.kind === 'clock' ? schedule.ranges : []);
  const overlap = schedule && schedule.kind === 'clock' ? sleepClockOverlap(schedule.ranges) : null;
  const valid = Boolean(schedule) && issues.overlap.length === 0 && !overlap && issues.partial.length === 0;

  // Baseline (saved patterns before active edit) vs Proposed total for honest Before / Change / Proposal preview
  const savedSchedule = patternsToSchedule(patterns);
  const calcWeeklyMins = (sched: Schedule | null) =>
    sched && sched.kind === 'clock'
      ? analyzeWeek([
          {
            id: 'preview-sleep',
            catalogKey: 'sleep',
            name: 'Dormir',
            type: 'sleep',
            reviewGroup: 'rest_care',
            placement: 'pillar',
            role: 'rest',
            commitment: 'NON_NEGOTIABLE',
            tracking: 'NONE',
            incorporation: 'INCORPORATED',
            schedule: sched,
            exclusive: true,
            compatibleWith: [],
            territory: null,
            configured: true,
          },
        ]).occupiedMinutes
      : 0;
  const savedWeeklySleep = calcWeeklyMins(savedSchedule);
  const totalWeeklySleep = calcWeeklyMins(schedule);
  const deltaWeeklySleep = totalWeeklySleep - savedWeeklySleep;

  // Early concrete conflict detection against already-configured other activities (e.g. Trabajo)
  const earlyConflicts = (() => {
    if (!schedule) return [];
    const restId = draft.activities.find((a) => a.role === 'rest')?.id ?? 'preview-rest';
    const withPreview = draft.activities.some((a) => a.role === 'rest')
      ? draft.activities.map((a) => (a.role === 'rest' ? { ...a, schedule, configured: true } : a))
      : [
          ...draft.activities,
          {
            id: restId,
            catalogKey: 'sleep',
            name: 'Dormir',
            type: 'sleep' as const,
            reviewGroup: 'rest_care' as const,
            placement: 'pillar' as const,
            role: 'rest' as const,
            commitment: 'NON_NEGOTIABLE' as const,
            tracking: 'NONE' as const,
            incorporation: 'INCORPORATED' as const,
            schedule,
            exclusive: true,
            compatibleWith: [],
            territory: null,
            configured: true,
          },
        ];
    return explainConflicts(withPreview, analyzeWeek(withPreview).conflicts);
  })();

  useEffect(() => {
    onPreview(patternsToSchedule(JSON.parse(signature) as SleepPattern[]));
  }, [signature, onPreview]);

  function openNewPattern() {
    const newId = `tramo_${patterns.length + 1}_${Date.now().toString(36).slice(-3)}`;
    setEditing({
      id: newId,
      isNew: true,
      replaceOverlappingDays: false,
      draft: { id: newId, days: [], start: '', end: '', label: '' },
    });
    setStatusNotice(null);
  }

  function openEditPattern(row: SleepPattern) {
    setEditing({
      id: row.id,
      isNew: false,
      replaceOverlappingDays: false,
      draft: { ...row, days: [...row.days] },
    });
    setStatusNotice(null);
  }

  function cancelEditing() {
    if (!editing) return;
    setEditing(null);
    setStatusNotice('Edición cancelada. Tus horarios anteriores se mantienen intactos.');
  }

  function applyEditing() {
    if (!editing) return;
    const mins = editing.draft.start && editing.draft.end ? rangeMinutes(editing.draft.start, editing.draft.end) : 0;
    if (mins <= 0 || editing.draft.days.length === 0) return;
    if (overlap) return;
    const merged = buildMergedPatterns(editing.replaceOverlappingDays);
    setPatterns(merged);
    setStatusNotice(
      editing.replaceOverlappingDays
        ? 'Horario aplicado sustituyendo los días que coincidían en el tramo anterior.'
        : editing.isNew
          ? 'Tramo añadido conservando todos tus horarios anteriores.'
          : 'Tramo actualizado sin modificar tus otros horarios.',
    );
    setEditing(null);
    setTouched(true);
  }

  function removePattern(id: string) {
    setPatterns((rows) => rows.filter((row) => row.id !== id));
    if (editing?.id === id) setEditing(null);
    setStatusNotice(null);
  }

  return (
    <section className={styles.scene}>
      <FoundationTop back={onBack} step="1 de 5. Tu descanso" stage={1} />

      <div>
        <h1 className={styles.screenTitle}>Tus horarios habituales</h1>
        <p className={styles.note} style={{ marginTop: '4px' }}>
          Ajusta el horario de tu descanso habitual. Puedes añadir más de un tramo si lo necesitas.
        </p>
      </div>

      {/* Confirmed / Saved Pattern Cards (collapsed cleanly when not actively edited) */}
      <div style={{ display: 'grid', gap: '10px' }}>
        {patterns.map((pattern, index) => {
          const isBeingEdited = editing?.id === pattern.id && !editing.isNew;
          if (isBeingEdited) return null;
          const mins = pattern.start && pattern.end ? rangeMinutes(pattern.start, pattern.end) : 0;
          const configured = mins > 0 && pattern.days.length > 0;
          const overnight = configured && spansNextDay(pattern.start, pattern.end);
          const weeklyTotal = configured ? mins * pattern.days.length : 0;

          return (
            <div key={pattern.id} className={styles.patternCard}>
              <div className={styles.patternCardTop}>
                <div className={styles.patternCardLeft}>
                  <Moon size={17} color="#9c9ee6" style={{ marginTop: '2px', flex: '0 0 auto' }} aria-hidden="true" />
                  <div>
                    <strong>
                      {patterns.length > 1 || pattern.label
                        ? restRangeTitle(
                            { start: pattern.start, end: pattern.end, spansNextDay: Boolean(overnight), label: pattern.label },
                            index,
                            Math.max(patterns.length, pattern.label ? 2 : 1),
                          )
                        : sleepNightsHeadline(pattern.days, Boolean(overnight))}
                    </strong>
                    <small>
                      {configured
                        ? sleepSpanLine(pattern.days, pattern.start, pattern.end, Boolean(overnight))
                        : 'Elige días, inicio y fin'}
                    </small>
                  </div>
                </div>
                <div className={styles.patternSummaryActions}>
                  <button
                    type="button"
                    className={styles.inlineToggleBtn}
                    onClick={() => openEditPattern(pattern)}
                  >
                    Editar
                  </button>
                  {patterns.length > 1 ? (
                    <button
                      type="button"
                      className={styles.inlineToggleBtn}
                      aria-label={`Retirar horario ${index + 1}`}
                      onClick={() => removePattern(pattern.id)}
                    >
                      Retirar
                    </button>
                  ) : null}
                </div>
              </div>
              <div className={styles.patternCardBottom}>
                <span className={styles.patternRange}>
                  {configured ? `${formatMinutes(mins)} cada vez` : 'Sin duración'}
                </span>
                <span className={styles.patternHours}>
                  {configured ? `${formatMinutes(weeklyTotal)} por semana` : 'Sin resumen'}
                </span>
              </div>
            </div>
          );
        })}

        {/* Single Active Reversible Pattern Editor */}
        {editing ? (() => {
          const d = editing.draft;
          const mins = d.start && d.end ? rangeMinutes(d.start, d.end) : 0;
          const configured = mins > 0 && d.days.length > 0;
          const overnight = configured && spansNextDay(d.start, d.end);
          const editIdx = editing.isNew ? patterns.length : Math.max(0, patterns.findIndex((p) => p.id === editing.id));
          const titleLabel =
            d.label?.trim() ||
            (editing.isNew ? 'Nuevo tramo de descanso' : editIdx === 0 ? 'Descanso principal' : `Tramo ${editIdx + 1}`);
          const canApplyDraft = configured && !overlap;
          const dayPresets = overnight ? NIGHT_PRESETS : GENERAL_DAY_PRESETS;

          return (
            <div className={styles.panel}>
              <div className={styles.rowHead}>
                <h2 className={styles.sectionTitle}>{titleLabel}</h2>
                <div className={styles.patternSummaryActions}>
                  {editing.isNew || patterns.length > 1 ? (
                    <button
                      type="button"
                      className={styles.inlineToggleBtn}
                      aria-label="Cancelar edición de horario"
                      onClick={cancelEditing}
                    >
                      Cancelar
                    </button>
                  ) : null}
                </div>
              </div>

                  {(editing.isNew || patterns.length > 1) ? (
                <div style={{ display: 'grid', gap: '8px' }}>
                  <TextField
                    label="Nombre de este tramo"
                    optional
                    maxLength={40}
                    placeholder="Siesta, descanso diurno…"
                    value={d.label ?? ''}
                    onChange={(event) => {
                      const val = event.target.value;
                      setTouched(true);
                      setEditing((cur) => (cur ? { ...cur, draft: { ...cur.draft, label: val } } : null));
                    }}
                  />
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }} role="group" aria-label="Nombres rápidos del tramo">
                    {REST_LABEL_PRESETS.map((preset) => {
                      const active = (d.label ?? '') === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          aria-pressed={active}
                          className={active ? styles.presetChipOn : styles.presetChip}
                          onClick={() => {
                            setTouched(true);
                            setEditing((cur) =>
                              cur ? { ...cur, draft: { ...cur.draft, label: active ? '' : preset } } : null,
                            );
                          }}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className={styles.sleepBigStat}>
                <strong>{configured ? formatMinutes(mins) : 'Sin configurar'}</strong>
                <span>
                  {configured
                    ? sleepSpanLine(d.days, d.start, d.end, Boolean(overnight))
                    : 'Elige hora de inicio, término y días de inicio'}
                </span>
              </div>

              <NightIntervalBar start={d.start} end={d.end} minutes={mins} />

              <div className={styles.clockPairGrid}>
                <CompactClock
                  label={overnight || (!editing.isNew && editIdx === 0) ? 'Me acuesto' : 'Empieza'}
                  value={d.start}
                  onChange={(start) => {
                    setTouched(true);
                    setEditing((cur) => (cur ? { ...cur, draft: { ...cur.draft, start } } : null));
                  }}
                />
                <CompactClock
                  label={overnight || (!editing.isNew && editIdx === 0) ? 'Me levanto' : 'Termina'}
                  value={d.end}
                  onChange={(end) => {
                    setTouched(true);
                    setEditing((cur) => (cur ? { ...cur, draft: { ...cur.draft, end } } : null));
                  }}
                />
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <p className={styles.note} style={{ margin: 0 }}>
                  Selecciona los días en que empieza este horario.
                </p>
                {configured && d.days.length > 0 ? (
                  <p className={styles.note} style={{ margin: 0, color: 'var(--v3-gold)' }}>
                    {sleepBedtimeSentence(d.days, d.start, d.end)}
                  </p>
                ) : null}
              </div>

              <DaySelector
                days={d.days}
                presets={dayPresets}
                ariaLabel="Días de inicio de este tramo"
                onPreset={(days) => {
                  setTouched(true);
                  setEditing((cur) => (cur ? { ...cur, draft: { ...cur.draft, days } } : null));
                }}
                onToggle={(day) => {
                  setTouched(true);
                  setEditing((cur) =>
                    cur ? { ...cur, draft: { ...cur.draft, days: toggleDay(cur.draft.days, day) } } : null,
                  );
                }}
              />

              {/* Honest Before / Change / Proposal preview strip when adding/editing alongside saved tramos */}
              {configured && (editing.isNew || patterns.length > 1) ? (
                <div
                  data-testid="sleep-proposal-preview"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: '#101216',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    fontSize: 12.5,
                  }}
                >
                  <div>
                    <span style={{ display: 'block', color: 'var(--v3-ink-muted)' }}>Antes</span>
                    <strong style={{ color: '#f3f1ed', fontSize: 15 }}>{formatMinutes(savedWeeklySleep)}</strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', color: 'var(--v3-ink-muted)' }}>Cambio</span>
                    <strong style={{ color: deltaWeeklySleep >= 0 ? '#62c48c' : '#ddb878', fontSize: 15 }}>
                      {deltaWeeklySleep > 0 ? `+${formatMinutes(deltaWeeklySleep)}` : formatMinutes(deltaWeeklySleep)}
                    </strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', color: 'var(--v3-ink-muted)' }}>Propuesta</span>
                    <strong style={{ color: '#ddb878', fontSize: 15 }}>{formatMinutes(totalWeeklySleep)}</strong>
                  </div>
                </div>
              ) : null}

              {/* Explicit opt-in REPLACE ONLY when clocks genuinely collide with another saved sleep tramo */}
              {rawOverlap ? (
                <div className={styles.patternNotice} role="status" style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <Info size={16} color="var(--v3-gold)" aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
                    <span>
                      {rawOverlap} Si este tramo es un horario alternativo para esos días, puedes sustituir explícitamente esos días en tu tramo anterior.
                    </span>
                  </div>
                  <CheckboxField
                    checked={editing.replaceOverlappingDays}
                    onCheckedChange={(checked) =>
                      setEditing((cur) => (cur ? { ...cur, replaceOverlappingDays: checked } : null))
                    }
                    label="Sustituir solo los días que coinciden en el horario anterior"
                  />
                </div>
              ) : null}

              {editing.isNew || patterns.length > 1 ? (
                <div className={styles.patternEditActions}>
                  <Button variant="secondary" disabled={!canApplyDraft} onClick={applyEditing}>
                    {editing.isNew ? 'Añadir este tramo' : 'Aplicar cambios'}
                  </Button>
                  <Button variant="ghost" onClick={cancelEditing}>
                    Cancelar sin cambios
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })() : null}
      </div>

      {statusNotice ? (
        <div className={styles.patternNotice} role="status">
          <Info size={16} color="var(--v3-gold)" aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      ) : null}

      <div className={styles.rowHead} style={{ flexWrap: 'wrap', gap: 10 }}>
        <button type="button" className={styles.textBtn} onClick={openNewPattern}>
          <Plus size={16} aria-hidden="true" />
          Añadir otro tramo de descanso
        </button>
        <button type="button" className={styles.inlineToggleBtn} onClick={onSwitchFlex}>
          Cambiar todo a descanso flexible
        </button>
      </div>

      {overlap ? (
        <div className={styles.alertBox} role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{overlap} Dos tramos de descanso no pueden compartir los mismos minutos.</span>
        </div>
      ) : null}

      {earlyConflicts.length > 0 ? (
        <div className={styles.patternNotice} role="status" style={{ display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, color: '#ddb878' }}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>Coincidencia detectada con otras actividades</span>
          </div>
          {earlyConflicts.map((c) => (
            <p key={`${c.a}-${c.b}-${c.clock}`} style={{ margin: 0, fontSize: 13 }}>
              {c.sentence} Podrás ajustarlo o marcar que ocurren a la vez en Revisión.
            </p>
          ))}
        </div>
      ) : null}

      {issues.missing.length > 0 && schedule ? (
        <p className={styles.note}>
          Días sin tramo de descanso: {dayLetters(issues.missing)}. No los rellenamos automáticamente.
        </p>
      ) : null}

      <div className={styles.mobileOnlyBudget}>
        <WeeklyTimeBudget
          before={before}
          after={after}
          compact
          activitySummary={totalWeeklySleep > 0 && valid ? `${formatMinutes(totalWeeklySleep)} de descanso semanal` : null}
          activityDetail={totalWeeklySleep > 0 && valid ? sleepShareText(totalWeeklySleep) : null}
        />
      </div>

      <div className={styles.actionDock}>
        {!valid || !schedule ? (
          <p className={styles.note} id="foundation-sleep-missing" style={{ margin: 0 }}>
            {overlap
              ? 'Dos tramos comparten minutos. Ajusta uno antes de continuar.'
              : 'Elige los días y las dos horas del descanso para continuar.'}
          </p>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          block
          disabled={!valid || !schedule}
          aria-describedby={!valid || !schedule ? 'foundation-sleep-missing' : undefined}
          onClick={() => schedule && onSave(schedule)}
        >
          Guardar y continuar
        </Button>
      </div>
    </section>
  );
}

/* ─── 4. Sleep Flex Scene ─── */

export function SleepFlexScene({
  minutesPerDay,
  before,
  after,
  onMinutes,
  onBack,
  onSwitchClock,
  onSave,
}: {
  minutesPerDay: number;
  before: TimeReport;
  after: TimeReport;
  onMinutes: (minutes: number) => void;
  onBack: () => void;
  onSwitchClock: () => void;
  onSave: () => void;
}) {
  const weekMinutes = minutesPerDay * 7;

  return (
    <section className={styles.scene}>
      <FoundationTop back={onBack} step="1 de 5. Tu descanso" stage={1} />

      <div>
        <h1 className={styles.screenTitle}>¿Cuánto tiempo sueles dormir?</h1>
        <p className={styles.note} style={{ marginTop: '4px' }}>
          Propuesta editable: 8 h al día. También sirve para descanso diurno o turnos variables.
        </p>
      </div>

      <div className={styles.stepperCard}>
        <div className={styles.stepperControls}>
          <button
            type="button"
            className={styles.stepBtn}
            aria-label="Menos tiempo de descanso"
            disabled={minutesPerDay <= 240}
            onClick={() => onMinutes(Math.max(240, minutesPerDay - 30))}
          >
            −
          </button>
          <strong className={styles.stepValue}>{formatMinutes(minutesPerDay)}</strong>
          <button
            type="button"
            className={styles.stepBtn}
            aria-label="Más tiempo de descanso"
            disabled={minutesPerDay >= 720}
            onClick={() => onMinutes(Math.min(720, minutesPerDay + 30))}
          >
            +
          </button>
        </div>
        <span className={styles.stepCaption}>al día, aproximadamente</span>
      </div>

      <DurationPillsEditor
        label="Duración habitual"
        minutes={minutesPerDay}
        presets={[360, 420, 450, 480, 510, 540]}
        maxHours={12}
        onChange={onMinutes}
      />

      <div className={styles.mobileOnlyBudget}>
        <WeeklyTimeBudget
          before={before}
          after={after}
          compact
          activitySummary={`${formatMinutes(weekMinutes)} de descanso por semana`}
          activityDetail={sleepShareText(weekMinutes)}
        />
      </div>

      <button type="button" className={styles.altActionRow} onClick={onSwitchClock}>
        <span>Tengo un horario habitual</span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>

      <div className={styles.actionDock}>
        <Button variant="primary" size="lg" block onClick={onSave}>
          Guardar y continuar
        </Button>
      </div>
    </section>
  );
}

/* ─── 5. Activity Pick Scene (Persistent CTA Dock + Clear Search/Cancel + Progressive Discovery) ─── */

const FREQUENT_SET = new Set<string>(FREQUENT);

export function ActivityPickScene(props: {
  selected: Set<string | null>;
  count: number;
  query: string;
  extras: 'off' | 'wish' | 'metric';
  canContinue: boolean;
  restHours: string;
  chosen: Activity[];
  wishes?: Activity[];
  metrics?: Activity[];
  onQuery: (value: string) => void;
  onToggle: (key: string) => void;
  onRemoveById: (id: string) => void;
  onCustom: () => void;
  onRename: (id: string, name: string) => void;
  onAddWish?: (name: string, catalogKey?: string | null) => void;
  onRemoveWish?: (id: string) => void;
  onToggleMetric?: (key: string) => void;
  onExtras: (value: 'off' | 'wish' | 'metric') => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [showChosenSheet, setShowChosenSheet] = useState(false);
  const [wishInput, setWishInput] = useState('');
  const [wishTouched, setWishTouched] = useState(false);
  const [wishNotice, setWishNotice] = useState<string | null>(null);
  const wishes = props.wishes ?? [];
  const metrics = props.metrics ?? [];
  const activeMetricKeys = new Set(metrics.map((m) => m.catalogKey).filter((k): k is string => Boolean(k)));

  function submitWish() {
    const trimmed = wishInput.trim();
    setWishTouched(true);
    if (trimmed.length < 2 || !props.onAddWish) return;
    const alreadyHabitual = props.chosen.some(
      (item) => presentActivityName(item).toLowerCase() === trimmed.toLowerCase() || item.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (alreadyHabitual) {
      setWishNotice(`«${trimmed}» ya forma parte de tus actividades habituales.`);
      return;
    }
    const alreadyWish = wishes.some((item) => item.name.toLowerCase() === trimmed.toLowerCase());
    if (alreadyWish) {
      setWishNotice(`«${trimmed}» ya está en tus deseos.`);
      return;
    }
    props.onAddWish(trimmed, null);
    setWishInput('');
    setWishTouched(false);
    setWishNotice(null);
  }

  const q = props.query.trim().toLowerCase();
  const filtered = lifeSuggestions().filter((item) => {
    const label = displayNameForPick(item.key, item.name).toLowerCase();
    return item.name.toLowerCase().includes(q) || label.includes(q);
  });
  const exactMatch = filtered.find((item) => {
    const label = displayNameForPick(item.key, item.name).toLowerCase();
    return label === q || item.name.toLowerCase() === q;
  });

  const extraChosen = props.chosen.filter((item) => !item.catalogKey || !FREQUENT_SET.has(item.catalogKey));

  return (
    <section className={styles.scene}>
      <FoundationTop
        back={props.onBack}
        step="2 de 5. Tus actividades"
        stage={2}
        rightAction={
          props.count > 0
            ? { label: countNoun(props.count, 'elegida', 'elegidas'), onClick: () => setShowChosenSheet(true) }
            : undefined
        }
        right={props.count === 0 ? '0 elegidas' : undefined}
      />

      <div>
        <h1 className={styles.screenTitle}>¿Qué forma parte de tu semana?</h1>
        <p className={styles.note} style={{ marginTop: '4px' }}>
          Solo lo que ya realizas habitualmente hoy. Descanso configurado: {props.restHours}.
        </p>
      </div>

      <div className={styles.tileGrid}>
        {FREQUENT.map((key) => {
          const item = suggestionByKey(key);
          if (!item) return null;
          const on = props.selected.has(key);
          const color = typeColor(item.type);
          const label = displayNameForPick(key, item.name);
          return (
            <button
              key={key}
              type="button"
              className={on ? styles.tileOn : styles.tile}
              aria-pressed={on}
              onClick={() => props.onToggle(key)}
            >
              <span
                className={`${styles.iconBadge} ${styles.iconBadgeSm}`}
                style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
              >
                <TypeMark type={item.type} catalogKey={item.key} size={17} />
              </span>
              <span className={styles.tileLabel}>{label}</span>
              <span className={styles.checkCircle} aria-hidden="true">
                {on ? <Check size={13} strokeWidth={2.5} /> : null}
              </span>
            </button>
          );
        })}
      </div>

      <div className={styles.searchWrap}>
        <label className={styles.persistentLabel} htmlFor="foundation-activity-search">
          Buscar o crear otra actividad
        </label>
        <div className={styles.searchBox}>
        <Search size={17} aria-hidden="true" />
        <input
          id="foundation-activity-search"
          value={props.query}
          placeholder="Ej. Piano, yoga, cocina"
          onChange={(event) => props.onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              if (exactMatch) props.onToggle(exactMatch.key);
              else props.onCustom();
            }
            if (event.key === 'Escape') props.onQuery('');
          }}
        />
        {props.query ? (
          <button
            type="button"
            className={styles.chosenRemove}
            aria-label="Limpiar búsqueda"
            onClick={() => props.onQuery('')}
          >
            <X size={15} aria-hidden="true" />
          </button>
        ) : null}
        </div>
      </div>

      {q ? (
        <div className={styles.catalogBox}>
          {filtered.slice(0, 6).map((item) => {
            const on = props.selected.has(item.key);
            return (
              <button
                key={item.key}
                type="button"
                className={styles.catalogRow}
                aria-pressed={on}
                onClick={() => props.onToggle(item.key)}
              >
                <span className={styles.catalogRowLeft}>
                  <TypeMark type={item.type} catalogKey={item.key} size={16} />
                  <span>{displayNameForPick(item.key, item.name)}</span>
                </span>
                {on ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
              </button>
            );
          })}
          {q.length >= 2 && !exactMatch ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <button type="button" className={styles.catalogRow} onClick={props.onCustom}>
                <span className={styles.catalogRowLeft}>
                  <Plus size={16} aria-hidden="true" />
                  <span>Crear «{props.query.trim()}» como actividad nueva</span>
                </span>
              </button>
              <button type="button" className={styles.inlineToggleBtn} onClick={() => props.onQuery('')}>
                Cancelar
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <p className={styles.note} style={{ margin: 0 }}>Escribe al menos dos caracteres para crear una actividad.</p>
          ) : null}
        </div>
      ) : null}

      {extraChosen.length > 0 ? (
        <ul className={styles.chosenPills} aria-label="Otras actividades añadidas">
          {extraChosen.map((item) => (
            <li key={item.id} className={styles.chosenPill}>
              {item.catalogKey ? (
                <span>{presentActivityName(item)}</span>
              ) : (
                <label className={styles.pillRename}>
                  <span className={styles.pillNameLabel}>Nombre</span>
                  <input
                    aria-label={`Nombre de ${item.name}`}
                    value={item.name}
                    onChange={(event) => props.onRename(item.id, event.target.value)}
                  />
                </label>
              )}
              <button
                type="button"
                className={styles.chosenRemove}
                aria-label={`Quitar ${presentActivityName(item)}`}
                onClick={() => props.onRemoveById(item.id)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className={styles.discoveryWrap}>
        <p className={styles.note}>¿Olvidas algo habitual? Explora por categoría:</p>
        <div className={styles.discoveryStrip} role="group" aria-label="Categorías del catálogo">
          {GROUPS.map((group) => {
            const on = activeGroup === group;
            return (
              <button
                key={group}
                type="button"
                className={on ? styles.discoveryChipOn : styles.discoveryChip}
                aria-expanded={on}
                onClick={() => setActiveGroup(on ? null : group)}
              >
                {group}
              </button>
            );
          })}
        </div>

        {activeGroup ? (
          <div className={styles.catalogBox}>
            {lifeSuggestions()
              .filter((item) => item.group === activeGroup)
              .map((item) => {
                const on = props.selected.has(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={styles.catalogRow}
                    aria-pressed={on}
                    onClick={() => props.onToggle(item.key)}
                  >
                    <span className={styles.catalogRowLeft}>
                      <TypeMark type={item.type} catalogKey={item.key} size={16} />
                      <span>{displayNameForPick(item.key, item.name)}</span>
                    </span>
                    {on ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                  </button>
                );
              })}
          </div>
        ) : null}
      </div>

      <div className={styles.extraButtons}>
        <button
          type="button"
          className={styles.ghostChip}
          aria-expanded={props.extras === 'wish'}
          onClick={() => props.onExtras(props.extras === 'wish' ? 'off' : 'wish')}
        >
          <Sparkles size={15} aria-hidden="true" />
          {wishes.length > 0 ? `Me gustaría incorporar (${wishes.length})` : 'Me gustaría incorporar algo (opcional)'}
        </button>
        <button
          type="button"
          className={styles.ghostChip}
          aria-expanded={props.extras === 'metric'}
          onClick={() => props.onExtras(props.extras === 'metric' ? 'off' : 'metric')}
        >
          <Info size={15} aria-hidden="true" />
          {metrics.length > 0 ? `Indicadores (${metrics.length})` : 'Indicadores personales (opcional)'}
        </button>
      </div>

      {props.extras === 'wish' ? (
        <div className={styles.infoCallout} data-testid="wishes-panel" style={{ display: 'grid', gap: 10 }}>
          <p style={{ margin: 0 }}>
            Un deseo es algo que te gustaría sumar más adelante. No consume horas de tu rutina habitual ni crea un plan automáticamente.
          </p>
          {props.onAddWish ? (
            <>
              <TextField
                label="Nombre del deseo"
                value={wishInput}
                maxLength={60}
                placeholder="Ej. Leer antes de dormir, Aprender guitarra"
                hint="Puede incluir números. Mínimo dos caracteres."
                error={
                  wishTouched && wishInput.trim().length > 0 && wishInput.trim().length < 2
                    ? 'Escribe al menos dos caracteres para añadirlo.'
                    : undefined
                }
                onBlur={() => {
                  if (wishInput.trim().length > 0) setWishTouched(true);
                }}
                onChange={(e) => {
                  setWishInput(e.target.value);
                  if (wishNotice) setWishNotice(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitWish();
                  }
                }}
              />
              <div>
                <Button
                  variant="secondary"
                  disabled={wishInput.trim().length < 2}
                  onClick={submitWish}
                >
                  Añadir deseo
                </Button>
              </div>
              {wishNotice ? (
                <p className={styles.note} role="status" style={{ margin: 0, color: 'var(--v3-gold)' }}>
                  {wishNotice}
                </p>
              ) : null}
              {wishes.length > 0 ? (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
                  {wishes.map((w) => (
                    <li
                      key={w.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: '#101216',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <span style={{ fontSize: 14, color: '#f3f1ed' }}>{w.name}</span>
                      {props.onRemoveWish ? (
                        <button
                          type="button"
                          className={styles.inlineToggleBtn}
                          aria-label={`Quitar deseo ${w.name}`}
                          onClick={() => props.onRemoveWish?.(w.id)}
                        >
                          Quitar
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {props.extras === 'metric' ? (
        <div className={styles.infoCallout} data-testid="metrics-panel" style={{ display: 'grid', gap: 10 }}>
          <p style={{ margin: 0 }}>
            Seguimiento diario personal sin reservar horas en tu calendario. Elige los que quieras conservar en tu rutina.
          </p>
          {props.onToggleMetric ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {INDICATORS.map((item) => {
                const on = activeMetricKeys.has(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={on}
                    className={on ? styles.presetChipOn : styles.presetChip}
                    onClick={() => props.onToggleMetric?.(item.key)}
                  >
                    {on ? <Check size={14} aria-hidden="true" style={{ marginRight: 4 }} /> : <Plus size={14} aria-hidden="true" style={{ marginRight: 4 }} />}
                    {item.name}
                  </button>
                );
              })}
            </div>
          ) : null}
          {metrics.length > 0 ? (
            <p className={styles.note} style={{ margin: 0 }}>
              {metrics.length === 1
                ? '1 indicador seleccionado. Se guardará al confirmar tu rutina.'
                : `${metrics.length} indicadores seleccionados. Se guardarán al confirmar tu rutina.`}
            </p>
          ) : null}
        </div>
      ) : null}

      {!props.canContinue ? (
        <p className={styles.note}>Elige al menos dos actividades además del descanso para continuar.</p>
      ) : null}

      <div className={styles.actionDock}>
        <Button variant="primary" size="lg" block disabled={!props.canContinue} onClick={props.onNext}>
          {props.count === 1 ? 'Continuar con 1 actividad' : `Continuar con ${props.count} actividades`}
        </Button>
      </div>

      <BottomSheet
        open={showChosenSheet}
        onOpenChange={setShowChosenSheet}
        title={`Actividades elegidas (${props.count})`}
        description="Revisa o retira cualquiera antes de definir sus tiempos."
      >
        <ul className={styles.indexList}>
          {props.chosen.map((item) => (
            <li key={item.id} className={styles.patternSummaryRow}>
              <span className={styles.catalogRowLeft}>
                <TypeMark type={item.type} catalogKey={item.catalogKey} size={16} />
                <strong>{presentActivityName(item)}</strong>
              </span>
              <button
                type="button"
                className={styles.inlineToggleBtn}
                onClick={() => props.onRemoveById(item.id)}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>
    </section>
  );
}

/* ─── 6. Smart Activity Configuration Scene (Persistent CTA Dock + 24h Controls + Scalable Index) ─── */

const WEEKDAY_PRESETS = [
  { label: 'Lunes a viernes', days: [1, 2, 3, 4, 5] },
  { label: 'Todos los días', days: [1, 2, 3, 4, 5, 6, 7] },
  { label: 'Fin de semana', days: [6, 7] },
];

export function ActivityConfigureScene(props: {
  activity: Activity;
  allLife: Activity[];
  ask: Ask;
  modeStep: boolean;
  index: number;
  total: number;
  before: TimeReport;
  after: TimeReport;
  onJump: (id: string) => void;
  onAsk: (ask: Ask) => void;
  onMode: (ask: Ask) => void;
  onChangeMode: () => void;
  onUnquantified?: () => void;
  onApplyWorkPause?: (workActivityId: string, splitRanges: ClockRange[]) => void;
  onAllowTogether?: (aId: string, bId: string) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { activity, ask, modeStep } = props;
  const title = askTitle(activity, ask, modeStep);
  const isProposal = ask.kind !== 'clock' && ask.suggestion;
  const isClockSuggestion = ask.kind === 'clock' && Boolean(ask.suggestion);
  const canSave = modeStep || Boolean(scheduleFromAsk(ask));
  const counts = countLabels(activity);

  const [indexOpen, setIndexOpen] = useState(false);
  const [helperOpen, setHelperOpen] = useState(false);
  const [tripMin, setTripMin] = useState<number | null>(30);
  const [tripsDay, setTripsDay] = useState<number | null>(2);
  const [tripDays, setTripDays] = useState<number | null>(5);
  const [tripTouched, setTripTouched] = useState({ min: false, trips: false, days: false });
  const [mealChoice, setMealChoice] = useState<'none' | 'pause' | 'coexist' | 'adjust'>('none');
  const tripReady =
    tripMin != null && tripMin >= 1 && tripMin <= 240 &&
    tripsDay != null && tripsDay >= 1 && tripsDay <= 12 &&
    tripDays != null && tripDays >= 1 && tripDays <= 7;
  const estimatedCommute = tripReady ? commuteEstimateMinutes(tripMin, tripsDay, tripDays) : 0;

  const draftClockRanges: ClockRange[] =
    !modeStep && ask.kind === 'clock' && ask.days.length > 0 && ask.start && ask.end && rangeMinutes(ask.start, ask.end) > 0
      ? [
          {
            id: 'draft-1',
            days: ask.days,
            start: ask.start,
            end: ask.end,
            spansNextDay: spansNextDay(ask.start, ask.end),
          },
        ]
      : [];
  const workMealMatch =
    draftClockRanges.length > 0 ? detectWorkMealIntersection(activity, draftClockRanges, props.allLife) : null;
  const pausePreview = workMealMatch
    ? computeWorkPausePreview(workMealMatch.workRanges, workMealMatch.mealRanges)
    : null;
  const workMealAlreadyCompatible = Boolean(
    workMealMatch &&
      props.allLife
        .find((a) => a.id === workMealMatch.intersection.workActivityId)
        ?.compatibleWith.includes(workMealMatch.intersection.mealActivityId) &&
      props.allLife
        .find((a) => a.id === workMealMatch.intersection.mealActivityId)
        ?.compatibleWith.includes(workMealMatch.intersection.workActivityId),
  );

  let activitySummary: string | null = null;
  let activityDetail: string | null = null;
  if (!modeStep) {
    if (ask.kind === 'clock' && ask.days.length > 0 && ask.start && ask.end && rangeMinutes(ask.start, ask.end) > 0) {
      const perDay = rangeMinutes(ask.start, ask.end);
      activitySummary = `${formatMinutes(perDay * ask.days.length)} por semana`;
      activityDetail = `${formatMinutes(perDay)} al día, ${dayLetters(ask.days)}`;
    } else if (ask.kind === 'count' && ask.times > 0 && ask.minutesEach > 0) {
      activitySummary = `${formatMinutes(ask.times * ask.minutesEach)} por semana`;
      activityDetail = counts.note;
    } else if (ask.kind === 'daily' && ask.days.length > 0 && ask.minutes > 0) {
      activitySummary = `${formatMinutes(ask.minutes * ask.days.length)} por semana`;
      activityDetail = `${formatMinutes(ask.minutes)} por día en ${dayLetters(ask.days)}, sin hora fija`;
    } else if (ask.kind === 'weekly' && ask.minutes > 0) {
      activitySummary = `${formatMinutes(ask.minutes)} por semana`;
      activityDetail = 'Tiempo total semanal, sin días fijos';
    }
  }

  const configuredList = props.allLife.filter((item) => item.configured && item.id !== activity.id);
  const pendingList = props.allLife.filter((item) => !item.configured && item.id !== activity.id);

  return (
    <section className={styles.scene}>
      <FoundationTop
        back={props.onBack}
        step="3 de 5. Tus tiempos"
        stage={3}
        rightAction={{
          label: `Actividad ${props.index} de ${Math.max(props.total, 1)}`,
          onClick: () => setIndexOpen(true),
        }}
      />

      <ActivityIdentity activity={activity} />

      <div>
        <h1 className={styles.screenTitle}>{title}</h1>
        {isProposal && activity.schedule.kind === 'duration' && activity.schedule.minutes != null ? (
          <div className={styles.proposalInline} style={{ marginTop: '6px' }}>
            <span>
              Propuesta: {formatMinutes(activity.schedule.minutes)} en {dayLetters(activity.schedule.days)}.
            </span>
            <button
              type="button"
              className={styles.inlineToggleBtn}
              onClick={() => {
                if (activity.schedule.kind !== 'duration') return;
                props.onAsk({
                  kind: 'daily',
                  days: [...activity.schedule.days],
                  minutes: activity.schedule.minutes,
                  suggestion: false,
                });
              }}
            >
              Usar propuesta
            </button>
          </div>
        ) : isProposal ? (
          <p className={styles.proposalInline} style={{ marginTop: '4px' }}>
            Ajusta esta propuesta a tu rutina o guarda para confirmarla.
          </p>
        ) : null}
      </div>

      {modeStep ? (
        <div className={styles.optionStack}>
          <SelectionCard
            on={false}
            showArrow
            title="Tengo un horario habitual"
            text="Eliges qué días y a qué hora empiezas y terminas."
            onClick={() =>
              props.onMode(
                activity.type === 'work'
                  ? { kind: 'clock', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', suggestion: true }
                  : { kind: 'clock', days: [], start: '', end: '' },
              )
            }
          />
          <SelectionCard
            on={false}
            showArrow
            title="Sé qué días, pero mi horario cambia"
            text="Eliges los días y el tiempo aproximado de cada uno."
            onClick={() => props.onMode({ kind: 'daily', days: [], minutes: 0, suggestion: false })}
          />
          <SelectionCard
            on={false}
            showArrow
            title="Prefiero indicar el tiempo total de la semana"
            text="Anotas cuántas horas le dedicas en la semana, sin fijar días."
            onClick={() => props.onMode({ kind: 'weekly', minutes: 0, suggestion: false })}
          />
          {activity.type !== 'work' && activity.type !== 'transit' ? (
            <SelectionCard
              on={false}
              showArrow
              title="Un número de sesiones por semana"
              text="Indicas cuántas veces por semana y cuánto dura cada sesión."
              onClick={() => props.onMode({ kind: 'count', times: 2, minutesEach: 60, suggestion: false })}
            />
          ) : null}
        </div>
      ) : null}

      {!modeStep && ask.kind === 'clock' ? (
        <div className={styles.panel}>
          {isClockSuggestion ? (
            <p className={styles.note} style={{ margin: '0 0 8px', color: 'var(--v3-gold)', fontSize: 12.5 }}>
              Horario sugerido, editable. Ajusta los días y las horas a tu realidad.
            </p>
          ) : null}
          <DaySelector
            days={ask.days}
            presets={WEEKDAY_PRESETS}
            onPreset={(days) => props.onAsk({ ...ask, suggestion: false, days })}
            onToggle={(day) => props.onAsk({ ...ask, suggestion: false, days: toggleDay(ask.days, day) })}
          />
          <div className={styles.clockPairGrid}>
            <CompactClock
              label="Empiezo"
              value={ask.start}
              onChange={(start) => props.onAsk({ ...ask, suggestion: false, start })}
            />
            <CompactClock
              label="Termino"
              value={ask.end}
              onChange={(end) => props.onAsk({ ...ask, suggestion: false, end })}
            />
          </div>
          {!activitySummary ? (
            <p className={styles.note}>Elige días y horas de inicio y fin en formato de 24 horas.</p>
          ) : null}

          {workMealMatch && !workMealAlreadyCompatible && (props.onApplyWorkPause || props.onAllowTogether) ? (
            <div
              data-testid="work-meal-panel"
              style={{
                marginTop: 12,
                padding: 14,
                borderRadius: 14,
                background: '#101216',
                border: '1px solid rgba(221, 184, 120, 0.28)',
                display: 'grid',
                gap: 10,
              }}
            >
              <div>
                <strong style={{ display: 'block', fontSize: 14.5, color: '#f3f1ed' }}>
                  ¿Cómo encaja tu comida en el horario de trabajo?
                </strong>
                <span className={styles.note} style={{ display: 'block', marginTop: 2 }}>
                  {workMealMatch.intersection.overlapSummary}
                </span>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {pausePreview?.canSplit && props.onApplyWorkPause ? (
                  <button
                    type="button"
                    aria-pressed={mealChoice === 'pause'}
                    className={mealChoice === 'pause' ? styles.presetChipOn : styles.presetChip}
                    style={{ textAlign: 'left', padding: '10px 12px', display: 'grid', gap: 2 }}
                    onClick={() => setMealChoice('pause')}
                  >
                    <strong>Hago una pausa para comer</strong>
                    <span style={{ fontSize: 12.5, opacity: 0.85 }}>
                      La comida parte la jornada solo en los días en que coinciden.
                    </span>
                  </button>
                ) : null}
                {props.onAllowTogether ? (
                  <button
                    type="button"
                    aria-pressed={mealChoice === 'coexist'}
                    className={mealChoice === 'coexist' ? styles.presetChipOn : styles.presetChip}
                    style={{ textAlign: 'left', padding: '10px 12px', display: 'grid', gap: 2 }}
                    onClick={() => setMealChoice('coexist')}
                  >
                    <strong>Como mientras trabajo</strong>
                    <span style={{ fontSize: 12.5, opacity: 0.85 }}>
                      Autoriza la coincidencia entre Trabajo y Comidas sin contar dos veces esas horas.
                    </span>
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-pressed={mealChoice === 'adjust'}
                  className={mealChoice === 'adjust' ? styles.presetChipOn : styles.presetChip}
                  style={{ textAlign: 'left', padding: '10px 12px', display: 'grid', gap: 2 }}
                  onClick={() => setMealChoice('adjust')}
                >
                  <strong>Quiero modificar uno de los horarios</strong>
                  <span style={{ fontSize: 12.5, opacity: 0.85 }}>
                    Ajusta las horas arriba o edita {activity.type === 'work' ? workMealMatch.intersection.mealName : workMealMatch.intersection.workName} sin mover nada automáticamente.
                  </span>
                </button>
              </div>
              {mealChoice === 'pause' && pausePreview?.canSplit ? (
                <dl
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                    margin: 0,
                  }}
                >
                  {[
                    ['Jornada', formatMinutes(pausePreview.originalWorkMinutesWeekly)],
                    ['Pausa', formatMinutes(pausePreview.mealMinutesOnAffectedDaysWeekly)],
                    ['Trabajo efectivo', formatMinutes(pausePreview.effectiveWorkMinutesWeekly)],
                    ['Tiempo ocupado', formatMinutes(pausePreview.jointClockMinutesWeekly)],
                  ].map(([label, value]) => (
                    <div key={label} style={{ display: 'grid', gap: 2 }}>
                      <dt style={{ margin: 0, fontSize: 12, color: 'var(--v3-ink-muted, #a6a9b2)' }}>{label}</dt>
                      <dd style={{ margin: 0, fontSize: 15, fontWeight: 650, color: '#f3f1ed' }}>{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {mealChoice === 'pause' && pausePreview?.canSplit && props.onApplyWorkPause ? (
                <Button
                  variant="secondary"
                  block
                  onClick={() => {
                    props.onApplyWorkPause?.(workMealMatch.intersection.workActivityId, pausePreview.splitRanges);
                    setMealChoice('none');
                  }}
                >
                  Aplicar pausa y guardar
                </Button>
              ) : null}
              {mealChoice === 'coexist' && props.onAllowTogether ? (
                <Button
                  variant="secondary"
                  block
                  onClick={() => {
                    props.onAllowTogether?.(
                      workMealMatch.intersection.workActivityId,
                      workMealMatch.intersection.mealActivityId,
                    );
                    setMealChoice('none');
                  }}
                >
                  Autorizar coincidencia
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {!modeStep && ask.kind === 'count' ? (
        <>
          <FrequencyCounter
            times={ask.times}
            singular={counts.singular}
            plural={counts.plural}
            type={activity.type}
            catalogKey={activity.catalogKey}
            onChange={(times) => props.onAsk({ ...ask, suggestion: false, times })}
          />
          <DurationPillsEditor
            label={counts.durationPrompt}
            minutes={ask.minutesEach}
            presets={[30, 45, 60, 75, 90, 120]}
            maxHours={12}
            onChange={(minutesEach) => props.onAsk({ ...ask, suggestion: false, minutesEach })}
          />
        </>
      ) : null}

      {!modeStep && ask.kind === 'daily' ? (
        <div className={styles.panel}>
          <DaySelector
            days={ask.days}
            presets={WEEKDAY_PRESETS}
            onPreset={(days) => props.onAsk({ ...ask, suggestion: false, days })}
            onToggle={(day) => props.onAsk({ ...ask, suggestion: false, days: toggleDay(ask.days, day) })}
          />
          <DurationPillsEditor
            label="Duración por cada día elegido"
            minutes={ask.minutes}
            presets={[30, 45, 60, 90, 120, 180]}
            maxHours={16}
            onChange={(minutes) => props.onAsk({ ...ask, suggestion: false, minutes })}
          />
        </div>
      ) : null}

      {!modeStep && ask.kind === 'weekly' ? (
        <div className={styles.panel}>
          <DurationPillsEditor
            label="Tiempo total en la semana"
            minutes={ask.minutes}
            presets={[120, 180, 300, 480, 600, 900]}
            maxHours={60}
            onChange={(minutes) => props.onAsk({ ...ask, suggestion: false, minutes })}
          />

          {activity.type === 'transit' ? (
            <div>
              <button
                type="button"
                className={styles.inlineToggleBtn}
                aria-expanded={helperOpen}
                onClick={() => setHelperOpen((value) => !value)}
              >
                {helperOpen ? 'Ocultar cálculo por trayecto' : 'Calcular según tus trayectos'}
                {helperOpen ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
              </button>
              {helperOpen ? (
                <div className={styles.helperCard} style={{ marginTop: '8px' }}>
                  <div className={styles.helperGrid}>
                    <NumberField
                      label="Minutos por trayecto"
                      unit="min"
                      min={1}
                      max={240}
                      value={tripMin}
                      onCommit={(value) => {
                        setTripTouched((current) => ({ ...current, min: true }));
                        setTripMin(value);
                      }}
                      error={
                        !tripTouched.min ? undefined
                          : tripMin == null ? 'El campo está vacío.'
                          : tripMin < 1 ? 'Cero no cuenta como duración. Usa al menos 1 minuto.'
                          : tripMin > 240 ? 'El máximo de este cálculo es 240 minutos.'
                          : undefined
                      }
                    />
                    <NumberField
                      label="Trayectos al día"
                      unit="trayectos"
                      min={1}
                      max={12}
                      value={tripsDay}
                      onCommit={(value) => {
                        setTripTouched((current) => ({ ...current, trips: true }));
                        setTripsDay(value);
                      }}
                      error={
                        !tripTouched.trips ? undefined
                          : tripsDay == null ? 'El campo está vacío.'
                          : tripsDay < 1 ? 'Indica al menos un trayecto. Cero no suma tiempo.'
                          : tripsDay > 12 ? 'El máximo de este cálculo es 12 trayectos.'
                          : undefined
                      }
                    />
                    <NumberField
                      label="Días por semana"
                      unit="días"
                      min={1}
                      max={7}
                      value={tripDays}
                      onCommit={(value) => {
                        setTripTouched((current) => ({ ...current, days: true }));
                        setTripDays(value);
                      }}
                      error={
                        !tripTouched.days ? undefined
                          : tripDays == null ? 'El campo está vacío.'
                          : tripDays < 1 ? 'Indica al menos un día.'
                          : tripDays > 7 ? 'Una semana tiene 7 días.'
                          : undefined
                      }
                    />
                  </div>
                  <Button
                    variant="secondary"
                    disabled={estimatedCommute <= 0}
                    onClick={() => {
                      if (estimatedCommute > 0) {
                        props.onAsk({ kind: 'weekly', minutes: estimatedCommute, suggestion: false });
                      }
                    }}
                  >
                    {estimatedCommute > 0
                      ? `Usar ${formatMinutes(estimatedCommute)} por semana`
                      : 'Indica valores mayores a cero'}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {!modeStep ? (
        <div className={styles.mobileOnlyBudget}>
          <WeeklyTimeBudget
            before={props.before}
            after={props.after}
            compact
            activitySummary={activitySummary}
            activityDetail={activityDetail}
          />
        </div>
      ) : null}

      {!modeStep ? (
        <button type="button" className={styles.altActionRow} onClick={props.onChangeMode}>
          <span>
            {ask.kind === 'count' ? 'Definir horarios habituales' : 'Cambiar la forma de indicarlo'}
          </span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      ) : null}

      {props.onUnquantified ? (
        <button type="button" className={styles.altActionRow} onClick={props.onUnquantified}>
          <span>Sin horario ni duración por ahora</span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      ) : null}

      {!modeStep ? (
        <div className={styles.actionDock}>
          {!canSave ? (
            <p className={styles.note} id="foundation-activity-missing" style={{ margin: 0 }}>
              Indica días y una duración, o una hora de inicio y de fin, para guardar.
            </p>
          ) : null}
          <Button
            variant="primary"
            size="lg"
            block
            disabled={!canSave}
            aria-describedby={!canSave ? 'foundation-activity-missing' : undefined}
            onClick={props.onNext}
          >
            Guardar y continuar
          </Button>
        </div>
      ) : null}

      <BottomSheet
        open={indexOpen}
        onOpenChange={setIndexOpen}
        title="Estado de tus actividades"
        description={`${configuredList.length} configuradas, 1 activa y ${pendingList.length} pendientes.`}
      >
        <div className={styles.indexSheetBody}>
          <div>
            <p className={styles.indexGroupTitle}>Activa</p>
            <ul className={styles.indexList}>
              <li>
                <button type="button" className={styles.indexRowBtn} aria-current="step" onClick={() => setIndexOpen(false)}>
                  <span>{presentActivityName(activity)}</span>
                  <span>Editando</span>
                </button>
              </li>
            </ul>
          </div>

          {pendingList.length > 0 ? (
            <div>
              <p className={styles.indexGroupTitle}>Pendientes ({pendingList.length})</p>
              <ul className={styles.indexList}>
                {pendingList.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={styles.indexRowBtn}
                      onClick={() => {
                        setIndexOpen(false);
                        props.onJump(item.id);
                      }}
                    >
                      <span>{presentActivityName(item)}</span>
                      <span style={{ color: 'var(--v3-ink-muted)', fontSize: '12.5px' }}>Pendiente</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {configuredList.length > 0 ? (
            <div>
              <p className={styles.indexGroupTitle}>Configuradas ({configuredList.length})</p>
              <ul className={styles.indexList}>
                {configuredList.map((item) => {
                  const part = scheduleContribution(item);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={styles.indexRowBtn}
                        onClick={() => {
                          setIndexOpen(false);
                          props.onJump(item.id);
                        }}
                      >
                        <span className={styles.catalogRowLeft}>
                          <Check size={14} color="var(--v3-success)" aria-hidden="true" />
                          <span>{presentActivityName(item)}</span>
                        </span>
                        <span className={styles.tabular} style={{ fontSize: '13px', color: 'var(--v3-ink-2)' }}>
                          {formatMinutes(part.reserved + part.estimated)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </BottomSheet>
    </section>
  );
}

/* ─── 7. Adaptive Weekly Map Scene (Flexible-First Representation when 0 Clocked Blocks!) ─── */

export function MapScene({
  draft,
  onEdit,
  onBack,
  onNext,
}: {
  draft: Draft;
  onEdit: (id: string, rangeId?: string | null) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const projection = projectAgenda(draft.activities);
  const [day, setDay] = useState(1);
  const allFlexible = projection.clockedMinutes === 0;
  const [showEmptyGrid, setShowEmptyGrid] = useState(false);
  const [openPending, setOpenPending] = useState(allFlexible);
  const [openWeekly, setOpenWeekly] = useState(allFlexible);
  const slice = projection.days.find((row) => row.day === day);

  const pendingTotal = projection.pendingCounts.reduce((sum, row) => sum + row.minutes, 0);
  const weeklyTotal = projection.weeklyHours.reduce((sum, row) => sum + row.minutes, 0);
  const flexPct = Math.min(100, (projection.describedMinutes / WEEK_MINUTES) * 100);

  const configuredFlex = draft.activities
    .filter((item) => item.configured && item.role !== 'metric' && item.incorporation === 'INCORPORATED')
    .map((item) => {
      const part = scheduleContribution(item);
      return { item, total: part.reserved + part.estimated };
    })
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <section className={`${styles.scene} ${styles.sceneWide}`}>
      <FoundationTop back={onBack} step="4 de 5. Tu mapa semanal" stage={4} />

      {allFlexible ? (
        <>
          <div>
            <h1 className={styles.screenTitle}>Tu semana tiene una estructura flexible.</h1>
            <p className={styles.note} style={{ marginTop: '4px' }}>
              Conoces cuánto tiempo dedicas a tus actividades, aunque no siempre ocurran a la misma hora.
            </p>
          </div>

          <div className={styles.flexSummaryCard}>
            <p className={styles.flexHeroLine}>
              <strong>{formatMinutes(projection.describedMinutes)}</strong>
              <span>descritas en la semana</span>
            </p>
            <div className={styles.budgetBar} role="img" aria-label={`${formatMinutes(projection.unscheduledMinutes)} flexibles`}>
              <i className={styles.budgetSeg} data-part="flex" style={{ width: `${flexPct}%` }} />
            </div>
            <div className={styles.budgetMetaRow}>
              <span className={styles.budgetConfirmed}>{formatMinutes(projection.unscheduledMinutes)} flexibles</span>
              <span className={styles.budgetConfirmed}>{formatMinutes(projection.undescribedMinutes)} sin describir, no es tiempo libre</span>
            </div>
          </div>

          <h2 className={styles.sectionTitle}>Tu tiempo habitual</h2>
          <ul className={styles.breakdownList}>
            {configuredFlex.map(({ item, total }) => {
              const color = typeColor(item.type);
              return (
                <li key={item.id} className={styles.breakdownItem}>
                  <button type="button" className={styles.breakdownBtn} onClick={() => onEdit(item.id)}>
                    <span className={styles.breakdownLeft}>
                      <span style={{ color, display: 'inline-flex' }}>
                        <TypeMark type={item.type} catalogKey={item.catalogKey} size={17} />
                      </span>
                      <span>
                        <strong>{presentActivityName(item)}</strong>
                        <small>{reviewActivitySummary(item)}</small>
                      </span>
                    </span>
                    <span className={styles.breakdownVal}>{formatMinutes(total)}</span>
                  </button>
                  <div className={styles.barTrack}>
                    <i className={styles.barFill} style={{ width: `${Math.min(100, (total / WEEK_MINUTES) * 100)}%`, background: color }} />
                  </div>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            className={styles.altActionRow}
            aria-expanded={showEmptyGrid}
            onClick={() => setShowEmptyGrid((v) => !v)}
          >
            <span>{showEmptyGrid ? 'Ocultar cuadrícula horaria' : 'Consultar cuadrícula horaria'}</span>
            {showEmptyGrid ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </button>

          {showEmptyGrid ? (
            <WeeklyTimeline activities={draft.activities} activeDay={day} onSelectDay={setDay} interactionMode="preview" />
          ) : null}

          <p className={styles.note}>Podrás asignar días u horarios más adelante si lo necesitas.</p>
        </>
      ) : (
        <>
          <div>
            <h1 className={styles.screenTitle}>Así se organiza tu semana.</h1>
            <p className={styles.note} style={{ marginTop: '4px' }}>
              {formatMinutes(projection.clockedMinutes)} con horario fijo y {formatMinutes(projection.unscheduledMinutes)} flexibles. Los espacios sin bloque no equivalen necesariamente a tiempo libre.
            </p>
          </div>

          <WeeklyTimeline
            activities={draft.activities}
            activeDay={day}
            onSelectDay={setDay}
            interactionMode="preview"
          />

          <div className={styles.rowHead}>
            <h2 className={styles.sectionTitle}>{DAY_LABEL[day]}</h2>
            <span className={styles.note}>
              {slice ? `${formatMinutes(slice.clockedMinutes)} con horario` : ''}
            </span>
          </div>

          {slice && slice.clock.length > 0 ? (
            <ul className={styles.itemList}>
              {slice.clock.map((row) => {
                const owner = draft.activities.find((item) => item.id === row.activityId);
                const color = typeColor(owner?.type ?? 'other');
                const interval =
                  row.piece === 'until'
                    ? `00:00 a ${row.label}`
                    : row.piece === 'from'
                      ? `${row.label} a 24:00`
                      : row.label;
                const sub =
                  row.piece === 'until'
                    ? 'Desde la noche anterior'
                    : row.piece === 'from'
                      ? 'Continúa mañana'
                      : formatMinutes(row.minutes);
                const matchedRange = (() => {
                  if (owner?.role === 'rest' && owner.schedule.kind === 'clock' && owner.schedule.ranges.length > 1) {
                    const idx = owner.schedule.ranges.findIndex((r) => {
                      const rs = parseClock(r.start);
                      const re = parseClock(r.end);
                      if (rs === null || re === null) return false;
                      const ov = r.spansNextDay || re <= rs;
                      if (!ov) return row.order >= rs && row.order + row.minutes <= re;
                      return (row.order >= rs && row.order + row.minutes <= 1440) || (row.order >= 0 && row.order + row.minutes <= re);
                    });
                    if (idx >= 0) {
                      const found = owner.schedule.ranges[idx]!;
                      return { id: found.id, title: restRangeTitle(found, idx, owner.schedule.ranges.length) };
                    }
                  }
                  return null;
                })();
                const rowTitle = matchedRange?.title ?? presentNameByRaw(row.name, owner?.catalogKey);
                return (
                  <li key={row.key}>
                    <button type="button" className={styles.itemRowBtn} onClick={() => onEdit(row.activityId, matchedRange?.id)}>
                      <span
                        className={`${styles.iconBadge} ${styles.iconBadgeSm}`}
                        style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                      >
                        <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={16} />
                      </span>
                      <span className={styles.itemRowCopy}>
                        <strong>{rowTitle}</strong>
                        <small>{interval}, {sub}</small>
                      </span>
                      <span className={styles.itemRowRight}>
                        <span>Editar</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className={styles.infoCallout}>
              <p>Sin bloques con hora fija el {DAY_LABEL[day].toLowerCase()}.</p>
            </div>
          )}

          {slice && slice.open.length > 0 ? (
            <div className={styles.accordionCard}>
              <div className={styles.rowHead}>
                <span className={styles.sectionTitle}>Sin hora fija del {DAY_LABEL[day].toLowerCase()}</span>
                <span className={styles.accordionMeta}>{formatMinutes(slice.openMinutes)}</span>
              </div>
              <ul className={styles.itemList}>
                {slice.open.map((row) => {
                  const owner = draft.activities.find((item) => item.id === row.activityId);
                  const color = typeColor(owner?.type ?? 'other');
                  return (
                    <li key={row.key}>
                      <button type="button" className={styles.itemRowBtn} onClick={() => onEdit(row.activityId)}>
                        <span
                          className={`${styles.iconBadge} ${styles.iconBadgeSm}`}
                          style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                        >
                          <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={16} />
                        </span>
                        <span className={styles.itemRowCopy}>
                          <strong>{presentNameByRaw(row.name, owner?.catalogKey)}</strong>
                          <small>{row.detail}</small>
                        </span>
                        <span className={styles.itemRowRight}>
                          <b>{row.label}</b>
                          <span>Editar</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {projection.pendingCounts.length > 0 ? (
            <div className={styles.accordionCard}>
              <button
                type="button"
                className={styles.accordionBtn}
                aria-expanded={openPending}
                onClick={() => setOpenPending((v) => !v)}
              >
                <span>Sesiones por distribuir ({projection.pendingCounts.length})</span>
                <span className={styles.accordionMeta}>
                  {formatMinutes(pendingTotal)}
                  {openPending ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </span>
              </button>
              {openPending ? (
                <ul className={styles.itemList}>
                  {projection.pendingCounts.map((row) => {
                    const owner = draft.activities.find((item) => item.id === row.activityId);
                    const color = typeColor(owner?.type ?? 'other');
                    return (
                      <li key={row.key}>
                        <button type="button" className={styles.itemRowBtn} onClick={() => onEdit(row.activityId)}>
                          <span
                            className={`${styles.iconBadge} ${styles.iconBadgeSm}`}
                            style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                          >
                            <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={16} />
                          </span>
                          <span className={styles.itemRowCopy}>
                            <strong>{presentNameByRaw(row.name, owner?.catalogKey)}</strong>
                            <small>{row.label}, sin día asignado</small>
                          </span>
                          <span className={styles.itemRowRight}>
                            <b>{formatMinutes(row.minutes)}</b>
                            <span>Editar</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}

          {projection.weeklyHours.length > 0 ? (
            <div className={styles.accordionCard}>
              <button
                type="button"
                className={styles.accordionBtn}
                aria-expanded={openWeekly}
                onClick={() => setOpenWeekly((v) => !v)}
              >
                <span>Duración semanal sin día fijo ({projection.weeklyHours.length})</span>
                <span className={styles.accordionMeta}>
                  {formatMinutes(weeklyTotal)}
                  {openWeekly ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </span>
              </button>
              {openWeekly ? (
                <ul className={styles.itemList}>
                  {projection.weeklyHours.map((row) => {
                    const owner = draft.activities.find((item) => item.id === row.activityId);
                    const color = typeColor(owner?.type ?? 'other');
                    return (
                      <li key={row.key}>
                        <button type="button" className={styles.itemRowBtn} onClick={() => onEdit(row.activityId)}>
                          <span
                            className={`${styles.iconBadge} ${styles.iconBadgeSm}`}
                            style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                          >
                            <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={16} />
                          </span>
                          <span className={styles.itemRowCopy}>
                            <strong>{presentNameByRaw(row.name, owner?.catalogKey)}</strong>
                            <small>Duración semanal flexible</small>
                          </span>
                          <span className={styles.itemRowRight}>
                            <b>{formatMinutes(row.minutes)}</b>
                            <span>Editar</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <div className={styles.actionDock}>
        <Button variant="primary" size="lg" block onClick={onNext}>
          Ver mi tiempo en perspectiva
        </Button>
      </div>
    </section>
  );
}

/* ─── 8. 168-Hour Insight Scene (Relational Insights: Joint Rest+Work & Day Variance Bars) ─── */

type BreakdownTab = 'activities' | 'planning' | 'types' | 'commitment';

export function InsightScene(props: {
  draft: Draft;
  report: TimeReport;
  load: number;
  undescribed: number;
  excess: number;
  onAccept: (value: boolean) => void;
  onEdit: (id: string) => void;
  onAllowTogether?: (a: string, b: string) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [tab, setTab] = useState<BreakdownTab>('activities');
  const [showDetails, setShowDetails] = useState(false);
  const [focusSeg, setFocusSeg] = useState<string | null>(null);
  const blocked = props.excess > 0 && !props.draft.overloadAccepted;
  const pendingConflicts = props.report.conflicts;
  const configured = props.draft.activities
    .filter((item) => item.configured && item.role !== 'metric' && item.incorporation === 'INCORPORATED')
    .map((item) => {
      const part = scheduleContribution(item);
      return { item, declared: part.reserved + part.estimated };
    })
    .sort((a, b) => b.declared - a.declared);

  const overlapGap = Math.max(0, props.report.summedMinutes - (props.report.occupiedMinutes + props.report.estimatedMinutes));
  const insights = buildTimeInsights(props.draft.activities, props.report);

  const typeRows = Object.entries(props.report.byType)
    .map(([type, slice]) => ({
      key: type as ActivityType,
      label: TYPE_LABEL[type as ActivityType] ?? type,
      minutes: slice.reserved + slice.estimated,
      color: typeColor(type as ActivityType),
    }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  const commitmentRows = COMMITMENT_COPY.map((entry) => {
    const slice = props.report.byCommitment[entry.id];
    const minutes = slice ? slice.reserved + slice.estimated : 0;
    return { key: entry.id, label: entry.title, desc: entry.text, minutes };
  }).filter((row) => row.minutes > 0);

  const commitmentColors: Record<string, string> = {
    COMMITTED: '#ddb878',
    FLEXIBLE: '#8fb4cc',
    EXPLORATORY: '#9c9ee6',
  };

  const activeSegments =
    tab === 'activities' && overlapGap === 0 && props.excess === 0
      ? configured.map(({ item, declared }) => ({
          id: item.id,
          label: presentActivityName(item),
          minutes: declared,
          color: typeColor(item.type),
        }))
      : tab === 'types' && overlapGap === 0 && props.excess === 0
        ? typeRows.map((row) => ({
            id: row.key,
            label: row.label,
            minutes: row.minutes,
            color: row.color,
          }))
        : tab === 'commitment' && overlapGap === 0 && props.excess === 0
          ? commitmentRows.map((row) => ({
              id: row.key,
              label: row.label,
              minutes: row.minutes,
              color: commitmentColors[row.key] ?? '#ddb878',
            }))
          : undefined;

  const chartEyebrow =
    tab === 'planning' ? 'Con horario' : tab === 'types' ? 'Por tipo' : tab === 'commitment' ? 'Compromiso' : 'Tiempo descrito';
  const chartCenterMinutes = tab === 'planning' ? props.report.occupiedMinutes : props.load;

  return (
    <section className={`${styles.scene} ${styles.sceneWelcome}`}>
      <FoundationTop back={props.onBack} step="5 de 5 · Comprensión" stage={5} />

      <div>
        <h1 className={styles.screenTitle}>Así se distribuye tu semana</h1>
        <p className={styles.note} style={{ marginTop: '4px' }}>
          Según las actividades que has incluido.
        </p>
      </div>

      {showDetails ? (
        <div className={styles.tabStrip} role="tablist" aria-label="Perspectivas de distribución">
          {(
            [
              ['activities', 'Actividades'],
              ['planning', 'Planificación'],
              ['types', 'Tipos'],
              ['commitment', 'Compromiso'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? styles.tabPillOn : styles.tabPill}
              onClick={() => {
                setTab(id);
                setFocusSeg(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <div className={styles.insightGrid}>
        <div className={styles.insightCol}>
          <TimeDistributionChart
            occupied={props.report.occupiedMinutes}
            estimated={props.report.estimatedMinutes}
            load={props.load}
            undescribed={props.undescribed}
            excess={props.excess}
            segments={activeSegments}
            activeId={overlapGap === 0 ? focusSeg : null}
            onSelect={overlapGap === 0 ? setFocusSeg : undefined}
            eyebrow={chartEyebrow}
            centerMinutes={chartCenterMinutes}
          />

          {/* Relational Insight 1: Joint Rest + Work (only when overlap does not distort sum) */}
          {insights.restMinutes > 0 && insights.workMinutes > 0 && overlapGap === 0 ? (
            <div className={styles.jointBarCard}>
              <div className={styles.jointHead}>
                <Clock size={15} aria-hidden="true" />
                <span>Tu descanso y tu trabajo</span>
              </div>
              <div className={styles.jointMetric}>
                <strong>{formatMinutes(insights.restAndWorkMinutes)}</strong>
                <span>entre descanso y trabajo</span>
              </div>
              <div className={styles.budgetBar} aria-hidden="true">
                <i
                  className={styles.budgetSeg}
                  style={{ width: `${(insights.restMinutes / WEEK_MINUTES) * 100}%`, background: '#7a7cc9' }}
                />
                <i
                  className={styles.budgetSeg}
                  style={{ width: `${(insights.workMinutes / WEEK_MINUTES) * 100}%`, background: '#54829e' }}
                />
              </div>
              <div className={styles.budgetMetaRow}>
                <span className={styles.budgetConfirmed}>{formatMinutes(insights.restMinutes)} de descanso</span>
                <span className={styles.budgetConfirmed}>{formatMinutes(insights.workMinutes)} de trabajo</span>
              </div>
            </div>
          ) : null}

          {/* Relational Insight 2: Day-to-day clocked variance */}
          {insights.hasDayVariance ? (
            <div className={styles.dayVarianceCard} aria-label="Tus días no son iguales">
              <div className={styles.jointHead}>
                <Calendar size={15} aria-hidden="true" />
                <span>Tus días no son iguales</span>
              </div>
              <p className={styles.note}>Horas con horario habitual por día.</p>
              <div className={styles.dayVarianceGrid}>
                {insights.dayClocked.map(({ day, minutes }) => {
                  const pct = Math.min(100, (minutes / 1440) * 100);
                  const high = minutes >= 12 * 60;
                  return (
                    <div key={day} className={styles.dayVarianceCol}>
                      <span className={styles.dayVarianceVal}>{formatMinutes(minutes)}</span>
                      <div className={styles.dayVarianceTrack}>
                        <i
                          className={styles.dayVarianceFill}
                          style={{ height: `${Math.max(4, pct)}%`, background: high ? '#81a4ba' : '#7a7cc9' }}
                        />
                      </div>
                      <span className={styles.dayVarianceLabel}>{DAY_SHORT[day]}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : insights.observations.length > 0 ? (
            <ul className={styles.obsList} aria-label="Observaciones descriptivas">
              {insights.observations.map((text) => (
                <li key={text}>
                  <i className={styles.obsDot} aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className={styles.insightCol}>
          <h2 className={styles.sectionTitle}>Detalle de tu distribución</h2>

          {tab === 'activities' ? (
            <ul className={styles.breakdownList}>
              {configured.map(({ item, declared }) => {
                const color = typeColor(item.type);
                const pct = Math.min(100, (declared / WEEK_MINUTES) * 100);
                const highlighted = focusSeg === item.id;
                return (
                  <li
                    key={item.id}
                    className={styles.breakdownItem}
                    onMouseEnter={() => setFocusSeg(item.id)}
                    onMouseLeave={() => setFocusSeg(null)}
                    style={
                      highlighted
                        ? {
                            borderColor: `color-mix(in srgb, ${color} 55%, rgba(255,255,255,0.14))`,
                            background: `color-mix(in srgb, ${color} 10%, var(--v3-surface))`,
                          }
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      className={styles.breakdownBtn}
                      onFocus={() => setFocusSeg(item.id)}
                      onBlur={() => setFocusSeg(null)}
                      onClick={() => props.onEdit(item.id)}
                    >
                      <span className={styles.breakdownLeft}>
                        <span style={{ color, display: 'inline-flex' }}>
                          <TypeMark type={item.type} catalogKey={item.catalogKey} size={17} />
                        </span>
                        <span>
                          <strong>{presentActivityName(item)}</strong>
                          <small>{activityLineSummary(item)}</small>
                        </span>
                      </span>
                      <span className={styles.breakdownVal}>{formatMinutes(declared)}</span>
                    </button>
                    <div className={styles.barTrack}>
                      <i className={styles.barFill} style={{ width: `${pct}%`, background: color }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {tab === 'planning' ? (
            <div className={styles.panel}>
              <ul className={styles.breakdownList}>
                <li className={styles.breakdownItem}>
                  <div className={styles.rowHead}>
                    <strong>Con horario habitual</strong>
                    <span className={styles.breakdownVal}>{formatMinutes(props.report.occupiedMinutes)}</span>
                  </div>
                  <div className={styles.barTrack}>
                    <i className={styles.barFill} style={{ width: `${Math.min(100, (props.report.occupiedMinutes / WEEK_MINUTES) * 100)}%`, background: '#ebe6dc' }} />
                  </div>
                </li>
                <li className={styles.breakdownItem}>
                  <div className={styles.rowHead}>
                    <strong>Sin horario fijo (flexible)</strong>
                    <span className={styles.breakdownVal}>{formatMinutes(props.report.estimatedMinutes)}</span>
                  </div>
                  <div className={styles.barTrack}>
                    <i className={styles.barFill} style={{ width: `${Math.min(100, (props.report.estimatedMinutes / WEEK_MINUTES) * 100)}%`, background: '#ddb878' }} />
                  </div>
                </li>
                <li className={styles.breakdownItem}>
                  <div className={styles.rowHead}>
                    <strong>Tiempo total descrito</strong>
                    <span className={styles.breakdownVal}>{formatMinutes(props.report.summedMinutes)}</span>
                  </div>
                  <p className={styles.note}>
                    {overlapGap > 0
                      ? `Hay ${formatMinutes(overlapGap)} donde dos actividades coinciden. El reloj ocupado cuenta esos minutos una sola vez.`
                      : 'Tus actividades con horario no se cruzan entre sí.'}
                  </p>
                </li>
              </ul>
            </div>
          ) : null}

          {tab === 'types' ? (
            <ul className={styles.breakdownList}>
              {typeRows.map((row) => (
                <li key={row.key} className={styles.breakdownItem}>
                  <div className={styles.rowHead}>
                    <span className={styles.breakdownLeft}>
                      <span style={{ color: row.color, display: 'inline-flex' }}>
                        <TypeMark type={row.key} size={16} />
                      </span>
                      <strong>{row.label}</strong>
                    </span>
                    <span className={styles.breakdownVal}>{formatMinutes(row.minutes)}</span>
                  </div>
                  <div className={styles.barTrack}>
                    <i className={styles.barFill} style={{ width: `${Math.min(100, (row.minutes / WEEK_MINUTES) * 100)}%`, background: row.color }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {tab === 'commitment' ? (
            <ul className={styles.breakdownList}>
              {commitmentRows.map((row) => (
                <li key={row.key} className={styles.breakdownItem}>
                  <div className={styles.rowHead}>
                    <span>
                      <strong>{row.label}</strong>
                      <small style={{ display: 'block', color: 'var(--v3-ink-muted)', fontSize: '12.5px' }}>{row.desc}</small>
                    </span>
                    <span className={styles.breakdownVal}>{formatMinutes(row.minutes)}</span>
                  </div>
                  <div className={styles.barTrack}>
                    <i className={styles.barFill} style={{ width: `${Math.min(100, (row.minutes / WEEK_MINUTES) * 100)}%`, background: 'var(--v3-gold)' }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {pendingConflicts.length > 0 ? (
            <div className={styles.infoCallout} style={{ display: 'grid', gap: 8, borderColor: 'rgba(211, 164, 94, 0.35)' }}>
              <div className={styles.infoCalloutHead}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>
                  {pendingConflicts.length === 1
                    ? 'Hay 1 coincidencia por revisar'
                    : `Hay ${pendingConflicts.length} coincidencias por revisar`}
                </span>
              </div>
              {pendingConflicts.map((pair) => {
                const a = props.draft.activities.find((row) => row.id === pair.a);
                const b = props.draft.activities.find((row) => row.id === pair.b);
                if (!a || !b) return null;
                return (
                  <div key={`${pair.a}-${pair.b}`} style={{ display: 'grid', gap: 6 }}>
                    <p style={{ margin: 0 }}>
                      {presentActivityName(a)} y {presentActivityName(b)} coinciden {formatMinutes(pair.minutes)} a la semana.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button type="button" className={styles.inlineToggleBtn} onClick={() => props.onEdit(a.id)}>
                        Editar {presentActivityName(a)}
                      </button>
                      <button type="button" className={styles.inlineToggleBtn} onClick={() => props.onEdit(b.id)}>
                        Editar {presentActivityName(b)}
                      </button>
                      {props.onAllowTogether ? (
                        <button
                          type="button"
                          className={styles.inlineToggleBtn}
                          onClick={() => props.onAllowTogether?.(a.id, b.id)}
                        >
                          Pueden coincidir
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : overlapGap > 0 ? (
            <p className={styles.note} style={{ margin: 0 }}>
              Los horarios que coinciden ({formatMinutes(overlapGap)}) cuentan una sola vez en el total.
            </p>
          ) : null}

          {props.undescribed > 0 ? (
            <p className={styles.note} style={{ margin: 0 }}>
              {formatMinutes(props.undescribed)} todavía sin describir. No es tiempo disponible ni una meta por completar.
            </p>
          ) : null}

          <button
            type="button"
            className={styles.inlineToggleBtn}
            aria-expanded={showDetails}
            onClick={() => setShowDetails((prev) => !prev)}
            style={{ justifySelf: 'start' }}
          >
            {showDetails ? 'Ocultar distribución detallada' : 'Ver distribución detallada'}
          </button>

          {props.excess > 0 ? (
            <CheckboxField
              checked={props.draft.overloadAccepted}
              onCheckedChange={props.onAccept}
              label={`Tu semana suma ${formatMinutes(props.excess)} por encima de 168 h. Mantengo esta estimación por ahora.`}
            />
          ) : null}

          {props.report.undurationIds.length > 0 ? (
            <p className={styles.note} style={{ margin: 0 }}>
              {props.report.undurationIds.length === 1
                ? 'Hay 1 actividad sin duración. No ocupa horas hasta que la definas.'
                : `Hay ${props.report.undurationIds.length} actividades sin duración. No ocupan horas hasta que las definas.`}
            </p>
          ) : null}

          <div className={styles.actionDock}>
            {blocked ? (
              <p className={styles.note} id="foundation-insight-missing" style={{ margin: 0 }}>
                Marca que mantienes la estimación para seguir.
              </p>
            ) : null}
            <Button
              variant="primary"
              size="lg"
              block
              disabled={blocked}
              aria-describedby={blocked ? 'foundation-insight-missing' : undefined}
              onClick={props.onNext}
            >
              Revisar mi rutina
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function rangeIntersectsConflictClock(
  range: { start: string; end: string; spansNextDay: boolean },
  clockStr: string,
): boolean {
  const match = /^(\d{2}:\d{2})\s+a\s+(\d{2}:\d{2})$/.exec(clockStr.trim());
  if (!match) return false;
  const cStart = parseClock(match[1]!);
  const cEnd = parseClock(match[2]!);
  const rStart = parseClock(range.start);
  const rEnd = parseClock(range.end);
  if (cStart === null || cEnd === null || rStart === null || rEnd === null) return false;
  const overnight = range.spansNextDay || rEnd <= rStart;
  if (!overnight) return cStart < rEnd && cEnd > rStart;
  return (cStart < 1440 && cEnd > rStart) || (cStart < rEnd && cEnd > 0);
}

function reviewEntries(
  item: Activity,
  conflicts: ReturnType<typeof explainConflicts>,
) {
  const itemConflicts = conflicts.filter((row) => row.a === item.id || row.b === item.id);
  if (item.role === 'rest' && item.schedule.kind === 'clock' && item.schedule.ranges.length > 1) {
    return item.schedule.ranges.map((range, index) => {
      const start = parseClock(range.start);
      const end = parseClock(range.end);
      const overnight = range.spansNextDay || (start !== null && end !== null && end <= start);
      const each = start === null || end === null ? 0 : overnight ? (1440 - start) + end : end - start;
      const title = restRangeTitle(range, index, item.schedule.kind === 'clock' ? item.schedule.ranges.length : 1);
      const days = sleepNightsHeadline(range.days, overnight);
      const rangeHasConflict = itemConflicts.some((c) => rangeIntersectsConflictClock(range, c.clock));
      return {
        key: range.id,
        activityId: item.id,
        rangeId: range.id,
        title,
        summary: `${days}, ${range.start} a ${range.end}${overnight ? ', hasta el día siguiente' : ''}${rangeHasConflict ? '. Coincide con otro horario.' : ''}`,
        minutes: each * range.days.length as number | null,
      };
    });
  }
  const part = scheduleContribution(item);
  const isUnquantified = item.schedule.kind === 'unquantified';
  return [{
    key: item.id,
    activityId: item.id,
    rangeId: null as string | null,
    title: presentActivityName(item),
    summary: `${reviewActivitySummary(item)}${itemConflicts.length > 0 ? ' · Coincide con otro horario.' : ''}`,
    minutes: isUnquantified ? null : (part.reserved + part.estimated),
  }];
}

/* ─── 9. Review Scene ─── */

export function ReviewScene({
  draft,
  excess,
  onEdit,
  onAccept,
  onAllowTogether,
  onBack,
  onNext,
}: {
  draft: Draft;
  excess: number;
  onEdit: (id: string, rangeId?: string | null) => void;
  onAccept: (value: boolean) => void;
  onAllowTogether?: (a: string, b: string) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const report = analyzeWeek(draft.activities);
  const conflicts = explainConflicts(draft.activities, report.conflicts);
  const blocked = (excess > 0 && !draft.overloadAccepted) || conflicts.length > 0;
  const items = draft.activities.filter(
    (item) => item.configured && item.role !== 'metric' && item.incorporation === 'INCORPORATED',
  );

  return (
    <section className={`${styles.scene} ${styles.sceneWide}`}>
      <FoundationTop back={onBack} step="5 de 5 · Comprensión" stage={5} />

      <div>
        <h1 className={styles.screenTitle}>Revisa tu rutina habitual.</h1>
        <p className={styles.note} style={{ marginTop: '4px' }}>
          Pulsa cualquier actividad para ajustarla y volver aquí antes de confirmar.
        </p>
      </div>

      {conflicts.length > 0 ? (
        <div className={styles.infoCallout} role="alert">
          <div className={styles.infoCalloutHead}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>Horarios que coinciden</span>
          </div>
          {conflicts.map((row) => (
            <div key={`${row.a}-${row.b}-${row.clock}`} style={{ display: 'grid', gap: '8px', marginTop: '10px' }}>
              <p style={{ margin: 0 }}>{row.sentence}</p>
              <p className={styles.note} style={{ margin: 0 }}>
                Edita uno de los dos horarios, o indica que en tu vida pueden ocurrir a la vez.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <Button variant="secondary" onClick={() => onEdit(row.a)}>
                  {`Editar ${row.nameA}`}
                </Button>
                <Button variant="secondary" onClick={() => onEdit(row.b)}>
                  {`Editar ${row.nameB}`}
                </Button>
                {onAllowTogether ? (
                  <Button variant="ghost" onClick={() => onAllowTogether(row.a, row.b)}>
                    Pueden ocurrir a la vez
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <ul className={styles.itemList}>
        {items.flatMap((item) => reviewEntries(item, conflicts).map((row) => ({ ...row, item }))).map((row) => {
          const color = typeColor(row.item.type);
          return (
            <li key={row.key}>
              <button type="button" className={styles.itemRowBtn} onClick={() => onEdit(row.activityId, row.rangeId)}>
                <span
                  className={`${styles.iconBadge} ${styles.iconBadgeSm}`}
                  style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                >
                  <TypeMark type={row.item.type} catalogKey={row.item.catalogKey} size={16} />
                </span>
                <span className={styles.itemRowCopy}>
                  <strong>{row.title}</strong>
                  <small>{row.summary}</small>
                </span>
                <span className={styles.itemRowRight}>
                  {row.minutes !== null ? <b>{formatMinutes(row.minutes)}</b> : null}
                  <span>Editar</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {excess > 0 ? (
        <CheckboxField
          checked={draft.overloadAccepted}
          onCheckedChange={onAccept}
          label={`Mantengo esta estimación, aunque supere las 168 horas en ${formatMinutes(excess)}.`}
        />
      ) : null}

      <div className={styles.actionDock}>
        {blocked && conflicts.length === 0 ? (
          <p className={styles.note} id="foundation-review-missing" style={{ margin: 0 }}>
            Marca que mantienes la estimación para confirmar.
          </p>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          block
          disabled={blocked}
          aria-describedby={blocked && conflicts.length === 0 ? 'foundation-review-missing' : undefined}
          onClick={onNext}
        >
          {conflicts.length > 0
            ? 'Resuelve los horarios que coinciden'
            : excess > 0 && !draft.overloadAccepted
              ? 'Confirma que mantienes esta estimación'
              : 'Confirmar esta rutina'}
        </Button>
      </div>
    </section>
  );
}

/* ─── 10. Done Scene ─── */

export function DoneScene({
  count,
  loadMinutes,
  flexibleMinutes,
  activities = [],
  onNext,
}: {
  count: number;
  loadMinutes: number;
  flexibleMinutes?: number;
  activities?: Activity[];
  onNext: () => void;
}) {
  const projection = activities.length > 0 ? projectAgenda(activities) : null;
  const flex = flexibleMinutes ?? (projection ? projection.unscheduledMinutes : 0);
  const legendTypes = Array.from(
    new Map(
      activities
        .filter((a) => a.configured && a.incorporation === 'INCORPORATED' && a.role !== 'metric' && a.schedule.kind === 'clock')
        .map((a) => [a.type, { label: presentActivityName(a), color: typeColor(a.type) }]),
    ).values(),
  ).slice(0, 4);

  return (
    <section className={`${styles.scene} ${styles.doneScene}`}>
      <RevealBlock delay={0}>
        <div className={styles.brandRow} style={{ justifyContent: 'center' }}>
          <img src="/brand/mk-shield.png" alt="" width={28} height={30} />
          <span className={styles.brandWord}>Maximus Kratos</span>
        </div>
      </RevealBlock>

      <RevealBlock delay={0.08}>
        <p className={styles.kicker}>Ya tienes un punto de partida</p>
        <h1 className={styles.heroTitle} style={{ marginTop: '6px' }}>
          Tu rutina está lista para empezar.
        </h1>
        <p className={styles.lead} style={{ marginTop: '8px' }}>
          Reconociste actividades que forman parte de tu vida. Puedes ajustar horarios, añadir actividades o explorar cambios cuando quieras.
        </p>
      </RevealBlock>

      {activities.length > 0 ? (() => {
        const recognized = activities.filter(
          (a) => a.configured && a.incorporation === 'INCORPORATED' && a.role !== 'metric',
        );
        const hasQuantified = loadMinutes > 0;
        return (
          <RevealBlock delay={0.14} className={styles.weekPreviewCard}>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '10px' }} aria-label="Actividades reconocidas">
              {recognized.slice(0, 6).map((act) => {
                const part = scheduleContribution(act);
                const mins = part.reserved + part.estimated;
                const displayName =
                  act.role === 'rest' && mins === 0 ? 'Descanso irregular' : presentActivityName(act);
                return (
                  <li
                    key={act.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      fontSize: '14.5px',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '9px', color: 'var(--color-text, #f3f0ea)', fontWeight: 600 }}>
                      <Check size={15} color="#80c5a5" strokeWidth={2.5} aria-hidden="true" />
                      {displayName}
                    </span>
                    {mins > 0 ? (
                      <span style={{ fontSize: '12.5px', color: 'var(--color-text-secondary, #b8bac0)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatMinutes(mins)}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {recognized.length > 6 ? (
              <p className={styles.note} style={{ margin: '6px 0 0' }}>
                {`Y ${recognized.length - 6} actividades más en tu rutina habitual.`}
              </p>
            ) : null}
            {!hasQuantified ? (
              <p
                className={styles.note}
                style={{
                  margin: '10px 0 0',
                  paddingTop: '10px',
                  borderTop: '1px solid rgba(243, 240, 234, 0.08)',
                }}
              >
                Sin duración indicada. Puedes organizar fechas cuando quieras.
              </p>
            ) : null}
          </RevealBlock>
        );
      })() : null}

      {projection && loadMinutes > 0 ? (() => {
        const clockedMinutes = Math.max(0, loadMinutes - flex);
        return (
          <RevealBlock delay={0.2} className={styles.weekPreviewCard}>
            <div className={styles.weekPreviewHead}>
              <strong className={styles.weekPreviewTitle} style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                <AnimatedMinutes minutes={loadMinutes} durationMs={640} />
              </strong>
              <span className={styles.weekPreviewSub}>
                {clockedMinutes > 0 && flex > 0
                  ? `${formatMinutes(clockedMinutes)} con horario en el mapa · ${formatMinutes(flex)} flexibles sin hora fija`
                  : 'descritas como punto de partida'}
              </span>
            </div>
            {clockedMinutes > 0 ? (
              <div className={styles.weekPreviewCols} aria-label="Resumen visual de tu semana construida">
                {projection.days.map((day) => (
                  <div key={day.day} className={styles.weekPreviewCol}>
                    <span className={styles.weekPreviewDay}>{DAY_SHORT[day.day]}</span>
                    <div className={styles.weekPreviewTrack}>
                      {day.clock.map((row) => {
                        const act = activities.find((a) => a.id === row.activityId);
                        const color = typeColor(act?.type ?? 'other');
                        const top = Math.max(0, Math.min(100, (row.order / 1440) * 100));
                        const height = Math.max(4, Math.min(100 - top, (row.minutes / 1440) * 100));
                        return (
                          <i
                            key={row.key}
                            className={styles.weekPreviewBlock}
                            style={{ top: `${top}%`, height: `${height}%`, background: color }}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {legendTypes.length > 0 ? (
              <div className={styles.weekPreviewLegend}>
                {legendTypes.map((entry) => (
                  <span key={entry.label}>
                    <i style={{ background: entry.color }} />
                    {entry.label}
                  </span>
                ))}
              </div>
            ) : null}
            {flex > 0 ? (
              <p className={styles.note} style={{ margin: '8px 0 0', fontSize: '12.5px' }}>
                Las actividades flexibles forman parte de tu punto de partida aunque todavía no tengan una hora fija en el mapa.
              </p>
            ) : null}
          </RevealBlock>
        );
      })() : null}

      {loadMinutes > 0 ? (
        <RevealBlock delay={0.28} className={styles.doneStats}>
          <div className={styles.doneStatCard}>
            <strong>{count}</strong>
            <span>Actividades habituales</span>
          </div>
          <div className={styles.doneStatCard}>
            <strong>{flex > 0 ? formatMinutes(flex) : formatMinutes(loadMinutes)}</strong>
            <span>{flex > 0 ? 'Sin horario fijo' : 'con horario o duración'}</span>
          </div>
        </RevealBlock>
      ) : null}

      <RevealBlock delay={0.36}>
        <ul className={styles.doneList}>
          <li>
            <Calendar size={16} aria-hidden="true" />
            <span>
              <strong>Organiza tus próximos días</strong>
              <br />
              Tu rutina es el punto de partida para cada semana concreta.
            </span>
          </li>
          <li>
            <Compass size={16} aria-hidden="true" />
            <span>
              <strong>Descubre qué quieres transformar</strong>
              <br />
              Explora los ámbitos, tu dirección y diseña cambios a tu ritmo.
            </span>
          </li>
        </ul>
      </RevealBlock>

      <RevealBlock delay={0.44} className={styles.actionDock}>
        <Button variant="primary" size="lg" block onClick={onNext}>
          Entrar a Maximus Kratos
          <ArrowRight size={17} aria-hidden="true" />
        </Button>
      </RevealBlock>
    </section>
  );
}
