import { describe, expect, it } from 'vitest';
import { parseCommitments, WeekPlanInputError } from '../src/journey/week-plan/week-plan';
import {
  extractPendingDomainEvents,
  selectContinuityReading,
  type ContinuityFacts,
} from '../src/journey/continuity';

describe('M9 CommitmentException parsing & validation', () => {
  it('accepts SKIP and OVERRIDE exceptions and preserves sorted order', () => {
    const parsed = parseCommitments([
      {
        id: 'c-work',
        kind: 'WORK',
        label: 'Trabajo',
        days: [1, 2, 3, 4, 5],
        time: { kind: 'AT', start: '09:00', end: '18:00' },
        exceptions: [
          { day: 5, kind: 'SKIP' },
          { day: 3, kind: 'OVERRIDE', label: 'Trabajo remoto', time: { kind: 'AT', start: '10:00', end: '17:00' } },
        ],
      },
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed![0]!.exceptions).toEqual([
      { day: 3, kind: 'OVERRIDE', label: 'Trabajo remoto', time: { kind: 'AT', start: '10:00', end: '17:00' } },
      { day: 5, kind: 'SKIP' },
    ]);
  });

  it('rejects duplicate exception days or invalid day numbers', () => {
    expect(() =>
      parseCommitments([
        {
          id: 'c-work',
          kind: 'WORK',
          label: 'Trabajo',
          days: [1, 2],
          time: { kind: 'AT', start: '09:00', end: '18:00' },
          exceptions: [
            { day: 2, kind: 'SKIP' },
            { day: 2, kind: 'SKIP' },
          ],
        },
      ]),
    ).toThrow(WeekPlanInputError);

    expect(() =>
      parseCommitments([
        {
          id: 'c-work',
          kind: 'WORK',
          label: 'Trabajo',
          days: [1],
          time: { kind: 'AT', start: '09:00', end: '18:00' },
          exceptions: [{ day: 8, kind: 'SKIP' }],
        },
      ]),
    ).toThrow(WeekPlanInputError);
  });
});

describe('M9 Continuity schedule conflict & reminder digest invalidation', () => {
  const baseFacts: ContinuityFacts = {
    today: '2026-11-23',
    weekStart: '2026-11-23',
    helpPreference: 'ACOMPANADO',
    health: {
      illness: 'NO',
      injuryHistory: 'NO',
      injuryLimitsNow: false,
      medication: 'NO',
      pain: 'NO',
      medicalLimit: 'NO',
      conversationUnsafe: false,
    },
    plans: [
      {
        id: 'plan-1',
        title: 'Caminar 30 min',
        territory: 'SALUD_FISICA',
        stage: 'ACTIVE',
        isFocus: true,
        purposeRevisionId: null,
        linkKind: null,
        createdAt: '2026-11-20T00:00:00Z',
        reviewAt: null,
        checkAt: null,
        outcomeKind: 'QUALITATIVE',
        criterionConfirmed: true,
        hasEvidence: false,
        hasNumericMeasure: false,
        weeklyMinutes: 90,
        actionTags: [],
        linkedInWeekPlanActionIds: [],
        fixedWeekdays: [1],
        scheduledTodayTime: '18:00',
        hasFlexibleActions: false,
        weekCounts: null,
        pausedThisWeek: false,
        contextReadingIds: [],
      },
    ],
    week: {
      weekStart: '2026-11-23',
      hasConfirmedOrganization: true,
      hasOpenDraft: false,
      reviewDueWeekStart: null,
      reviewDueTime: null,
      organizationPrepareNext: null,
      organizationReviewUpdatedAt: null,
      declaredCapacityMinutes: 180,
      commitmentMinutes: null,
      restDays: [7],
      organizationDigest: 'wp-1:3',
      overlapSummaries: ['Trabajo y Reunión médica'],
    },
    currentPurpose: null,
    ikigai: null,
    daysSinceLastRecord: 0,
    hadPlannedOccasions: true,
    recognizedReadings: [],
    dismissals: [],
  };

  it('surfaces deterministic WEEK_SCHEDULE_CONFLICT with read-only writes, declared alternatives only, and dismissible options', () => {
    const withAlt: ContinuityFacts = {
      ...baseFacts,
      week: { ...baseFacts.week, declaredAlternatives: ['Mover bloque a la tarde'] },
    };
    const reading = selectContinuityReading(withAlt);
    expect(reading.primary?.type).toBe('WEEK_SCHEDULE_CONFLICT');
    expect(reading.primary?.writes).toEqual([]);
    expect(reading.primary?.dismissible).toBe(true);
    expect(reading.primary?.because).toContain('Trabajo y Reunión médica');
    expect(reading.primary?.alternatives).toContain('Alternativa que declaraste: Mover bloque a la tarde');
  });

  it('suppresses SCHEDULED_ACTION_TODAY when all actions for today are already resolved', () => {
    const resolvedFacts: ContinuityFacts = {
      ...baseFacts,
      plans: [{ ...baseFacts.plans[0]!, hasPendingScheduledToday: false }],
    };
    const reading = selectContinuityReading(resolvedFacts);
    const ev = extractPendingDomainEvents(resolvedFacts, reading).find((e) => e.kind === 'SCHEDULED_ACTION_TODAY');
    expect(ev).toBeUndefined();
  });

  it('changes SCHEDULED_ACTION_TODAY expiresDigest when action time is rescheduled', () => {
    const reading1 = selectContinuityReading(baseFacts);
    const ev1 = extractPendingDomainEvents(baseFacts, reading1).find((e) => e.kind === 'SCHEDULED_ACTION_TODAY');
    expect(ev1?.dueTime).toBe('18:00');
    expect(ev1?.expiresDigest).toBe('act:plan-1:2026-11-23:18:00');

    const movedFacts: ContinuityFacts = {
      ...baseFacts,
      plans: [{ ...baseFacts.plans[0]!, scheduledTodayTime: '20:30' }],
    };
    const reading2 = selectContinuityReading(movedFacts);
    const ev2 = extractPendingDomainEvents(movedFacts, reading2).find((e) => e.kind === 'SCHEDULED_ACTION_TODAY');
    expect(ev2?.dueTime).toBe('20:30');
    expect(ev2?.expiresDigest).toBe('act:plan-1:2026-11-23:20:30');
    expect(ev2?.expiresDigest).not.toBe(ev1?.expiresDigest);
  });
});
