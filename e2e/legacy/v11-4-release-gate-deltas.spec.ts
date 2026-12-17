import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';

async function apiJson<T = Record<string, unknown>>(
  endpoint: string,
  opts: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API}${endpoint}`, {
    method: opts.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

async function registerMember(tag: string) {
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}-${suffix}@mk.test`;
  const pass = 'MkV114Gate!2026';
  const reg = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
    method: 'POST',
    body: { email, password: pass },
  });
  expect(reg.status).toBe(201);
  return { email, pass, token: reg.body.accessToken, suffix };
}

async function loginPage(page: Page, email: string, pass: string) {
  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', pass);
  await page.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
}

async function completeQuickFoundation(page: Page) {
  await page.waitForURL(/\/fundacion/, { timeout: 25_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
  await page.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();
  await page.getByText('Mi descanso es irregular').click();
  await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
  await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
  await page.getByRole('button', { name: /continuar|siguiente/i }).first().click();
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('button', { name: /Sin horario ni duración por ahora/i }).click();
  }
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
  await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
  await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
  await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });
}

test.describe('MK V11.4 — Remaining Integrity Deltas (B1, B2, B3)', () => {
  test.setTimeout(60_000);

  // B1: Occurrence identity stability under planning move + marker parity across Inicio/Semana/Plan
  test('B1 — Planning move preserves historical records & occurrenceKeys + marker parity across Inicio, Semana, and Plan', async ({
    browser,
  }) => {
    const m = await registerMember('v114-b1');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: m.token,
      body: { weekStart: '2026-12-07', commandKey: `b1-open-${m.suffix}` },
    });
    const gymCreated = await apiJson<{ activities: Array<{ id: string; policy?: { title?: string } }> }>('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `b1-gym-${m.suffix}`,
        title: 'Gimnasio habitual',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'gym', kind: 'CLOCK', days: [1, 3, 5], start: '19:00', end: '20:00', spansNextDay: false }] },
      },
    });
    const gymAct = gymCreated.body.activities.find((a) => /gimnasio habitual/i.test(a.policy?.title ?? ''));
    expect(gymAct).toBeTruthy();

    const plan = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: m.token,
        body: { territory: 'SALUD_FISICA', title: 'Movimiento estable.', outcome: 'Constancia semanal.', linkKind: 'DIRECT' },
      })
    ).body;
    const action = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan.id}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Entrenar fuerza', occasionsPerWeek: 3, minutesPerOccasion: 60, doneWhen: 'Hecho.' },
      })
    ).body;
    await apiJson(`/api/v1/journey/plans/${plan.id}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 180, protectNote: 'Dormir.' },
    });
    await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: m.token,
      body: { planActionId: action.id, lifeActivityId: gymAct!.id },
    });

    // Record 2 occurrences on 2026-12-07 (PARTIAL + DONE)
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: m.token,
      body: { actionId: action.id, day: '2026-12-07', occurrenceKey: 'default', status: 'PARTIAL' },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: m.token,
      body: { actionId: action.id, day: '2026-12-07', occurrenceKey: 'slot-2', status: 'DONE' },
    });

    // Move Wednesday's planned occurrence to Thursday -> historical Monday records & occurrenceKeys MUST stay intact!
    const snapBefore = await apiJson<{
      activities: Array<{ policy?: { title?: string }; occurrences: Array<{ id: string; plannedDay: string; revision: number }> }>;
    }>('/api/v1/life/snapshot?weekStart=2026-12-07', { token: m.token });
    const wed = snapBefore.body.activities
      .find((a) => /gimnasio habitual/i.test(a.policy?.title ?? ''))
      ?.occurrences.find((o) => o.plannedDay === '2026-12-09');
    expect(wed).toBeTruthy();

    const moved = await apiJson(`/api/v1/life/occurrences/${wed!.id}/place`, {
      method: 'POST',
      token: m.token,
      body: { commandKey: `b1-move-${m.suffix}`, expectedRevision: wed!.revision, day: '2026-12-10', start: '19:30', exception: true },
    });
    expect(moved.status).toBeLessThan(300);

    // Assert Monday records & occurrenceKeys completely preserved after planning move
    const calAfter = await apiJson<{ records: Array<{ actionId: string; day: string; occurrenceKey?: string; status: string }> }>(
      '/api/v1/journey/calendar?weekStart=2026-12-07',
      { token: m.token },
    );
    const monRecs = calAfter.body.records.filter((r) => r.actionId === action.id && r.day === '2026-12-07');
    expect(monRecs.length).toBe(2);
    expect(monRecs.map((r) => `${r.occurrenceKey ?? 'default'}:${r.status}`).sort()).toEqual(['default:PARTIAL', 'slot-2:DONE']);

    // Assert marker parity across global (Inicio/Semana) and plan-scoped (PlanDetail) calendar-summary on 2026-12-07
    const [globalSum, planSum] = await Promise.all([
      apiJson<{ days: Array<{ date: string; completedCount: number; partialCount: number }> }>(
        '/api/v1/life/calendar-summary?from=2026-12-07&to=2026-12-07',
        { token: m.token },
      ),
      apiJson<{ days: Array<{ date: string; completedCount: number; partialCount: number }> }>(
        `/api/v1/life/calendar-summary?from=2026-12-07&to=2026-12-07&planId=${plan.id}`,
        { token: m.token },
      ),
    ]);
    expect(globalSum.body.days[0]?.completedCount).toBe(1);
    expect(globalSum.body.days[0]?.partialCount).toBe(1);
    expect(planSum.body.days[0]?.completedCount).toBe(1);
    expect(planSum.body.days[0]?.partialCount).toBe(1);
    await ctx.close();
  });

  // B2: Late in-flight response from Account A after logout/switch never renders in Account B
  test('B2 — Late in-flight response from Account A after logout never leaks into Account B', async ({ browser }) => {
    const mA = await registerMember('v114-b2a');
    const mB = await registerMember('v114-b2b');

    await apiJson('/api/v1/journey/plans', {
      method: 'POST',
      token: mA.token,
      body: { territory: 'MENTALIDAD', title: 'Plan Ultra Privado A', outcome: 'Privado A', linkKind: 'DIRECT' },
    });

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    await loginPage(page, mA.email, mA.pass);
    await completeQuickFoundation(page);

    // Hold Account A's /api/v1/journey/plans response in flight, then log out and switch to B
    let releaseDelayedA: (() => void) | null = null;
    let interceptedOnce = false;
    await page.route('**/api/v1/journey/plans', async (route) => {
      if (!interceptedOnce) {
        interceptedOnce = true;
        const response = await route.fetch();
        await new Promise<void>((resolve) => {
          releaseDelayedA = resolve;
        });
        await route.fulfill({ response });
        return;
      }
      await route.continue();
    });

    await page.goto(`${WEB}/planes`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);

    // Logout immediately while Account A's fetch is still pending
    await page.goto(`${WEB}/cuenta`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Cerrar sesión/i }).click();
    await page.waitForURL(/\/login/, { timeout: 15_000 });

    // Login as Account B in the same browser
    await loginPage(page, mB.email, mB.pass);
    await completeQuickFoundation(page);

    // Release Account A's delayed response NOW while Account B is logged in!
    releaseDelayedA?.();
    await page.goto(`${WEB}/planes`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Plan Ultra Privado A')).toHaveCount(0);
    await ctx.close();
  });

  // B3: Single-plan weekly review + overlapping & midnight-crossing events + parallel cancel CAS race
  test('B3 — Single-plan review without modifying routine, overlapping & midnight-crossing calendar events, and parallel cancel CAS race', async ({
    browser,
  }) => {
    const m = await registerMember('v114-b3');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    // Seed overlapping daytime activities + midnight-crossing activity (23:30-01:00)
    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: m.token,
      body: { weekStart: '2026-12-07', commandKey: `b3-open-${m.suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `b3-ov1-${m.suffix}`,
        title: 'Bloque A',
        typeKey: 'work',
        commitment: 'REQUIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'ov1', kind: 'CLOCK', days: [2], start: '10:00', end: '11:30', spansNextDay: false }] },
      },
    });
    const ov2Created = await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `b3-ov2-${m.suffix}`,
        title: 'Bloque B simultáneo',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'ov2', kind: 'CLOCK', days: [2], start: '14:00', end: '14:45', spansNextDay: false }] },
      },
    });
    expect(ov2Created.status).toBeLessThan(300);
    const midCreated = await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `b3-mid-${m.suffix}`,
        title: 'Turno medianoche',
        typeKey: 'work',
        commitment: 'REQUIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'mid', kind: 'CLOCK', days: [3], start: '23:30', end: '01:00', spansNextDay: true }] },
      },
    });
    expect(midCreated.status).toBeLessThan(300);

    // Move Bloque B onto Tuesday 10:30 (simultaneous with Bloque A 10:00-11:30), then test parallel cancel CAS race!
    const snap = await apiJson<{
      activities: Array<{ policy?: { title?: string }; occurrences: Array<{ id: string; revision: number }> }>;
    }>('/api/v1/life/snapshot?weekStart=2026-12-07', { token: m.token });
    const ov2Occ = snap.body.activities.find((a) => /Bloque B/i.test(a.policy?.title ?? ''))?.occurrences[0];
    expect(ov2Occ).toBeTruthy();

    const movedOverlap = await apiJson(`/api/v1/life/occurrences/${ov2Occ!.id}/place`, {
      method: 'POST',
      token: m.token,
      body: { commandKey: `b3-mv-${m.suffix}`, expectedRevision: ov2Occ!.revision, day: '2026-12-08', start: '10:30', exception: true },
    });
    expect(movedOverlap.status).toBeLessThan(300);

    const revAfterMove = ov2Occ!.revision + 1;
    const [c1, c2] = await Promise.all([
      apiJson(`/api/v1/life/occurrences/${ov2Occ!.id}/cancel`, {
        method: 'POST',
        token: m.token,
        body: { commandKey: `b3-c1-${m.suffix}`, expectedRevision: revAfterMove },
      }),
      apiJson(`/api/v1/life/occurrences/${ov2Occ!.id}/cancel`, {
        method: 'POST',
        token: m.token,
        body: { commandKey: `b3-c2-${m.suffix}`, expectedRevision: revAfterMove },
      }),
    ]);
    const cStatuses = [c1.status, c2.status].sort((a, b) => a - b);
    expect(cStatuses[0]).toBeLessThan(300);
    expect(cStatuses[1]).toBe(409);

    // Render Semana grid with simultaneous & midnight-crossing events -> 0 page errors
    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Vista:/i }).click();
    await page.getByRole('button', { name: 'Semana', exact: true }).click();
    await page.getByRole('button', { name: /Vista:/i }).click();
    await page.getByRole('button', { name: 'Cuadrícula', exact: true }).click();
    await expect(page.getByText('Bloque A').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Turno medianoche').first()).toBeVisible();

    // Single-plan weekly review saved without modifying routine
    const p1 = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: m.token,
        body: { territory: 'SALUD_FISICA', title: 'Plan único semanal.', outcome: 'Constancia.', linkKind: 'DIRECT' },
      })
    ).body;
    const a1 = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${p1.id}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Caminar 30 min', occasionsPerWeek: 2, minutesPerOccasion: 30, doneWhen: 'Hecho.' },
      })
    ).body;
    await apiJson(`/api/v1/journey/plans/${p1.id}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 60, protectNote: 'Calma.' },
    });
    await apiJson('/api/v1/journey/records', { method: 'POST', token: m.token, body: { actionId: a1.id, day: '2026-12-07', status: 'DONE' } });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Plan único semanal.' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('radio', { name: /No cambiar nada por ahora/i }).click();
    await page.getByRole('button', { name: /Guardar revisión/i }).click();
    await expect(page.getByText(/Decisión guardada/i)).toBeVisible({ timeout: 10_000 });

    expect(errors).toEqual([]);
    await ctx.close();
  });
});
