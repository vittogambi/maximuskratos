import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service';
import { JourneyClock } from '../src/journey/journey-clock';
import { LifeError } from '../src/journey/life/errors';
import { assertAuthorizedLifeDatabase } from '../src/journey/life/life-slice-gate';
import { LifeService } from '../src/journey/life/life.service';
import { gymSchedule, mixedHabitualSchedule, sleepSchedule, wishSchedule, workSchedule } from '../src/journey/life/schedule';
import { refuseLifeMutationDatabase } from './refuse-life-mutation-database';

refuseLifeMutationDatabase(process.env.MK_LIFE_SUITE_URL);
process.env.DATABASE_URL = process.env.MK_LIFE_SUITE_URL;
process.env.MK_LIFE_DATABASE = new URL(process.env.MK_LIFE_SUITE_URL ?? '').pathname.replace(/^\//, '');
process.env.MK_LIFE_SUITE = '1';
process.env.MK_LIFE_SLICE = '1';
process.env.MK_LIFE_LAB = '1';
process.env.MK_CLOCK_DAY = '2026-12-07';

assertAuthorizedLifeDatabase(process.env.DATABASE_URL);

function isoDay(value: Date | string): string {
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

const gymBody = {
  title: 'Gimnasio',
  typeKey: 'sport',
  commitment: 'DESIRED',
  tracking: 'OPTIONAL',
  incorporation: 'INCORPORATED',
  schedule: gymSchedule(),
};

let prisma: PrismaService;
let life: LifeService;

async function user(tag: string) {
  return prisma.user.create({
    data: { email: `${tag}.${randomUUID()}@fixtures.mk.invalid`, passwordHash: 'x' },
  });
}

describe('life persist', () => {
  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    life = new LifeService(prisma, new JourneyClock());
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('creates gym, projects, anchors, reloads, moves and unanchors without ActionRecord', async () => {
    const account = await user('gym');
    const created = await life.createActivity(account.id, { commandKey: 'c1', ...gymBody });
    expect(created.activities).toHaveLength(1);
    const opened = await life.openWeek(account.id, { commandKey: 'c2', weekStart: '2026-12-07' });
    const activity = opened.activities[0];
    expect(activity.occurrences).toHaveLength(3);
    const first = activity.occurrences[0];
    const placed = await life.placeOccurrence(account.id, first.id, {
      commandKey: 'c3',
      expectedRevision: first.revision,
      day: '2026-12-07',
      start: '19:00',
    });
    const gym = placed.activities[0];
    expect(gym.figures.reservedMinutes).toBe(60);
    expect(gym.figures.estimatedMinutes).toBe(120);
    expect(gym.figures.totalMinutes).toBe(180);
    const ids = gym.occurrences.map((row) => row.id);
    const reloaded = await life.readSnapshot(account.id);
    expect(reloaded.activities[0].id).toBe(gym.id);
    expect(reloaded.activities[0].occurrences.map((row) => row.id)).toEqual(ids);
    expect(reloaded.activities[0].policy?.id).toBe(gym.policy?.id);
    const moved = await life.moveOccurrence(account.id, ids[0], {
      commandKey: 'c4',
      expectedRevision: reloaded.activities[0].occurrences[0].revision,
      day: '2026-12-08',
      start: '19:00',
    });
    expect(moved.activities[0].occurrences[0].id).toBe(ids[0]);
    expect(moved.activities[0].occurrences[0].slot).toBe(0);
    expect(moved.activities[0].figures.totalMinutes).toBe(180);
    const clear = await life.unanchorOccurrence(account.id, ids[0], {
      commandKey: 'c5',
      expectedRevision: moved.activities[0].occurrences[0].revision,
    });
    expect(clear.activities[0].figures.reservedMinutes).toBe(0);
    expect(clear.activities[0].figures.estimatedMinutes).toBe(180);
    expect(clear.activities[0].occurrences.map((row) => row.id)).toEqual(ids);
    const again = await life.readSnapshot(account.id);
    expect(again.activities[0].occurrences.map((row) => row.id)).toEqual(ids);
    const records = await prisma.actionRecord.count();
    const plans = await prisma.personalPlan.count({ where: { userId: account.id } });
    expect(plans).toBe(0);
    expect(records).toBe(0);
  });

  it('persists mixed habitual as one activity with 60 reserved and 120 estimated', async () => {
    const account = await user('mix');
    await life.createActivity(account.id, {
      commandKey: 'mix',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      incorporation: 'INCORPORATED',
      schedule: mixedHabitualSchedule(),
    });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    expect(opened.activities).toHaveLength(1);
    expect(opened.activities[0].occurrences).toHaveLength(3);
    expect(opened.activities[0].figures).toMatchObject({
      reservedMinutes: 60,
      estimatedMinutes: 120,
      totalMinutes: 180,
    });
  });

  it('returns the original command result after the resource revision advanced', async () => {
    const account = await user('idem');
    const first = await life.createActivity(account.id, { commandKey: 'same', ...gymBody });
    const second = await life.createActivity(account.id, { commandKey: 'same', ...gymBody });
    expect(second).toEqual(first);
    await expect(life.createActivity(account.id, { commandKey: 'same', ...gymBody, title: 'Otro' })).rejects.toMatchObject({
      code: 'COMMAND_MISMATCH',
    });
  });

  it('rejects a stale policy revision and does not retry it', async () => {
    const account = await user('rev');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const id = created.activities[0].id;
    await life.revisePolicy(account.id, id, {
      commandKey: 'b',
      expectedPolicyRevision: 1,
      tracking: 'REQUIRED',
    });
    await expect(
      life.revisePolicy(account.id, id, {
        commandKey: 'c',
        expectedPolicyRevision: 1,
        tracking: 'NONE',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT_REVISION' });
  });

  it('hides another account as not found', async () => {
    const a = await user('own');
    const b = await user('other');
    const created = await life.createActivity(a.id, { commandKey: 'a', ...gymBody });
    await expect(
      life.revisePolicy(b.id, created.activities[0].id, { commandKey: 'x', expectedPolicyRevision: 1, tracking: 'REQUIRED' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('adds a late activity to an open week without duplicating', async () => {
    const account = await user('late');
    await life.createActivity(account.id, { commandKey: 'a', title: 'Correr', typeKey: 'sport', commitment: 'DESIRED', tracking: 'NONE', incorporation: 'INCORPORATED', schedule: gymSchedule() });
    await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const late = await life.createActivity(account.id, { commandKey: 'gym', ...gymBody });
    expect(late.activities[1].occurrences).toHaveLength(3);
    const replay = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    expect(replay.activities).toHaveLength(1);
    const again = await life.openWeek(account.id, { commandKey: 'open-again', weekStart: '2026-12-07' });
    expect(again.activities[1].occurrences).toHaveLength(3);
  });

  it('rejects placing Monday after a Wednesday create', async () => {
    process.env.MK_CLOCK_DAY = '2026-12-09';
    const clock = new JourneyClock();
    const service = new LifeService(prisma, clock);
    const account = await user('wed');
    const created = await service.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const opened = await service.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const occ = opened.activities[0].occurrences[0];
    await expect(
      service.placeOccurrence(account.id, occ.id, {
        commandKey: 'place',
        expectedRevision: occ.revision,
        day: '2026-12-07',
        start: '19:00',
      }),
    ).rejects.toMatchObject({ code: 'DAY_NOT_PLACEABLE' });
    process.env.MK_CLOCK_DAY = '2026-12-07';
    expect(created.activities[0].id).toBeTruthy();
  });

  it('serializes concurrent opens of the same week', async () => {
    const account = await user('race');
    await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const [x, y] = await Promise.all([
      life.openWeek(account.id, { commandKey: 'open-a', weekStart: '2026-12-07' }),
      life.openWeek(account.id, { commandKey: 'open-b', weekStart: '2026-12-07' }),
    ]);
    expect(x.activities[0].occurrences).toHaveLength(3);
    expect(y.activities[0].occurrences).toHaveLength(3);
    const count = await prisma.lifeOccurrence.count({ where: { activityId: x.activities[0].id } });
    expect(count).toBe(3);
  });

  it('rejects a policy overlap at commit and allows close then successor', async () => {
    const account = await user('sql');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const activityId = created.activities[0].id;
    const open = await prisma.lifePolicyVersion.findFirst({ where: { activityId, effectiveTo: null } });
    expect(open).toBeTruthy();
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.lifePolicyVersion.update({
          where: { id: open!.id },
          data: { effectiveTo: new Date('2026-12-15T00:00:00.000Z') },
        });
        await tx.lifePolicyVersion.create({
          data: {
            activityId,
            revision: 9,
            effectiveFrom: new Date('2026-12-10T00:00:00.000Z'),
            title: 'Solape',
            typeKey: 'sport',
            commitment: 'DESIRED',
            tracking: 'OPTIONAL',
            incorporation: 'INCORPORATED',
            schedule: gymSchedule() as object,
          },
        });
      }),
    ).rejects.toThrow();
    await prisma.$transaction(async (tx) => {
      await tx.lifePolicyVersion.update({
        where: { id: open!.id },
        data: { effectiveTo: new Date('2026-12-10T00:00:00.000Z') },
      });
      await tx.lifePolicyVersion.create({
        data: {
          activityId,
          revision: 2,
          effectiveFrom: new Date('2026-12-10T00:00:00.000Z'),
          title: 'Gimnasio',
          typeKey: 'sport',
          commitment: 'DESIRED',
          tracking: 'OPTIONAL',
          incorporation: 'INCORPORATED',
          schedule: gymSchedule() as object,
        },
      });
    });
    const versions = await prisma.lifePolicyVersion.findMany({ where: { activityId }, orderBy: { effectiveFrom: 'asc' } });
    expect(versions).toHaveLength(2);
  });

  it('rejects an occurrence that points at another activity policy', async () => {
    const a = await user('fk-a');
    const b = await user('fk-b');
    const left = await life.createActivity(a.id, { commandKey: 'a', ...gymBody });
    const right = await life.createActivity(b.id, { commandKey: 'b', ...gymBody });
    const policyB = right.activities[0].policy!.id;
    await expect(
      prisma.lifeOccurrence.create({
        data: {
          activityId: left.activities[0].id,
          policyId: policyB,
          weekStart: '2026-12-07',
          slot: 9,
          habitualKey: 'gym',
          lineOrdinal: 9,
          origin: 'PROJECTED',
          status: 'EXPECTED',
        },
      }),
    ).rejects.toThrow();
  });

  it('archives the same day without keeping live expectations', async () => {
    const account = await user('arch');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const archived = await life.archiveActivity(account.id, created.activities[0].id, {
      commandKey: 'arch',
      expectedPolicyRevision: 1,
    });
    expect(archived.activities[0].archivedAt).toBe('2026-12-07');
    expect(archived.activities[0].occurrences.filter((row) => row.status !== 'CANCELLED')).toHaveLength(0);
    const week = await life.readWeek(account.id, '2026-12-07');
    expect(week.mode).toBe('REALIZED');
    expect(week.activities[0].id).toBe(created.activities[0].id);
    const versions = await prisma.lifePolicyVersion.findMany({ where: { activityId: created.activities[0].id } });
    expect(versions).toHaveLength(1);
    expect(isoDay(versions[0].effectiveFrom)).toBe('2026-12-07');
    expect(isoDay(versions[0].effectiveTo)).toBe('2026-12-08');
    const live = await prisma.lifeOccurrence.count({
      where: { activityId: created.activities[0].id, status: { not: 'CANCELLED' } },
    });
    expect(live).toBe(0);
  });

  it('keeps a shielded execution when archiving and does not invent replacements', async () => {
    const account = await user('arch-exec');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const kept = opened.activities[0].occurrences[0];
    await prisma.lifeOccurrence.update({
      where: { id: kept.id },
      data: { shield: 'EXECUTED', plannedDay: '2026-12-07', nominalMinutes: 60 },
    });
    const archived = await life.archiveActivity(account.id, created.activities[0].id, {
      commandKey: 'arch',
      expectedPolicyRevision: 1,
    });
    const live = archived.activities[0].allOccurrences.filter((row) => row.status !== 'CANCELLED');
    expect(live.map((row) => row.id)).toEqual([kept.id]);
    expect(archived.activities[0].occurrences).toHaveLength(1);
  });

  it('incorporates an aspirational activity into an open week without a second activity', async () => {
    const account = await user('wish');
    const created = await life.createActivity(account.id, {
      commandKey: 'a',
      ...gymBody,
      incorporation: 'ASPIRATIONAL',
    });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    expect(opened.activities[0].occurrences).toHaveLength(0);
    const incorporated = await life.revisePolicy(account.id, created.activities[0].id, {
      commandKey: 'inc',
      expectedPolicyRevision: 1,
      incorporation: 'INCORPORATED',
    });
    expect(incorporated.activities).toHaveLength(1);
    expect(incorporated.activities[0].id).toBe(created.activities[0].id);
    expect(incorporated.activities[0].occurrences).toHaveLength(3);
  });

  it('changes tracking without regenerating occurrence ids', async () => {
    const account = await user('track');
    await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const ids = opened.activities[0].occurrences.map((row) => row.id);
    const slots = opened.activities[0].occurrences.map((row) => row.slot);
    const revised = await life.revisePolicy(account.id, opened.activities[0].id, {
      commandKey: 'track',
      expectedPolicyRevision: 1,
      tracking: 'REQUIRED',
    });
    expect(revised.activities[0].occurrences.map((row) => row.id)).toEqual(ids);
    expect(revised.activities[0].occurrences.map((row) => row.slot)).toEqual(slots);
    expect(await prisma.lifeOccurrence.count({ where: { activityId: opened.activities[0].id } })).toBe(3);
  });

  it('rejects opening a future week and leaves inserted future rows untouched', async () => {
    const account = await user('fut');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    await expect(life.openWeek(account.id, { commandKey: 'open-future', weekStart: '2026-12-14' })).rejects.toMatchObject({
      code: 'FUTURE_WEEK',
    });
    await prisma.lifeOccurrence.create({
      data: {
        activityId: created.activities[0].id,
        policyId: created.activities[0].policy!.id,
        weekStart: '2026-12-14',
        slot: 0,
        habitualKey: 'gym',
        lineOrdinal: 0,
        origin: 'PROJECTED',
        status: 'EXPECTED',
      },
    });
    const opened = await life.openWeek(account.id, { commandKey: 'open-now', weekStart: '2026-12-07' });
    const first = opened.activities[0].occurrences[0];
    await life.moveOccurrence(account.id, first.id, {
      commandKey: 'move',
      expectedRevision: first.revision,
      day: '2026-12-08',
      start: '19:00',
      exception: true,
    });
    const future = await prisma.lifeOccurrence.findMany({
      where: { activityId: created.activities[0].id, weekStart: '2026-12-14' },
    });
    expect(future).toHaveLength(1);
    expect(future[0].plannedDay).toBeNull();
  });

  it('allows two sport activities for the same user', async () => {
    const account = await user('two');
    const first = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const second = await life.createActivity(account.id, { commandKey: 'b', ...gymBody, title: 'Correr' });
    expect(first.activities[0].id).not.toBe(second.activities[1].id);
    expect(second.activities).toHaveLength(2);
    expect(new Set(second.activities.map((row) => row.policy?.typeKey))).toEqual(new Set(['sport']));
  });

  it('lets one concurrent policy edit win and rejects the other revision', async () => {
    const account = await user('polrace');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const id = created.activities[0].id;
    const results = await Promise.allSettled([
      life.revisePolicy(account.id, id, { commandKey: 'p1', expectedPolicyRevision: 1, tracking: 'REQUIRED' }),
      life.revisePolicy(account.id, id, { commandKey: 'p2', expectedPolicyRevision: 1, tracking: 'NONE' }),
    ]);
    const fulfilled = results.filter((row) => row.status === 'fulfilled');
    const rejected = results.filter((row) => row.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ code: 'CONFLICT_REVISION' });
  });

  it('serializes two identical command keys into one effect', async () => {
    const account = await user('samekey');
    const [x, y] = await Promise.all([
      life.createActivity(account.id, { commandKey: 'dup', ...gymBody }),
      life.createActivity(account.id, { commandKey: 'dup', ...gymBody }),
    ]);
    expect(x).toEqual(y);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(1);
  });

  it('does not leave a command after a rejected write', async () => {
    const account = await user('roll');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const occ = opened.activities[0].occurrences[0];
    await expect(
      life.placeOccurrence(account.id, occ.id, {
        commandKey: 'bad-place',
        expectedRevision: occ.revision,
        day: '2026-12-01',
        start: '19:00',
      }),
    ).rejects.toMatchObject({ code: 'DAY_NOT_PLACEABLE' });
    const commands = await prisma.lifeCommand.findMany({ where: { userId: account.id } });
    expect(commands.map((row) => row.commandKey).sort()).toEqual(['a', 'open']);
    expect(created.activities[0].id).toBeTruthy();
  });

  it('replays a place command after the occurrence revision advanced', async () => {
    const account = await user('replay');
    await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const occ = opened.activities[0].occurrences[0];
    const placed = await life.placeOccurrence(account.id, occ.id, {
      commandKey: 'place',
      expectedRevision: occ.revision,
      day: '2026-12-07',
      start: '19:00',
    });
    await life.moveOccurrence(account.id, occ.id, {
      commandKey: 'move',
      expectedRevision: placed.activities[0].occurrences[0].revision,
      day: '2026-12-08',
      start: '19:00',
    });
    const replay = await life.placeOccurrence(account.id, occ.id, {
      commandKey: 'place',
      expectedRevision: occ.revision,
      day: '2026-12-07',
      start: '19:00',
    });
    expect(replay.activities[0].occurrences[0].plannedDay).toBe('2026-12-07');
    const current = await life.readSnapshot(account.id);
    expect(current.activities[0].occurrences[0].plannedDay).toBe('2026-12-08');
  });

  it('edits a same-day policy in place and a tomorrow policy without a gap', async () => {
    const account = await user('intra');
    const created = await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const id = created.activities[0].id;
    await life.revisePolicy(account.id, id, {
      commandKey: 'same-day',
      expectedPolicyRevision: 1,
      tracking: 'REQUIRED',
    });
    expect(await prisma.lifePolicyVersion.count({ where: { activityId: id } })).toBe(1);
    await prisma.lifeOccurrence.create({
      data: {
        activityId: id,
        policyId: created.activities[0].policy!.id,
        weekStart: '2026-12-07',
        slot: 8,
        habitualKey: 'exec',
        lineOrdinal: 8,
        origin: 'WEEK',
        shield: 'EXECUTED',
        nominalMinutes: 60,
        plannedDay: '2026-12-07',
        plannedStart: '09:00',
        plannedEnd: '10:00',
        status: 'EXPECTED',
      },
    });
    await life.revisePolicy(account.id, id, {
      commandKey: 'tomorrow',
      expectedPolicyRevision: 2,
      tracking: 'NONE',
    });
    const versions = await prisma.lifePolicyVersion.findMany({ where: { activityId: id }, orderBy: { effectiveFrom: 'asc' } });
    expect(versions).toHaveLength(2);
    expect(isoDay(versions[0].effectiveTo)).toBe('2026-12-08');
    expect(isoDay(versions[1].effectiveFrom)).toBe('2026-12-08');
    expect(versions[1].effectiveTo).toBeNull();
    await life.revisePolicy(account.id, id, {
      commandKey: 'tomorrow-edit',
      expectedPolicyRevision: 3,
      tracking: 'OPTIONAL',
    });
    expect(await prisma.lifePolicyVersion.count({ where: { activityId: id } })).toBe(2);
    const future = await prisma.lifePolicyVersion.findFirst({ where: { activityId: id, effectiveTo: null } });
    expect(future?.tracking).toBe('OPTIONAL');
  });

  it('virtual history has no persisted ids and no inserts', async () => {
    const account = await user('virt');
    await life.createActivity(account.id, { commandKey: 'a', ...gymBody });
    const before = await prisma.lifeOccurrence.count();
    const past = await life.readWeek(account.id, '2026-11-30');
    const future = await life.readWeek(account.id, '2026-12-14');
    const again = await life.readWeek(account.id, '2026-12-14');
    const after = await prisma.lifeOccurrence.count();
    expect(after).toBe(before);
    expect(past.mode).toBe('VIRTUAL');
    expect(past.activities).toHaveLength(0);
    expect(future.mode).toBe('FORECAST');
    expect(future).toEqual(again);
    const items = future.activities[0] && 'items' in future.activities[0] ? future.activities[0].items : [];
    expect(items.every((item) => item.id === null && item.ref.startsWith('virtual:'))).toBe(true);
  });

  it('creates an activity concurrently with openWeek without losing or duplicating occurrences', async () => {
    const account = await user('e10');
    const [created, opened] = await Promise.all([
      life.createActivity(account.id, { commandKey: 'create', ...gymBody }),
      life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' }),
    ]);
    const snapshot = await life.readSnapshot(account.id);
    expect(snapshot.activities).toHaveLength(1);
    expect(snapshot.activities[0].occurrences).toHaveLength(3);
    const ids = snapshot.activities[0].occurrences.map((row) => row.id);
    expect(new Set(ids).size).toBe(3);
    expect(created.activities[0].id).toBe(snapshot.activities[0].id);
    expect(opened.weekStart).toBe('2026-12-07');
  });

  it('rejects reusing a commandKey for another operation', async () => {
    const account = await user('e13');
    await life.createActivity(account.id, { commandKey: 'shared', ...gymBody });
    await expect(life.openWeek(account.id, { commandKey: 'shared', weekStart: '2026-12-07' })).rejects.toMatchObject({
      code: 'COMMAND_MISMATCH',
    });
    expect(await prisma.lifeWeekRealization.count({ where: { userId: account.id } })).toBe(0);
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(1);
  });

  it('keeps habitual policy, lines and forecast after moving a real occurrence', async () => {
    const account = await user('e18');
    await life.createActivity(account.id, {
      commandKey: 'mix',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      incorporation: 'INCORPORATED',
      schedule: mixedHabitualSchedule(),
    });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const monday = opened.activities[0].occurrences.find((row) => row.plannedDay === '2026-12-07')!;
    const policyBefore = opened.activities[0].policy!;
    const moved = await life.moveOccurrence(account.id, monday.id, {
      commandKey: 'move',
      expectedRevision: monday.revision,
      day: '2026-12-08',
      start: '19:00',
    });
    const template = await life.readTemplate(account.id);
    const forecast = await life.readWeek(account.id, '2026-12-14');
    expect(moved.activities[0].policy?.id).toBe(policyBefore.id);
    expect(moved.activities[0].policy?.schedule).toEqual(policyBefore.schedule);
    expect(template.activities[0].lineKeys).toEqual(['mon', 'wed', 'flex']);
    expect(template.activities[0].policy?.schedule.lines).toEqual(mixedHabitualSchedule().lines);
    const items = forecast.activities[0] && 'items' in forecast.activities[0] ? forecast.activities[0].items : [];
    const forecastMonday = items.find((item) => item.plannedDay === '2026-12-14' && item.habitualKey === 'mon');
    expect(forecastMonday?.plannedStart).toBe('19:00');
    expect(moved.activities[0].occurrences.find((row) => row.id === monday.id)?.plannedDay).toBe('2026-12-08');
  });

  it('rejects a nonexistent local time and an ambiguous one without writing', async () => {
    const previous = process.env.MK_CLOCK_DAY;
    process.env.MK_CLOCK_DAY = '2026-09-06';
    const account = await user('dst');
    const flex = {
      title: 'Flex',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED' as const,
      schedule: {
        version: 1 as const,
        lines: [{ key: 'flex', kind: 'COUNT' as const, count: 1, minutesEach: 60, dayConstraint: 'ANY' as const, days: [] as number[], moment: null }],
      },
    };
    try {
      await life.createActivity(account.id, { commandKey: 'a', ...flex });
      const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-08-31' });
      const occ = opened.activities[0].occurrences[0];
      await expect(
        life.placeOccurrence(account.id, occ.id, {
          commandKey: 'ghost',
          expectedRevision: occ.revision,
          day: '2026-09-06',
          start: '00:00',
        }),
      ).rejects.toMatchObject({ code: 'NONEXISTENT_TIME' });
      const afterGhost = await life.readSnapshot(account.id);
      expect(afterGhost.activities[0].occurrences[0].plannedStart).toBeNull();
      expect(await prisma.lifeCommand.count({ where: { userId: account.id, commandKey: 'ghost' } })).toBe(0);
    } finally {
      process.env.MK_CLOCK_DAY = '2026-04-04';
    }
    try {
      const april = await user('amb');
      await life.createActivity(april.id, { commandKey: 'a', ...flex });
      const opened = await life.openWeek(april.id, { commandKey: 'open', weekStart: '2026-03-30' });
      const occ = opened.activities[0].occurrences[0];
      await expect(
        life.placeOccurrence(april.id, occ.id, {
          commandKey: 'twice',
          expectedRevision: occ.revision,
          day: '2026-04-04',
          start: '23:00',
        }),
      ).rejects.toMatchObject({ code: 'AMBIGUOUS_TIME' });
      const after = await life.readSnapshot(april.id);
      expect(after.activities[0].occurrences[0].plannedStart).toBeNull();
      expect(await prisma.lifeCommand.count({ where: { userId: april.id, commandKey: 'twice' } })).toBe(0);
    } finally {
      process.env.MK_CLOCK_DAY = previous;
    }
  });

  it('rejects metric kind and type instead of converting them to a block', async () => {
    const account = await user('metric');
    await expect(
      life.createActivity(account.id, {
        commandKey: 'metric-kind',
        kind: 'METRIC',
        title: 'Agua',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: gymSchedule(),
      }),
    ).rejects.toMatchObject({ code: 'METRIC_NOT_IN_PHASE' });
    await expect(
      life.createActivity(account.id, {
        commandKey: 'metric-type',
        title: 'Agua',
        typeKey: 'metric',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: gymSchedule(),
      }),
    ).rejects.toMatchObject({ code: 'METRIC_NOT_IN_PHASE' });
    expect(await prisma.lifeActivity.count({ where: { userId: account.id } })).toBe(0);
  });

  it('persists the habitual template without materializing a week', async () => {
    const account = await user('habit');
    await life.createActivity(account.id, {
      commandKey: 'sleep',
      title: 'Dormir',
      typeKey: 'sleep',
      commitment: 'NON_NEGOTIABLE',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      schedule: sleepSchedule(),
    });
    await life.createActivity(account.id, {
      commandKey: 'work',
      title: 'Trabajo principal',
      typeKey: 'work',
      commitment: 'REQUIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      schedule: workSchedule(),
    });
    await life.createActivity(account.id, {
      commandKey: 'gym',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      incorporation: 'INCORPORATED',
      schedule: mixedHabitualSchedule(),
    });
    await life.createActivity(account.id, {
      commandKey: 'italian',
      title: 'Aprender italiano',
      typeKey: 'learning',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'ASPIRATIONAL',
      schedule: wishSchedule(),
    });
    const template = await life.readTemplate(account.id);
    expect(template.incorporatedCount).toBe(3);
    expect(template.wishCount).toBe(1);
    expect(template.figures).toMatchObject({
      reservedMinutes: 97 * 60,
      estimatedMinutes: 2 * 60,
      totalMinutes: 99 * 60,
      unblockedMinutes: 71 * 60,
      remainderMinutes: 69 * 60,
    });
    expect(template.realizationCount).toBe(0);
    expect(await prisma.lifeWeekRealization.count({ where: { userId: account.id } })).toBe(0);
    expect(await prisma.lifeOccurrence.count({ where: { activity: { userId: account.id } } })).toBe(0);
    const snapshot = await life.readSnapshot(account.id);
    expect(snapshot.mode).toBe('ABSENT');
    expect(snapshot.activities.every((row) => row.occurrences.length === 0)).toBe(true);
    const keys = template.activities.map((row) => row.lineKeys);
    const again = await life.readTemplate(account.id);
    expect(again.activities.map((row) => row.lineKeys)).toEqual(keys);
    expect(again.activities.map((row) => row.id)).toEqual(template.activities.map((row) => row.id));
    expect(again.activities.map((row) => row.policy?.id)).toEqual(template.activities.map((row) => row.policy?.id));
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const gym = opened.activities.find((row) => row.policy?.title === 'Gimnasio');
    expect(gym?.occurrences).toHaveLength(3);
    expect(gym?.occurrences.some((row) => row.plannedDay === '2026-12-07' && row.plannedStart === '19:00')).toBe(true);
  });

  it('cancels a real session without recreating it or editing the habitual lines', async () => {
    const account = await user('cancel');
    await life.createActivity(account.id, {
      commandKey: 'mix',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      incorporation: 'INCORPORATED',
      schedule: mixedHabitualSchedule(),
    });
    const opened = await life.openWeek(account.id, { commandKey: 'open', weekStart: '2026-12-07' });
    const monday = opened.activities[0].occurrences.find((row) => row.plannedDay === '2026-12-07')!;
    const cancelled = await life.cancelOccurrence(account.id, monday.id, {
      commandKey: 'cancel',
      expectedRevision: monday.revision,
    });
    const live = cancelled.activities[0].occurrences;
    const all = cancelled.activities[0].allOccurrences;
    expect(live.map((row) => row.id)).not.toContain(monday.id);
    expect(all.find((row) => row.id === monday.id)?.status).toBe('CANCELLED');
    expect(all.find((row) => row.id === monday.id)?.origin).toBe('WEEK');
    expect(live).toHaveLength(2);
    const reopened = await life.openWeek(account.id, { commandKey: 'open-again', weekStart: '2026-12-07' });
    expect(reopened.activities[0].occurrences.map((row) => row.id)).not.toContain(monday.id);
    expect(reopened.activities[0].occurrences).toHaveLength(2);
    const template = await life.readTemplate(account.id);
    expect(template.activities[0].policy?.schedule.lines).toEqual(mixedHabitualSchedule().lines);
  });

  it('places a session on a day without inventing a clock', async () => {
    const account = await user('dayonly');
    await life.createActivity(account.id, { commandKey: 'c1', ...gymBody });
    const before = await life.readTemplate(account.id);
    expect(before.realizationCount).toBe(0);
    const opened = await life.openWeek(account.id, { commandKey: 'c2', weekStart: '2026-12-07' });
    const first = opened.activities[0].occurrences[0];
    const placed = await life.placeOccurrence(account.id, first.id, {
      commandKey: 'c3',
      expectedRevision: first.revision,
      day: '2026-12-07',
    });
    const occ = placed.activities[0].allOccurrences.find((row) => row.id === first.id);
    expect(occ?.plannedDay).toBe('2026-12-07');
    expect(occ?.plannedStart).toBeNull();
    expect(placed.activities[0].figures.reservedMinutes).toBe(0);
    expect(placed.activities[0].figures.estimatedMinutes).toBe(180);
  });

  it('refuses writes without foundation when the lab is off', async () => {
    const previous = process.env.MK_LIFE_LAB;
    process.env.MK_LIFE_LAB = '0';
    try {
      const account = await user('nolab');
      await expect(
        life.createActivity(account.id, { commandKey: 'x', ...gymBody }),
      ).rejects.toMatchObject({ code: 'FOUNDATION_REQUIRED' });
    } finally {
      process.env.MK_LIFE_LAB = previous;
    }
  });
});

describe('life errors', () => {
  it('is an error class', () => {
    expect(new LifeError('VALIDATION', 'x').code).toBe('VALIDATION');
  });
});
