import { randomUUID } from 'node:crypto';
import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service';
import { JourneyClock } from '../src/journey/journey-clock';
import { FoundationAccessGuard } from '../src/journey/life/foundation.guard';
import { FoundationService } from '../src/journey/life/foundation.service';
import { assertAuthorizedLifeDatabase } from '../src/journey/life/life-slice-gate';
import { LifeService } from '../src/journey/life/life.service';
import { gymSchedule } from '../src/journey/life/schedule';
import { evaluateDraft, parseDraftPayload, type DraftPayload } from '../src/journey/life/foundation-draft';
import { refuseLifeMutationDatabase } from './refuse-life-mutation-database';

refuseLifeMutationDatabase(process.env.MK_LIFE_SUITE_URL);
process.env.DATABASE_URL = process.env.MK_LIFE_SUITE_URL;
process.env.MK_LIFE_DATABASE = new URL(process.env.MK_LIFE_SUITE_URL ?? '').pathname.replace(/^\//, '');
process.env.MK_LIFE_SUITE = '1';
process.env.MK_LIFE_SLICE = '1';
process.env.MK_CLOCK_DAY = '2026-12-07';

assertAuthorizedLifeDatabase(process.env.DATABASE_URL);

const days = [1, 2, 3, 4, 5, 6, 7];

function activity(partial: Record<string, unknown>) {
  return {
    catalogKey: null,
    reviewGroup: 'transit_other',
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
    ...partial,
  };
}

function acceptancePayload(): DraftPayload {
  return parseDraftPayload({
    step: 5,
    view: 'week',
    focusDay: 1,
    skippedGroups: ['relations'],
    overloadAccepted: false,
    activities: [
      activity({
        id: 'sleep',
        catalogKey: 'sleep',
        name: 'Dormir',
        typeKey: 'sleep',
        role: 'rest',
        commitment: 'NON_NEGOTIABLE',
        schedule: { kind: 'duration', days, minutes: 450 },
      }),
      activity({
        id: 'work',
        name: 'Trabajo principal',
        typeKey: 'work',
        commitment: 'REQUIRED',
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'work', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
        },
      }),
      activity({
        id: 'freelance',
        name: 'Proyecto freelance',
        typeKey: 'work',
        schedule: { kind: 'weekly_hours', minutes: 480 },
      }),
      activity({
        id: 'gym',
        catalogKey: 'gym',
        name: 'Gimnasio',
        typeKey: 'sport',
        schedule: {
          kind: 'weekly_count',
          times: 3,
          minutesEach: 60,
          daysAllowed: [1, 2, 3, 4, 5],
          moment: 'evening',
          anchors: [{ id: 'g1', day: 1, start: '18:00', end: '19:00', spansNextDay: false }],
        },
      }),
      activity({
        id: 'football',
        catalogKey: 'football',
        name: 'Fútbol',
        typeKey: 'sport',
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'fb', days: [7], start: '11:00', end: '13:00', spansNextDay: false }],
        },
      }),
      activity({
        id: 'cook',
        catalogKey: 'cook',
        name: 'Cocinar',
        typeKey: 'food',
        schedule: { kind: 'duration', days, minutes: 30 },
      }),
      activity({
        id: 'italian',
        name: 'Aprender italiano',
        typeKey: 'learning',
        incorporation: 'ASPIRATIONAL',
        configured: false,
        schedule: { kind: 'unset' },
      }),
    ],
    metrics: [
      {
        id: 'water',
        catalogKey: 'water',
        title: 'Consumo de agua',
        unit: 'ml',
        aggregation: 'sum',
        period: 'daily',
        targetOp: 'at_least',
        targetValue: 2500,
        tracking: 'REQUIRED',
      },
    ],
  });
}

let prisma: PrismaService;
let foundation: FoundationService;
let life: LifeService;

async function user(tag: string, role: 'USER' | 'ADMIN' = 'USER') {
  return prisma.user.create({
    data: { email: `${tag}.${randomUUID()}@fixtures.mk.invalid`, passwordHash: 'x', role },
  });
}

describe('foundation persist', () => {
  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const clock = new JourneyClock();
    foundation = new FoundationService(prisma, clock);
    life = new LifeService(prisma, clock);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('creates and recovers a draft without writing activities or occurrences', async () => {
    const account = await user('draft');
    const first = await foundation.read(account.id);
    expect(first.confirmed).toBe(false);
    expect(first.revision).toBe(0);
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    expect(saved.revision).toBe(1);
    expect(saved.realizationCount).toBe(0);
    expect(saved.occurrenceCount).toBe(0);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(0);
    const again = await foundation.read(account.id);
    expect(again.revision).toBe(1);
    expect(again.payload.activities).toHaveLength(7);
    expect(again.payload.metrics).toHaveLength(1);
    expect(again.payload.skippedGroups).toEqual(['relations']);
  });

  it('rejects a stale revision instead of overwriting', async () => {
    const account = await user('rev');
    await foundation.read(account.id);
    await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    await expect(
      foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() }),
    ).rejects.toMatchObject({ code: 'CONFLICT_REVISION' });
  });

  it('hides another account draft', async () => {
    const a = await user('own');
    const b = await user('other');
    await foundation.read(a.id);
    await foundation.save(a.id, { expectedRevision: 0, payload: acceptancePayload() });
    const other = await foundation.read(b.id);
    expect(other.payload.activities).toHaveLength(0);
  });

  it('rejects an insufficient confirmation and a blocking conflict', async () => {
    const account = await user('insuf');
    await foundation.read(account.id);
    const empty = parseDraftPayload({ step: 5, activities: [], metrics: [] });
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: empty });
    await expect(
      foundation.confirm(account.id, { commandKey: 'c', expectedRevision: saved.revision }),
    ).rejects.toMatchObject({ code: 'FOUNDATION_INSUFFICIENT' });
    const conflicted = parseDraftPayload({
      step: 5,
      activities: [
        activity({
          id: 'sleep',
          typeKey: 'sleep',
          role: 'rest',
          name: 'Dormir',
          schedule: { kind: 'duration', days, minutes: 450 },
        }),
        activity({
          id: 'work',
          typeKey: 'work',
          name: 'Trabajo',
          schedule: {
            kind: 'clock',
            ranges: [{ id: 'w', days: [1], start: '09:00', end: '17:00', spansNextDay: false }],
          },
        }),
        activity({
          id: 'gym',
          typeKey: 'sport',
          name: 'Gym',
          schedule: {
            kind: 'clock',
            ranges: [{ id: 'g', days: [1], start: '15:00', end: '16:00', spansNextDay: false }],
          },
        }),
      ],
      metrics: [],
    });
    const next = await foundation.save(account.id, { expectedRevision: saved.revision, payload: conflicted });
    await expect(
      foundation.confirm(account.id, { commandKey: 'c2', expectedRevision: next.revision }),
    ).rejects.toMatchObject({ code: 'FOUNDATION_INSUFFICIENT' });
  });

  it('confirms in one transaction, stays idempotent and does not materialize a week', async () => {
    const account = await user('ok');
    await prisma.personalPlan.create({
      data: {
        userId: account.id,
        title: 'Plan previo',
        outcome: 'Seguir entrenando',
        criterionText: 'Lo veo en la semana',
        criterionStatus: 'CONFIRMED',
        status: 'ACTIVE',
        stage: 'ACTIVE',
        territory: 'MENTALIDAD',
      },
    });
    await foundation.read(account.id);
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    const confirmed = await foundation.confirm(account.id, { commandKey: 'confirm', expectedRevision: saved.revision });
    expect(confirmed.confirmed).toBe(true);
    expect(confirmed.realizationCount).toBe(0);
    expect(confirmed.occurrenceCount).toBe(0);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(7);
    expect(await prisma.lifeMetricConfig.count({ where: { userId: account.id } })).toBe(1);
    expect(await prisma.lifeFoundation.count({ where: { userId: account.id } })).toBe(1);
    expect(await prisma.personalPlan.count({ where: { userId: account.id } })).toBe(1);
    const replay = await foundation.confirm(account.id, { commandKey: 'confirm', expectedRevision: saved.revision });
    expect(replay.foundationId).toBe(confirmed.foundationId);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(7);
    const template = await life.readTemplate(account.id);
    expect(template.incorporatedCount).toBe(6);
    expect(template.wishCount).toBe(1);
    expect(template.figures.reservedMinutes).toBe(43 * 60);
    expect(template.figures.estimatedMinutes).toBe(66 * 60);
    expect(template.realizationCount).toBe(0);
    expect(await foundation.access(account.id)).toMatchObject({ allowed: true, reason: 'confirmed' });
    const welcome = await prisma.$queryRaw<Array<{ welcome_state: { status?: string } | null }>>`
      SELECT welcome_state FROM users WHERE id = ${account.id}
    `;
    expect(welcome[0]?.welcome_state).toMatchObject({ status: 'skipped' });
  });

  it('rolls back a forced failure in the middle of confirm', async () => {
    const account = await user('fail');
    await foundation.read(account.id);
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    foundation.failConfirmAfter = 'activities';
    await expect(
      foundation.confirm(account.id, { commandKey: 'boom', expectedRevision: saved.revision }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    foundation.failConfirmAfter = null;
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(0);
    expect(await prisma.lifeMetricConfig.count({ where: { userId: account.id } })).toBe(0);
    expect(await prisma.lifeFoundation.count({ where: { userId: account.id } })).toBe(0);
  });

  it('serializes two concurrent confirms into one foundation', async () => {
    const account = await user('race');
    await foundation.read(account.id);
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    const [a, b] = await Promise.all([
      foundation.confirm(account.id, { commandKey: 'same', expectedRevision: saved.revision }),
      foundation.confirm(account.id, { commandKey: 'same', expectedRevision: saved.revision }),
    ]);
    expect(a.foundationId).toBe(b.foundationId);
    expect(await prisma.lifeFoundation.count({ where: { userId: account.id } })).toBe(1);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(7);
  });

  it('keeps a single foundation when concurrent confirms use different command keys', async () => {
    const account = await user('keys');
    await foundation.read(account.id);
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    const [a, b] = await Promise.all([
      foundation.confirm(account.id, { commandKey: 'one', expectedRevision: saved.revision }),
      foundation.confirm(account.id, { commandKey: 'two', expectedRevision: saved.revision }),
    ]);
    expect(a.foundationId).toBe(b.foundationId);
    expect(await prisma.lifeFoundation.count({ where: { userId: account.id } })).toBe(1);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(7);
    expect(await prisma.lifeMetricConfig.count({ where: { userId: account.id } })).toBe(1);
  });

  it('does not leave a partial confirm when a save races the confirmation', async () => {
    const account = await user('save-race');
    await foundation.read(account.id);
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    const settled = await Promise.allSettled([
      foundation.save(account.id, { expectedRevision: saved.revision, payload: acceptancePayload() }),
      foundation.confirm(account.id, { commandKey: 'race-save', expectedRevision: saved.revision }),
    ]);
    const confirmed = await prisma.lifeFoundation.count({ where: { userId: account.id } });
    const activities = await prisma.lifeActivity.count({ where: { userId: account.id } });
    const metrics = await prisma.lifeMetricConfig.count({ where: { userId: account.id } });
    if (confirmed === 1) {
      expect(activities).toBe(7);
      expect(metrics).toBe(1);
    } else {
      expect(confirmed).toBe(0);
      expect(activities).toBe(0);
      expect(metrics).toBe(0);
    }
    expect(settled).toHaveLength(2);
  });

  it('imports existing activities without duplicating them on confirm', async () => {
    const previous = process.env.MK_LIFE_LAB;
    process.env.MK_LIFE_LAB = '1';
    const account = await user('exist');
    await life.createActivity(account.id, {
      commandKey: 'gym',
      catalogKey: 'gym',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      incorporation: 'INCORPORATED',
      schedule: gymSchedule(),
    });
    const draft = await foundation.read(account.id);
    expect(draft.payload.activities.some((row) => row.catalogKey === 'gym')).toBe(true);
    const payload = acceptancePayload();
    payload.activities = payload.activities.map((row) =>
      row.catalogKey === 'gym'
        ? { ...row, existingActivityId: draft.payload.activities.find((item) => item.catalogKey === 'gym')!.existingActivityId }
        : row,
    );
    try {
      const saved = await foundation.save(account.id, { expectedRevision: draft.revision, payload });
      await foundation.confirm(account.id, { commandKey: 'c', expectedRevision: saved.revision });
      expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(7);
    } finally {
      process.env.MK_LIFE_LAB = previous;
    }
  });

  it('does not invent Monday obligations when confirming on Wednesday', async () => {
    const previous = process.env.MK_CLOCK_DAY;
    process.env.MK_CLOCK_DAY = '2026-12-09';
    const account = await user('wed');
    try {
      await foundation.read(account.id);
      const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
      await foundation.confirm(account.id, { commandKey: 'c', expectedRevision: saved.revision });
      const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
      const work = opened.activities.find((row) => row.policy?.title === 'Trabajo principal');
      const daysPlanned = (work?.occurrences ?? []).map((row) => row.plannedDay).filter(Boolean);
      expect(daysPlanned.some((day) => day === '2026-12-07' || day === '2026-12-08')).toBe(false);
      expect(daysPlanned).toContain('2026-12-09');
    } finally {
      process.env.MK_CLOCK_DAY = previous;
    }
  });

  it('allows administrators and blocks unconfirmed members', async () => {
    const previousLab = process.env.MK_LIFE_LAB;
    delete process.env.MK_LIFE_LAB;
    try {
      const member = await user('mem');
      const admin = await user('adm', 'ADMIN');
      expect(await foundation.access(member.id)).toMatchObject({ allowed: false, reason: 'foundation' });
      expect(await foundation.access(admin.id)).toMatchObject({ allowed: true, reason: 'admin' });
      const guard = new FoundationAccessGuard(prisma, new Reflector());
      const ctx = (userId?: string) =>
        ({
          getHandler: () => ({}),
          getClass: () => ({}),
          switchToHttp: () => ({ getRequest: () => ({ user: userId ? { sub: userId } : undefined }) }),
        }) as ExecutionContext;
      await expect(guard.canActivate(ctx())).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(guard.canActivate(ctx(member.id))).rejects.toBeInstanceOf(ForbiddenException);
      expect(await guard.canActivate(ctx(admin.id))).toBe(true);
      const account = await user('gok');
      await foundation.read(account.id);
      const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
      await foundation.confirm(account.id, { commandKey: 'gok', expectedRevision: saved.revision });
      expect(await guard.canActivate(ctx(account.id))).toBe(true);
      expect(await foundation.access(account.id)).toMatchObject({ allowed: true, reason: 'confirmed' });
    } finally {
      if (previousLab == null) delete process.env.MK_LIFE_LAB;
      else process.env.MK_LIFE_LAB = previousLab;
    }
  });

  it('confirms a variable rest routine without a fixed clock', async () => {
    const account = await user('flex');
    await foundation.read(account.id);
    const payload = parseDraftPayload({
      step: 5,
      activities: [
        activity({
          id: 'sleep',
          typeKey: 'sleep',
          role: 'rest',
          name: 'Dormir',
          schedule: { kind: 'duration', days, minutes: 450 },
        }),
        activity({
          id: 'a',
          name: 'Uno',
          typeKey: 'work',
          schedule: { kind: 'weekly_hours', minutes: 120 },
        }),
        activity({
          id: 'b',
          name: 'Dos',
          typeKey: 'sport',
          schedule: { kind: 'weekly_count', times: 2, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] },
        }),
      ],
      metrics: [],
    });
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload });
    const confirmed = await foundation.confirm(account.id, { commandKey: 'flex', expectedRevision: saved.revision });
    expect(confirmed.confirmed).toBe(true);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(3);
    expect(await prisma.lifeWeekRealization.count({ where: { userId: account.id } })).toBe(0);
  });

  it('does not write realizations while evaluating a draft', async () => {
    const account = await user('preview');
    await foundation.read(account.id);
    const saved = await foundation.save(account.id, { expectedRevision: 0, payload: acceptancePayload() });
    evaluateDraft(saved.payload);
    expect(await prisma.lifeWeekRealization.count({ where: { userId: account.id } })).toBe(0);
    expect(await prisma.lifeOccurrence.count({ where: { activity: { userId: account.id } } })).toBe(0);
  });
});
