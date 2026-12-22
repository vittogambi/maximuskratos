import { describe, expect, it } from 'vitest';
import {
  buildExportPreview,
  collectLifeEvents,
  collectLifeEventsDetailed,
  collectPlanEvents,
  lifeOccurrenceUid,
  parseExportFlags,
  parseExportWeekStart,
  planPlacementUid,
  renderExportCalendar,
  selectExportEvents,
  type ExportPlanWeek,
  type ExportWeek,
} from '../src/journey/life/calendar-export';
import { escapeIcalText, foldIcalLine, renderCalendar } from '../src/journey/life/icalendar';
import type { PolicyRow } from '../src/journey/life/policy';
import { classifyWallClock, zonedCivilToUtc } from '../src/journey/life/time';

function policy(partial: Partial<PolicyRow> = {}): PolicyRow {
  return {
    id: 'pol-1',
    activityId: 'act-1',
    revision: 1,
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    title: 'Trabajo',
    typeKey: 'work',
    territory: null,
    commitment: 'REQUIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    exclusive: true,
    schedule: { version: 1, lines: [] },
    ...partial,
  };
}

function realizedWeek(overrides: Partial<ExportWeek> = {}): ExportWeek {
  return {
    mode: 'REALIZED',
    weekStart: '2026-12-21',
    activities: [
      {
        id: 'act-1',
        policies: [policy()],
        occurrences: [
          {
            id: 'occ-1',
            plannedDay: '2026-12-21',
            plannedStart: '09:00',
            plannedEnd: '17:00',
            spansNextDay: false,
            status: 'EXPECTED',
          },
        ],
      },
    ],
    ...overrides,
  };
}

function planWeek(overrides: Partial<ExportPlanWeek> = {}): ExportPlanWeek {
  return {
    weekStart: '2026-12-21',
    actions: [{ actionId: 'actn-1', title: 'Caminar', minutesPerOccasion: 30 }],
    placementsByActionId: {
      'actn-1': [{ id: 'p1', day: 1, time: { kind: 'AT', start: '18:30' } }],
    },
    ...overrides,
  };
}

function unfold(ics: string): string {
  return ics.replace(/\r\n[ \t]/g, '');
}

describe('icalendar', () => {
  it('escapes commas, accents stay, and newlines become \\n', () => {
    expect(escapeIcalText('Café, té; nota\\n')).toContain('Café');
    expect(escapeIcalText('a,b')).toBe('a\\,b');
    expect(escapeIcalText('linea\notra')).toBe('linea\\notra');
  });

  it('folds long lines on octet boundaries', () => {
    const folded = foldIcalLine(`SUMMARY:${'á'.repeat(80)}`);
    expect(folded).toContain('\r\n ');
    for (const line of folded.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    }
  });

  it('writes a valid empty calendar', () => {
    const ics = renderCalendar([]);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('END:VCALENDAR\r\n');
    expect(ics).not.toContain('BEGIN:VEVENT');
  });
});

describe('calendar export assembly', () => {
  it('rejects invalid dates, non Mondays and unknown flags', () => {
    expect(() => parseExportWeekStart('2026-02-31')).toThrow();
    expect(() => parseExportWeekStart('2026-12-22')).toThrow();
    expect(parseExportWeekStart('2026-12-21')).toBe('2026-12-21');
    expect(() => parseExportFlags({ life: 'yes' })).toThrow();
    expect(() => parseExportFlags({ life: '0', plans: '0' })).toThrow();
    expect(parseExportFlags({ life: '1', plans: '0', generic: '1' })).toEqual({
      life: true,
      plans: false,
      generic: true,
    });
  });

  it('exports realized timed occurrences and skips preview, flexible and cancelled rows', () => {
    const preview = realizedWeek({
      mode: 'FORECAST',
      activities: [{ id: 'act-1', policies: [policy()], occurrences: realizedWeek().activities[0].occurrences }],
    });
    expect(collectLifeEvents(preview)).toEqual([]);

    const mixed = realizedWeek({
      activities: [
        {
          id: 'act-1',
          policies: [policy()],
          occurrences: [
            {
              id: 'occ-flex',
              plannedDay: '2026-12-22',
              plannedStart: null,
              plannedEnd: null,
              spansNextDay: false,
              status: 'EXPECTED',
            },
            {
              id: 'occ-cancel',
              plannedDay: '2026-12-23',
              plannedStart: '10:00',
              plannedEnd: '11:00',
              spansNextDay: false,
              status: 'CANCELLED',
            },
            {
              id: 'occ-ok',
              plannedDay: '2026-12-21',
              plannedStart: '09:00',
              plannedEnd: '10:00',
              spansNextDay: false,
              status: 'EXPECTED',
            },
          ],
        },
        {
          id: 'wish',
          policies: [policy({ activityId: 'wish', incorporation: 'ASPIRATIONAL', title: 'Deseo' })],
          occurrences: [
            {
              id: 'occ-wish',
              plannedDay: '2026-12-21',
              plannedStart: '08:00',
              plannedEnd: '08:30',
              spansNextDay: false,
              status: 'EXPECTED',
            },
          ],
        },
      ],
    });
    const events = collectLifeEvents(mixed);
    expect(events).toHaveLength(1);
    expect(events[0].uid).toBe(lifeOccurrenceUid('occ-ok'));
  });

  it('keeps a midnight crossing as one event', () => {
    const week = realizedWeek({
      activities: [
        {
          id: 'sleep',
          policies: [policy({ activityId: 'sleep', title: 'Dormir' })],
          occurrences: [
            {
              id: 'occ-sleep',
              plannedDay: '2026-12-21',
              plannedStart: '23:00',
              plannedEnd: '07:00',
              spansNextDay: true,
              status: 'EXPECTED',
            },
          ],
        },
      ],
    });
    const events = collectLifeEvents(week);
    expect(events).toHaveLength(1);
    expect(events[0].endUtc).toBeGreaterThan(events[0].startUtc);
    expect(events[0].endUtc - events[0].startUtc).toBe(8 * 3600_000);
  });

  it('exports several plan sessions on the same day and skips untimed placements', () => {
    const plans = planWeek({
      placementsByActionId: {
        'actn-1': [
          { id: 'p1', day: 1, time: { kind: 'AT', start: '08:00' } },
          { id: 'p2', day: 1, time: { kind: 'AT', start: '18:00' } },
          { id: 'p2', day: 1, time: { kind: 'ANY' } },
        ],
      },
    });
    const events = collectPlanEvents('2026-12-21', plans);
    expect(events).toHaveLength(2);
    expect(events[0].uid).not.toBe(events[1].uid);
  });

  it('builds opaque plan UIDs from week, action and placement, not from the title', () => {
    const first = planPlacementUid('2026-12-21', 'actn-1', 'p1');
    const renamed = planPlacementUid('2026-12-21', 'actn-1', 'p1');
    const otherAction = planPlacementUid('2026-12-21', 'actn-2', 'p1');
    expect(first).toBe(renamed);
    expect(first).not.toBe(otherAction);
    expect(first.startsWith('mk-plan-')).toBe(true);
    expect(first).not.toContain('actn-1');
    expect(first).not.toContain('Caminar');
  });

  it('keeps linked life and plan events because the link is not occurrence identity', () => {
    const links = [{ planActionId: 'actn-1', lifeActivityId: 'act-1' }];
    const both = selectExportEvents(realizedWeek(), planWeek(), links, { life: true, plans: true, generic: false });
    expect(both).toHaveLength(2);
    expect(selectExportEvents(realizedWeek(), planWeek(), links, { life: true, plans: false, generic: false })).toHaveLength(1);
    expect(selectExportEvents(realizedWeek(), planWeek(), links, { life: false, plans: true, generic: false })).toHaveLength(1);

    const twoSessions = planWeek({
      placementsByActionId: {
        'actn-1': [
          { id: 'p1', day: 1, time: { kind: 'AT', start: '18:30' } },
          { id: 'p2', day: 1, time: { kind: 'AT', start: '20:00' } },
        ],
      },
    });
    expect(selectExportEvents(realizedWeek(), twoSessions, links, { life: true, plans: true, generic: false })).toHaveLength(3);
  });

  it('does not dedupe unrelated events that share a title or day', () => {
    const week = realizedWeek({
      activities: [
        {
          id: 'act-1',
          policies: [policy({ title: 'Caminar' })],
          occurrences: [
            {
              id: 'occ-1',
              plannedDay: '2026-12-21',
              plannedStart: '18:30',
              plannedEnd: '19:00',
              spansNextDay: false,
              status: 'EXPECTED',
            },
          ],
        },
      ],
    });
    const events = selectExportEvents(week, planWeek(), [], { life: true, plans: true, generic: false });
    expect(events).toHaveLength(2);
  });

  it('reports preview emptiness and still counts plan sessions', () => {
    const preview = buildExportPreview(
      { mode: 'FORECAST', weekStart: '2026-12-21', activities: [] },
      planWeek(),
      [],
    );
    expect(preview.previewOnly).toBe(true);
    expect(preview.lifeCount).toBe(0);
    expect(preview.planCount).toBe(1);
    expect(preview.emptyReason).toBeNull();

    const emptyPreview = buildExportPreview(
      { mode: 'VIRTUAL', weekStart: '2026-12-14', activities: [] },
      { weekStart: '2026-12-14', actions: [], placementsByActionId: {} },
      [],
    );
    expect(emptyPreview.emptyReason).toBe('preview');
  });

  it('renders privacy titles, keeps UID stable, and omits private fields', () => {
    const events = selectExportEvents(realizedWeek(), planWeek(), [], { life: true, plans: true, generic: true });
    const first = renderExportCalendar(events, true, Date.UTC(2026, 11, 22, 12, 0, 0));
    const second = renderExportCalendar(events, false, Date.UTC(2026, 11, 22, 13, 0, 0));
    const unfolded = unfold(first);
    expect(unfolded).toContain('SUMMARY:Actividad');
    expect(unfolded).toContain('SUMMARY:Sesión de plan');
    expect(unfolded).not.toContain('Trabajo');
    expect(unfold(second)).toContain(`UID:${lifeOccurrenceUid('occ-1')}`);
    expect(unfold(first)).toContain(`UID:${lifeOccurrenceUid('occ-1')}`);
    expect(unfolded).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    expect(unfolded.toLowerCase()).not.toContain('reflex');
    expect(unfolded).not.toContain('userId');
  });

  it('escapes titles with accents, commas and line breaks', () => {
    const week = realizedWeek({
      activities: [
        {
          id: 'act-1',
          policies: [policy({ title: 'Café, té\nnota' })],
          occurrences: realizedWeek().activities[0].occurrences,
        },
      ],
    });
    const ics = unfold(renderExportCalendar(collectLifeEvents(week), false, Date.UTC(2026, 11, 22)));
    expect(ics).toContain('SUMMARY:Café\\, té\\nnota');
  });

  it('uses Santiago DST helpers for a spring-forward overnight and skips nonexistent clocks', () => {
    expect(classifyWallClock('2026-09-06', 0)).toBe('nonexistent');
    const start = zonedCivilToUtc('2026-09-05', 22 * 60);
    const end = zonedCivilToUtc('2026-09-06', 6 * 60);
    expect(end - start).toBe(7 * 3600_000);

    const week = realizedWeek({
      weekStart: '2026-08-31',
      activities: [
        {
          id: 'sleep',
          policies: [policy({ activityId: 'sleep', title: 'Dormir', effectiveFrom: '2026-01-01' })],
          occurrences: [
            {
              id: 'occ-dst',
              plannedDay: '2026-09-05',
              plannedStart: '22:00',
              plannedEnd: '06:00',
              spansNextDay: true,
              status: 'EXPECTED',
            },
            {
              id: 'occ-gap',
              plannedDay: '2026-09-06',
              plannedStart: '00:30',
              plannedEnd: '01:30',
              spansNextDay: false,
              status: 'EXPECTED',
            },
          ],
        },
      ],
    });
    const collected = collectLifeEventsDetailed(week);
    expect(collected.events.map((event) => event.uid)).toEqual([lifeOccurrenceUid('occ-dst')]);
    expect(collected.events[0].endUtc - collected.events[0].startUtc).toBe(7 * 3600_000);
    expect(collected.omittedClock).toBe(1);
    const preview = buildExportPreview(week, { weekStart: '2026-08-31', actions: [], placementsByActionId: {} }, []);
    expect(preview.lifeCount).toBe(1);
    expect(preview.omittedLifeClock).toBe(1);
  });

  it('skips plan sessions without a positive duration', () => {
    const events = collectPlanEvents(
      '2026-12-21',
      planWeek({ actions: [{ actionId: 'actn-1', title: 'Caminar', minutesPerOccasion: 0 }] }),
    );
    expect(events).toEqual([]);
  });
});
