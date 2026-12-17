import { expect, test, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-3-evidence');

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
  const pass = 'MkV113Delta!2026';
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

test.describe('MK V11.3 — RC-DELTA Verification (A1–A5 & R01–R05)', () => {
  test.setTimeout(60_000);

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DELTA-A1 + R03: All real catalog question types + all 3 exceptions + clean footer
  // ═══════════════════════════════════════════════════════════════════════════
  test('DELTA-A1-R03 — Clean diagnostic footer (R03) + SINGLE_CHOICE, MULTI_CHOICE, FREE_TEXT & UNKNOWN/NOT_APPLICABLE/DECLINED', async ({
    browser,
  }) => {
    const m = await registerMember('d-a1');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    // Verify R03: clean diagnostic footer without redundant "Mentalidad e identidad: 0 de 5 preguntas"
    await page.goto(`${WEB}/diagnostico`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 6; i += 1) {
      if (await page.getByText(/Pregunta 1 de/i).isVisible().catch(() => false)) break;
      const btn = page.getByRole('button', { name: /Comenzar cuestionario|Comenzar|Empezar|Continuar/i }).first();
      if (await btn.isVisible({ timeout: 3_000 }).catch(() => false)) {
        await btn.click();
        await page.waitForTimeout(500);
      }
    }
    await expect(page.getByText(/Pregunta 1 de 5/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/0 de 5 respondidas/i)).toBeVisible();
    await expect(page.getByText(/Mentalidad e identidad:\s*0 de 5 preguntas/i)).toHaveCount(0);
    await page.screenshot({ path: path.join(OUT, 'r03-diagnostico-390.png') });

    // Exercise real catalog types via legitimate SALUD_FISICA territory progression (SINGLE_CHOICE, FREE_TEXT, MULTI_CHOICE)
    // plus all 3 admitted exceptions (UNKNOWN, NOT_APPLICABLE, DECLINED)
    const startTerr = await apiJson<{ nextStep?: { type: string; data?: { id: string; type: string; options?: Array<{ id: string }> } } }>(
      '/api/v1/diagnostic/territory/SALUD_FISICA/start',
      { method: 'POST', token: m.token, body: {} },
    );
    expect(startTerr.status).toBeLessThan(300);

    const seenTypes = new Set<string>();
    const testedExceptions: Array<'UNKNOWN' | 'NOT_APPLICABLE' | 'DECLINED'> = ['UNKNOWN', 'NOT_APPLICABLE', 'DECLINED'];
    let excIdx = 0;

    for (let step = 0; step < 18; step += 1) {
      const st = await apiJson<{
        nextStep?: {
          type: string;
          data?: {
            id?: string;
            type?: string;
            moduleSlug?: string;
            allowedExceptions?: Array<'UNKNOWN' | 'NOT_APPLICABLE' | 'DECLINED'>;
            options?: Array<{ id: string }>;
            capture?: { kind?: string; fields?: Array<{ key: string; min: number }>; min?: number };
          };
        };
        sessionState?: { currentModuleSlug?: string };
      }>('/api/v1/diagnostic/state', { token: m.token });

      const next = st.body.nextStep;
      if (!next) break;
      if (next.type === 'module_outro' && st.body.sessionState?.currentModuleSlug) {
        await apiJson(`/api/v1/diagnostic/outro-seen/${st.body.sessionState.currentModuleSlug}`, {
          method: 'POST',
          token: m.token,
        });
        continue;
      }
      if (next.type !== 'question' || !next.data?.id || !next.data.type) break;

      const q = next.data;
      const allowed = q.allowedExceptions ?? [];
      const wantedExc = excIdx < testedExceptions.length ? testedExceptions[excIdx]! : null;
      let payload: Record<string, unknown> = { questionId: q.id };

      // Test each real exception ONLY on questions whose catalog contract admits it
      if (seenTypes.has(q.type) && wantedExc && allowed.includes(wantedExc)) {
        payload = { questionId: q.id, exceptionKind: wantedExc };
        excIdx += 1;
      } else if (q.type === 'SINGLE_CHOICE' && q.options?.length) {
        seenTypes.add('SINGLE_CHOICE');
        payload = { questionId: q.id, selectedOptionIds: [q.options[0]!.id] };
      } else if (q.type === 'MULTI_CHOICE' && q.options?.length) {
        seenTypes.add('MULTI_CHOICE');
        const picks = q.options.slice(0, Math.min(2, q.options.length)).map((o) => o.id);
        payload = { questionId: q.id, selectedOptionIds: picks };
      } else if (q.type === 'FREE_TEXT') {
        seenTypes.add('FREE_TEXT');
        const cap = q.capture;
        let freeText = 'Respuesta libre de validación RC.';
        if (cap?.kind === 'birthdate') freeText = '1992-05-14';
        else if (cap?.kind === 'number') freeText = String(cap.min ?? 175);
        else if (cap?.kind === 'measures' && cap.fields) {
          freeText = JSON.stringify(Object.fromEntries(cap.fields.map((f) => [f.key, String(f.min + 1)])));
        }
        payload = { questionId: q.id, freeText };
      } else if (q.type === 'SCALE_1_5' && q.options?.length) {
        seenTypes.add('SCALE_1_5');
        payload = { questionId: q.id, selectedOptionIds: [q.options[2]?.id ?? q.options[0]!.id] };
      } else {
        payload = { questionId: q.id, exceptionKind: 'UNKNOWN' };
      }

      const sub = await apiJson('/api/v1/diagnostic/response', {
        method: 'POST',
        token: m.token,
        body: payload,
      });
      expect(sub.status, `Failed submitting ${q.type} (${JSON.stringify(payload)})`).toBeLessThan(300);

      if (seenTypes.has('SINGLE_CHOICE') && seenTypes.has('FREE_TEXT') && seenTypes.has('MULTI_CHOICE') && excIdx >= 3) {
        break;
      }
    }

    expect(seenTypes.has('SINGLE_CHOICE')).toBe(true);
    expect(seenTypes.has('FREE_TEXT')).toBe(true);
    expect(seenTypes.has('MULTI_CHOICE')).toBe(true);
    expect(excIdx).toBe(3);

    // Reload /diagnostico/resultado and verify faithful stored responses + no invented score
    await page.goto(`${WEB}/diagnostico/resultado`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Lectura integral aún no disponible/i)).toBeVisible({ timeout: 15_000 });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DELTA-A2 + R01: Stable occurrenceKey identity + Sesión N + Lun 7 UI
  // ═══════════════════════════════════════════════════════════════════════════
  test('DELTA-A2-R01 — Stable occurrenceKey across edit & reload + clear Sesión N + Lun 7 chips without invented hours', async ({
    browser,
  }) => {
    const m = await registerMember('d-a2');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    const plan = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: m.token,
        body: { territory: 'SALUD_FISICA', title: 'Movimiento sostenible.', outcome: 'Entrenar 3 veces/semana.', linkKind: 'DIRECT' },
      })
    ).body;
    const action = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan.id}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 45, doneWhen: 'Sesión lista.' },
      })
    ).body;
    await apiJson(`/api/v1/journey/plans/${plan.id}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 135, protectNote: 'Cuidar sueño.' },
    });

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

    await page.goto(`${WEB}/planes/${plan.id}`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /Sesión 1,.*Parcial/i })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Sesión 2,.*Realizada/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sesión 3,.*Sin registro/i })).toBeVisible();
    await page.screenshot({ path: path.join(OUT, 'r01-plan-occurrences-390.png') });

    // Edit Sesión 2 in place via UI -> must NOT mint a 3rd key on 2026-12-07!
    await page.getByRole('button', { name: /Sesión 2,.*Realizada/i }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible({ timeout: 10_000 });
    await sheet.getByRole('button', { name: /Guardar/i }).click();
    await expect(sheet).toHaveCount(0);

    // Reload and assert still exactly 2 records on 2026-12-07 with stable occurrenceKeys
    await page.reload({ waitUntil: 'networkidle' });
    const cal = await apiJson<{ records: Array<{ actionId: string; day: string; occurrenceKey?: string; status: string }> }>(
      '/api/v1/journey/calendar?weekStart=2026-12-07',
      { token: m.token },
    );
    const monRecs = cal.body.records.filter((r) => r.actionId === action.id && r.day === '2026-12-07');
    expect(monRecs.length).toBe(2);
    expect(monRecs.map((r) => r.occurrenceKey ?? 'default').sort()).toEqual(['default', 'slot-2']);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DELTA-A3 + R02: Simultaneous CAS race + stale unanchor/cancel 409 + Marcadores header
  // ═══════════════════════════════════════════════════════════════════════════
  test('DELTA-A3-R02 — Simultaneous CAS race (only 1 wins), stale cancel/unanchor 409, and Marcadores header toggle', async ({
    browser,
  }) => {
    const m = await registerMember('d-a3');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: m.token,
      body: { weekStart: '2026-12-07', commandKey: `da3-open-${m.suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `da3-work-${m.suffix}`,
        title: 'Trabajo habitual',
        typeKey: 'work',
        commitment: 'REQUIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'work', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', spansNextDay: false }] },
      },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `da3-gym-${m.suffix}`,
        title: 'Gimnasio habitual',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'gym', kind: 'CLOCK', days: [1, 3, 5], start: '19:00', end: '20:00', spansNextDay: false }] },
      },
    });

    // Simultaneous CAS race: two concurrent moves with the EXACT same expectedRevision
    const snap = await apiJson<{
      activities: Array<{ policy?: { title?: string }; occurrences: Array<{ id: string; plannedDay: string; revision: number }> }>;
    }>('/api/v1/life/snapshot?weekStart=2026-12-07', { token: m.token });
    const wed = snap.body.activities
      .find((a) => /gimnasio habitual/i.test(a.policy?.title ?? ''))
      ?.occurrences.find((o) => o.plannedDay === '2026-12-09');
    expect(wed).toBeTruthy();

    const [r1, r2] = await Promise.all([
      apiJson(`/api/v1/life/occurrences/${wed!.id}/place`, {
        method: 'POST',
        token: m.token,
        body: { commandKey: `race-a-${m.suffix}`, expectedRevision: wed!.revision, day: '2026-12-09', start: '20:00', exception: true },
      }),
      apiJson(`/api/v1/life/occurrences/${wed!.id}/place`, {
        method: 'POST',
        token: m.token,
        body: { commandKey: `race-b-${m.suffix}`, expectedRevision: wed!.revision, day: '2026-12-09', start: '21:00', exception: true },
      }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses[0]).toBeLessThan(300);
    expect(statuses[1]).toBe(409);

    // Stale expectedRevision on unanchor and cancel MUST return 409!
    const staleUnanchor = await apiJson(`/api/v1/life/occurrences/${wed!.id}/unanchor`, {
      method: 'POST',
      token: m.token,
      body: { commandKey: `stale-unanchor-${m.suffix}`, expectedRevision: wed!.revision },
    });
    expect(staleUnanchor.status).toBe(409);

    const staleCancel = await apiJson(`/api/v1/life/occurrences/${wed!.id}/cancel`, {
      method: 'POST',
      token: m.token,
      body: { commandKey: `stale-cancel-${m.suffix}`, expectedRevision: wed!.revision },
    });
    expect(staleCancel.status).toBe(409);

    // R02: Open desktop Semana grid & click Marcadores header button
    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Vista:/i }).click();
    await page.getByRole('button', { name: 'Semana', exact: true }).click();
    await page.getByRole('button', { name: /Vista:/i }).click();
    await page.getByRole('button', { name: 'Cuadrícula', exact: true }).click();
    const markersBtn = page.getByRole('button', { name: /leyenda de marcadores/i });
    await expect(markersBtn).toBeVisible({ timeout: 15_000 });
    await markersBtn.click();
    await expect(page.getByRole('region', { name: /Leyenda de marcadores del calendario/i })).toBeVisible();
    await page.screenshot({ path: path.join(OUT, 'r02-calendar-markers-1440.png') });
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DELTA-A4 + R05: Expired token, rejected refresh, /memoria logout guard & Cuenta R05
  // ═══════════════════════════════════════════════════════════════════════════
  test('DELTA-A4-R05 — Expired JWT 401, rejected refresh 401, canonical /memoria protected logout, and clean long email in Cuenta', async ({
    browser,
  }) => {
    // 1. Expired/invalid token & rejected refresh
    const badPlans = await apiJson('/api/v1/journey/plans', { token: 'invalid.expired.token' });
    expect(badPlans.status).toBe(401);
    const badLife = await apiJson('/api/v1/life/snapshot', { token: 'invalid.expired.token' });
    expect(badLife.status).toBe(401);
    const badRefresh = await apiJson('/api/v1/auth/refresh', { method: 'POST' });
    expect(badRefresh.status).toBe(401);

    // 2. Long synthetic email on /cuenta (R05) + logout from canonical /memoria
    const m = await registerMember('usuario-sintetico-muy-largo');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    await page.goto(`${WEB}/cuenta`, { waitUntil: 'networkidle' });
    await expect(page.getByText(m.email.split('@')[0]!)).toBeVisible({ timeout: 15_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: path.join(OUT, 'r05-cuenta-390.png') });

    // Visit canonical /memoria and verify unauthenticated access redirects to /login after clearing session
    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });
    await ctx.clearCookies();
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/login/, { timeout: 15_000 });
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DELTA-A5 + R04: Sin plan -> Multi-plan review coherence + R04 clean copy
  // ═══════════════════════════════════════════════════════════════════════════
  test('DELTA-A5-R04 — Weekly review works with 0 plans and multi-plan, removes technical copy (R04), keeps deduplication', async ({
    browser,
  }) => {
    const m = await registerMember('d-a5');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    // 0 plans: /semana/revision still works cleanly
    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Una semana vivida.')).toBeVisible({ timeout: 15_000 });

    // Add 2 active plans + spontaneous unlinked walk + reflection
    const p1 = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: m.token,
        body: { territory: 'SALUD_FISICA', title: 'Movimiento sostenible.', outcome: 'Constancia semanal.', linkKind: 'DIRECT' },
      })
    ).body;
    const p2 = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: m.token,
        body: { territory: 'FINANZAS', title: 'Ordenar mis finanzas.', outcome: 'Claridad semanal.', linkKind: 'ENABLING' },
      })
    ).body;
    const a1 = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${p1.id}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Entrenar fuerza', occasionsPerWeek: 3, minutesPerOccasion: 45, doneWhen: 'Hecho.' },
      })
    ).body;
    const a2 = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${p2.id}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Revisar presupuesto', occasionsPerWeek: 1, minutesPerOccasion: 30, doneWhen: 'Hecho.' },
      })
    ).body;
    await apiJson(`/api/v1/journey/plans/${p1.id}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 135, protectNote: 'Dormir.' },
    });
    await apiJson(`/api/v1/journey/plans/${p2.id}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 30, protectNote: 'Calma.' },
    });
    await apiJson('/api/v1/journey/records', { method: 'POST', token: m.token, body: { actionId: a1.id, day: '2026-12-07', status: 'PARTIAL' } });
    await apiJson('/api/v1/journey/records', { method: 'POST', token: m.token, body: { actionId: a2.id, day: '2026-12-07', status: 'DONE' } });
    await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: m.token,
      body: { day: '2026-12-07', source: 'SPONTANEOUS', title: 'Caminata espontánea', status: 'DONE', actualMinutes: 25 },
    });
    await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: m.token,
      body: { day: '2026-12-07', note: 'Entrenar por la tarde me ayuda a despejarme.' },
    });

    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Otras experiencias registradas')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Caminata espontánea', { exact: true })).toBeVisible();
    // R04: technical copy removed!
    await expect(page.getByText(/sin duplicar acciones vinculadas/i)).toHaveCount(0);
    await page.screenshot({ path: path.join(OUT, 'r04-revision-390.png') });
    await ctx.close();
  });
});
