import { describe, expect, it } from 'vitest';
import { detectProspectiveOverlap, proposedEndInfo, type OverlapCandidate } from '@/lib/next-week-overlap';

describe('next-week-overlap (V11.8.1 Priority A)', () => {
  const baseSessions: OverlapCandidate[] = [
    {
      key: 'work-mon',
      activityTitle: 'Trabajo',
      plannedDay: '2026-12-14',
      plannedStart: '10:00',
      plannedEnd: '17:00',
      spansNextDay: false,
      nominalMinutes: 420,
    },
    {
      key: 'sleep-mon',
      activityTitle: 'Descanso',
      tramoLabel: 'Descanso nocturno',
      plannedDay: '2026-12-14',
      plannedStart: '23:00',
      plannedEnd: '07:00',
      spansNextDay: true,
      nominalMinutes: 480,
    },
    {
      key: 'sleep-tue',
      activityTitle: 'Descanso',
      tramoLabel: 'Descanso nocturno',
      plannedDay: '2026-12-15',
      plannedStart: '23:00',
      plannedEnd: '07:00',
      spansNextDay: true,
      nominalMinutes: 480,
    },
    {
      key: 'siesta-tue',
      activityTitle: 'Descanso',
      tramoLabel: 'Siesta',
      plannedDay: '2026-12-15',
      plannedStart: '17:00',
      plannedEnd: '18:00',
      spansNextDay: false,
      nominalMinutes: 60,
    },
  ];

  it('detects 3h overnight overlap (Mar 15 19:00 -> Mié 16 02:00 vs Descanso nocturno 23:00 -> 07:00)', () => {
    const ov = detectProspectiveOverlap(baseSessions[0]!, '2026-12-15', '19:00', baseSessions);
    expect(ov).not.toBeNull();
    expect(ov!.title).toBe('Descanso nocturno');
    expect(ov!.overlapStartIso).toBe('2026-12-15');
    expect(ov!.overlapStartClock).toBe('23:00');
    expect(ov!.overlapEndIso).toBe('2026-12-16');
    expect(ov!.overlapEndClock).toBe('02:00');
    expect(ov!.overlapMinutes).toBe(180);
    expect(ov!.spansNextDay).toBe(true);

    const end = proposedEndInfo('2026-12-15', '19:00', 420);
    expect(end).toEqual({ endClock: '02:00', endIso: '2026-12-16', spansNextDay: true });
  });

  it('treats exact contiguous boundaries [10:00, 17:00) and [17:00, 18:00) as zero overlap', () => {
    const ov = detectProspectiveOverlap(baseSessions[0]!, '2026-12-15', '10:00', baseSessions);
    expect(ov).toBeNull();
  });

  it('detects overlap with previous day overnight tail (Mar 15 05:00 -> 07:00 vs Lun 14 23:00 -> Mar 15 07:00)', () => {
    const shortBlock: OverlapCandidate = {
      key: 'run-tue',
      activityTitle: 'Correr',
      plannedDay: '2026-12-14',
      plannedStart: '08:00',
      plannedEnd: '09:00',
      nominalMinutes: 60,
    };
    const ov = detectProspectiveOverlap(shortBlock, '2026-12-15', '05:00', [...baseSessions, shortBlock]);
    expect(ov).not.toBeNull();
    expect(ov!.title).toBe('Descanso nocturno');
    expect(ov!.overlapStartIso).toBe('2026-12-15');
    expect(ov!.overlapStartClock).toBe('05:00');
    expect(ov!.overlapEndClock).toBe('06:00');
    expect(ov!.overlapMinutes).toBe(60);
  });

  it('excludes only the moved source occurrence itself', () => {
    const ov = detectProspectiveOverlap(baseSessions[0]!, '2026-12-14', '10:00', baseSessions);
    expect(ov).toBeNull();
  });

  it('skips mutually compatible activities (F11: authorized Work + Meals)', () => {
    const work: OverlapCandidate = {
      key: 'work-tue',
      activityId: 'act-work',
      exclusive: true,
      compatibleWith: ['act-meal'],
      activityTitle: 'Trabajo',
      plannedDay: '2026-12-15',
      plannedStart: '10:00',
      plannedEnd: '18:00',
      nominalMinutes: 480,
    };
    const meal: OverlapCandidate = {
      key: 'meal-tue',
      activityId: 'act-meal',
      exclusive: true,
      compatibleWith: ['act-work'],
      activityTitle: 'Comidas',
      plannedDay: '2026-12-15',
      plannedStart: '14:00',
      plannedEnd: '15:00',
      nominalMinutes: 60,
    };
    expect(detectProspectiveOverlap(work, '2026-12-15', '10:00', [work, meal])).toBeNull();
  });
});
