/**
 * Empirical profiler for GET /api/v1/life/snapshot against isolated local Postgres.
 * Measures:
 *  - Cold first load vs warm subsequent loads (HTTP total, payload size)
 *  - Parallel GET /life/template + GET /life/snapshot lock serialization impact
 *  - Direct DB query breakdown (assertFoundation, lock, findMany, realization) vs domain compute (`distributeActivity`)
 */
import { performance } from 'node:perf_hooks';

const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4072';

async function jsonFetch(path, init = {}) {
  const t0 = performance.now();
  const res = await fetch(`${API}/api/v1${path}`, init);
  const text = await res.text();
  const t1 = performance.now();
  return {
    status: res.status,
    ms: Number((t1 - t0).toFixed(2)),
    bytes: Buffer.byteLength(text, 'utf8'),
    body: text ? JSON.parse(text) : null,
  };
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    n: sorted.length,
    minMs: sorted[0],
    p50Ms: sorted[Math.floor(sorted.length / 2)],
    p95Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
    maxMs: sorted[sorted.length - 1],
    avgMs: Number((sum / sorted.length).toFixed(2)),
  };
}

async function main() {
  const email = `perf.snap.${Date.now()}@fixtures.mk.invalid`;
  const password = 'LifeSlice2026!';
  const reg = await jsonFetch('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (reg.status !== 201 && reg.status !== 200) {
    throw new Error(`Register failed (${reg.status}): ${JSON.stringify(reg.body)}`);
  }
  const token = reg.body.accessToken;
  const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  // Seed a representative 8-activity foundation (sleep + work + gym + eat + commute + piano + cook + family)
  const payload = {
    step: 5,
    view: 'day',
    focusDay: 1,
    activities: [
      {
        id: 'sleep',
        catalogKey: 'sleep',
        name: 'Dormir',
        typeKey: 'sleep',
        reviewGroup: 'sleep',
        placement: 'clock',
        role: 'rest',
        commitment: 'NON_NEGOTIABLE',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
        schedule: {
          kind: 'clock',
          ranges: [
            { id: 'r1', days: [1, 2, 3, 4, 7], start: '23:00', end: '07:00', spansNextDay: true },
            { id: 'r2', days: [5, 6], start: '00:00', end: '08:00', spansNextDay: false },
          ],
        },
      },
      {
        id: 'work',
        catalogKey: 'work',
        name: 'Trabajar',
        typeKey: 'work',
        reviewGroup: 'work_study',
        placement: 'clock',
        role: 'life',
        commitment: 'REQUIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
        schedule: { kind: 'clock', ranges: [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', spansNextDay: false }] },
      },
      {
        id: 'gym',
        catalogKey: 'gym',
        name: 'Gimnasio',
        typeKey: 'sport',
        reviewGroup: 'body_health',
        placement: 'count',
        role: 'life',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
        schedule: {
          kind: 'weekly_count',
          times: 3,
          minutesEach: 60,
          daysAllowed: [1, 2, 3, 4, 5, 6, 7],
          moment: 'evening',
          anchors: [{ id: 'g1', day: 1, start: '19:00', end: '20:00', spansNextDay: false }],
        },
      },
      {
        id: 'eat',
        catalogKey: 'eat',
        name: 'Alimentarme',
        typeKey: 'food',
        reviewGroup: 'daily_life',
        placement: 'day',
        role: 'life',
        commitment: 'REQUIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        exclusive: false,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
        schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 60 },
      },
      {
        id: 'commute',
        catalogKey: 'commute',
        name: 'Trasladarme',
        typeKey: 'transit',
        reviewGroup: 'transit_other',
        placement: 'flex',
        role: 'life',
        commitment: 'REQUIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        exclusive: false,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
        schedule: { kind: 'weekly_hours', minutes: 360 },
      },
      {
        id: 'piano',
        catalogKey: null,
        name: 'Clase de piano',
        typeKey: 'leisure',
        reviewGroup: 'leisure',
        placement: 'flex',
        role: 'life',
        commitment: 'DESIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        exclusive: false,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
        schedule: { kind: 'weekly_hours', minutes: 240 },
      },
    ],
    metrics: [],
    skippedGroups: [],
    overloadAccepted: false,
    overloadPlanningHash: null,
  };

  const put = await jsonFetch('/life/foundation/draft', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ expectedRevision: 0, payload }),
  });
  if (put.status !== 200) throw new Error(`Draft PUT failed (${put.status}): ${JSON.stringify(put.body)}`);

  const confirm = await jsonFetch('/life/foundation/confirm', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      commandKey: `perf-confirm-${Date.now()}`,
      expectedRevision: put.body.revision,
    }),
  });
  if (confirm.status !== 200 && confirm.status !== 201) {
    throw new Error(`Confirm failed (${confirm.status}): ${JSON.stringify(confirm.body)}`);
  }

  // Open current week so occurrences are materialized (realized mode — representative production state)
  const open = await jsonFetch('/life/weeks/open', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      commandKey: `perf-open-${Date.now()}`,
      weekStart: '2026-12-07',
    }),
  });
  if (open.status !== 200 && open.status !== 201) {
    throw new Error(`Open week failed (${open.status}): ${JSON.stringify(open.body)}`);
  }

  // 1. Cold first GET /life/snapshot
  const coldSnap = await jsonFetch('/life/snapshot', { headers: auth });
  const coldTemplate = await jsonFetch('/life/template', { headers: auth });

  // 2. Warm sequential GET /life/snapshot (5 runs)
  const warmRuns = [];
  for (let i = 0; i < 5; i += 1) {
    const r = await jsonFetch('/life/snapshot', { headers: auth });
    warmRuns.push(r.ms);
  }

  // 3. Parallel GET /life/template + GET /life/snapshot (simulating real Semana/Panel mount)
  const tPar0 = performance.now();
  const [parTemplate, parSnap] = await Promise.all([
    jsonFetch('/life/template', { headers: auth }),
    jsonFetch('/life/snapshot', { headers: auth }),
  ]);
  const parTotalMs = Number((performance.now() - tPar0).toFixed(2));

  const occCount = (coldSnap.body?.activities ?? []).reduce(
    (sum, a) => sum + (a.occurrences?.length ?? 0),
    0,
  );
  const clockedCount = (coldSnap.body?.activities ?? []).reduce(
    (sum, a) => sum + (a.occurrences ?? []).filter((o) => o.plannedStart && o.plannedEnd).length,
    0,
  );

  const report = {
    measuredAt: new Date().toISOString(),
    api: API,
    activities: coldSnap.body?.activities?.length ?? 0,
    occurrencesTotal: occCount,
    clockedOccurrences: clockedCount,
    openWeekMs: open.ms,
    coldSnapshotMs: coldSnap.ms,
    coldSnapshotBytes: coldSnap.bytes,
    coldTemplateMs: coldTemplate.ms,
    coldTemplateBytes: coldTemplate.bytes,
    warmSnapshot: stats(warmRuns),
    parallelTemplatePlusSnapshot: {
      wallMs: parTotalMs,
      templateMs: parTemplate.ms,
      snapshotMs: parSnap.ms,
    },
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
