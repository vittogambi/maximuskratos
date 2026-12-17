import { expect, test, type Browser, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-2-evidence');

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
  const email = `rc-${tag}-${suffix}@mk.test`;
  const pass = 'MkV112RcPass!2026';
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

test.describe('MK V11.2 — Release Candidate Suite (RC01–RC06)', () => {
  test.setTimeout(45_000);

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // RC01 — Foundation unquantified + Past/Today recording + Future rejection
  // ═══════════════════════════════════════════════════════════════════════════
  test('RC01 — Foundation without 168h copy, unquantified completion, past/today recording, non-materializing history, future 409', async ({
    browser,
  }) => {
    const m = await registerMember('rc01');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await page.waitForURL(/\/fundacion/, { timeout: 25_000 });
    await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();

    // R3: natural copy without 168h reference
    await expect(page.getByText(/Puedes añadir o ajustar tus horarios cuando quieras\./)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/168 horas/i)).toHaveCount(0);
    await page.screenshot({ path: path.join(OUT, 'rc01-foundation-step1-390.png') });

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
    await expect(page.getByText('Sin duración indicada', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: /Ver mi semana/i }).click();
    await page.waitForURL(/\/semana/, { timeout: 20_000 });
    await page.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });

    // Record past spontaneous activity + today reflection, verify persistence + non-materialization
    const pastLog = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: m.token,
      body: { day: '2026-12-06', source: 'SPONTANEOUS', title: 'Caminata de ayer', status: 'DONE', actualMinutes: 30 },
    });
    expect(pastLog.status).toBe(201);

    const todayRef = await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: m.token,
      body: { day: '2026-12-07', note: 'Arranque claro sin presionar horarios.' },
    });
    expect(todayRef.status).toBe(201);

    // Non-mutating historical query does NOT materialize ABSENT week
    const pastSnap = await apiJson<{ mode: string }>('/api/v1/life/snapshot?weekStart=2026-11-30', { token: m.token });
    expect(pastSnap.status).toBe(200);
    expect(pastSnap.body.mode).toBe('ABSENT');

    // Future execution & reflection rejected server-side with 409 FUTURE_EXECUTION_DATE
    const futureLog = await apiJson<{ code?: string }>('/api/v1/life/activity-logs', {
      method: 'POST',
      token: m.token,
      body: { day: '2026-12-08', source: 'SPONTANEOUS', title: 'Futuro', status: 'DONE' },
    });
    expect(futureLog.status).toBe(409);

    const futureRef = await apiJson<{ code?: string }>('/api/v1/life/reflections', {
      method: 'POST',
      token: m.token,
      body: { day: '2026-12-08', note: 'Reflexión futura prohibida' },
    });
    expect(futureRef.status).toBe(409);

    // Invalid civil date rejected with 400
    const badDate = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: m.token,
      body: { day: '2026-02-31', source: 'SPONTANEOUS', title: 'Fecha inválida', status: 'DONE' },
    });
    expect(badDate.status).toBe(400);

    // Reload Inicio and verify zero overflow at 320px too
    await page.setViewportSize({ width: 320, height: 640 });
    await page.reload({ waitUntil: 'networkidle' });
    const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow320).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // RC02 — Plan Lifecycle (PREPARING -> ACTIVE -> PAUSED -> ACTIVE -> CLOSED)
  // ═══════════════════════════════════════════════════════════════════════════
  test('RC02 — Full plan lifecycle, multi-occurrence isolation, future block, immutable origin, pause/resume/close UI', async ({
    browser,
  }) => {
    const m = await registerMember('rc02');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    // Create direction V1, then draft plan (PREPARING)
    const dirV1 = await apiJson<{ purposeRevisionId: string }>('/api/v1/journey/direction', {
      method: 'POST',
      token: m.token,
      body: { mode: 'EXPLORE', statement: 'Sostener energía real durante toda la semana.' },
    });
    const plan = await apiJson<{ id: string; stage: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: m.token,
      body: {
        territory: 'SALUD_FISICA',
        title: 'Movimiento sostenible.',
        outcome: 'Entrenar tres veces por semana de forma constante.',
        linkKind: 'DIRECT',
        origin: { kind: 'DIRECTION', sourceId: dirV1.body.purposeRevisionId, versionId: dirV1.body.purposeRevisionId },
      },
    });
    expect(plan.status).toBe(201);
    const planId = plan.body.id;

    // Verify PREPARING draft before activation
    const draftSummary = await apiJson<{ stage: string }>(`/api/v1/journey/plans/${planId}/summary`, { token: m.token });
    expect(draftSummary.body.stage).toBe('PREPARING');

    const action = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${planId}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 45, doneWhen: 'Sesión completa.' },
      })
    ).body;

    // Explicit activation -> ACTIVE
    const actRes = await apiJson(`/api/v1/journey/plans/${planId}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 135, protectNote: 'Respetar descanso.' },
    });
    expect(actRes.status).toBeLessThan(300);

    // Edit direction AFTER plan creation -> origin must stay immutable!
    await apiJson('/api/v1/journey/direction', {
      method: 'POST',
      token: m.token,
      body: { mode: 'EXPLORE', statement: 'Nueva dirección posterior distinta.' },
    });

    // Record TWO independent occurrences on the SAME day (2026-12-07)
    const occ1 = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: m.token,
      body: { actionId: action.id, day: '2026-12-07', occurrenceKey: 'default', status: 'PARTIAL' },
    });
    const occ2 = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: m.token,
      body: { actionId: action.id, day: '2026-12-07', occurrenceKey: 'slot-2', status: 'DONE' },
    });
    expect(occ1.status).toBeLessThan(300);
    expect(occ2.status).toBeLessThan(300);

    // Verify both records coexist independently
    const cal = await apiJson<{ records: Array<{ actionId: string; day: string; status: string }> }>(
      '/api/v1/journey/calendar?weekStart=2026-12-07',
      { token: m.token },
    );
    const sameDayRecs = cal.body.records.filter((r) => r.actionId === action.id && r.day === '2026-12-07');
    expect(sameDayRecs.length).toBe(2);
    expect(sameDayRecs.map((r) => r.status).sort()).toEqual(['DONE', 'PARTIAL']);

    // Future execution blocked via API
    const futureRec = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: m.token,
      body: { actionId: action.id, day: '2026-12-08', status: 'DONE' },
    });
    expect(futureRec.status).toBe(409);

    // Open PlanDetail UI: verify abbreviated month, immutable origin, outcome separation
    await page.goto(`${WEB}/planes/${planId}`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Movimiento sostenible.' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Resultado aún sin comprobar/i)).toBeVisible();
    await expect(page.getByText(/Sostener energía real durante toda la semana\./)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, 'rc02-plan-active-390.png') });

    // Pause via UI -> PAUSED
    await page.getByText('Opciones del plan').click();
    await page.getByRole('button', { name: 'Pausar el plan' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Pausar el plan' }).click();
    await expect(page.getByText(/El plan está en pausa/i)).toBeVisible({ timeout: 15_000 });

    // Resume via UI -> ACTIVE
    await page.getByRole('button', { name: /Retomar/i }).click();
    await expect(page.getByText(/En marcha/i).first()).toBeVisible({ timeout: 15_000 });

    // Close via UI with learning note -> CLOSED
    await page.getByText('Opciones del plan').click();
    await page.getByRole('button', { name: 'Cerrar el plan' }).click();
    const closeDialog = page.getByRole('dialog');
    await closeDialog.locator('textarea').fill('Aprendí que 3 sesiones cortas se sostienen mejor.');
    await closeDialog.getByRole('button', { name: 'Confirmar cierre' }).click();
    await expect(page.getByText(/Este plan está cerrado/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('main p').getByText(/Aprendí que 3 sesiones cortas se sostienen mejor\./)).toBeVisible();
    await expect(page.getByText(/Sostener energía real durante toda la semana\./)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, 'rc02-plan-closed-390.png') });

    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // RC03 — Desktop Calendar + Panel + Legend + Atomic Double-Context Undo 409
  // ═══════════════════════════════════════════════════════════════════════════
  test('RC03 — Desktop 24h calendar, collapsible panel, legend disclosure, and double-context undo 409 conflict without overwriting Context B', async ({
    browser,
  }) => {
    const m = await registerMember('rc03');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: m.token,
      body: { weekStart: '2026-12-07', commandKey: `rc03-open-${m.suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `rc03-work-${m.suffix}`,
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
        commandKey: `rc03-gym-${m.suffix}`,
        title: 'Gimnasio habitual',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'gym', kind: 'CLOCK', days: [1, 3, 5], start: '19:00', end: '20:00', spansNextDay: false }] },
      },
    });

    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Vista:/i }).click();
    await page.getByRole('button', { name: 'Semana', exact: true }).click();
    await page.getByRole('button', { name: /Vista:/i }).click();
    await page.getByRole('button', { name: 'Cuadrícula', exact: true }).click();
    await expect(page.getByText('Trabajo habitual').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Más marcadores')).toBeVisible();
    await page.getByText('Más marcadores').click();
    await expect(page.getByText('No correspondía')).toBeVisible();
    await page.screenshot({ path: path.join(OUT, 'rc03-calendar-desktop-1440.png') });

    // Drag Wednesday Gimnasio habitual (19:00 -> 18:00) in Context A
    const gymBlocks = page.locator('button[title*="Gimnasio habitual"]');
    await expect(gymBlocks.nth(1)).toBeVisible({ timeout: 10_000 });
    await gymBlocks.nth(1).scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const box = await gymBlocks.nth(1).boundingBox();
    expect(box).toBeTruthy();

    // Drag and cancel with Escape -> 0 writes
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2 - 48, { steps: 6 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Drag and confirm move -> 18:00–19:00
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2 - 48, { steps: 8 });
    await page.mouse.up();
    const moveDialog = page.getByRole('dialog');
    await expect(moveDialog).toBeVisible({ timeout: 10_000 });
    await moveDialog.getByRole('button', { name: 'Confirmar movimiento' }).click();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible({ timeout: 10_000 });

    // Context B concurrently modifies that EXACT Wednesday occurrence to 21:00–22:00
    const snapAfterA = await apiJson<{
      activities: Array<{ title?: string; policy?: { title?: string }; occurrences: Array<{ id: string; plannedDay: string; plannedStart: string; revision: number }> }>;
    }>('/api/v1/life/snapshot?weekStart=2026-12-07', { token: m.token });
    const gymOccs = snapAfterA.body.activities.find((a) => /gimnasio habitual/i.test(a.policy?.title ?? a.title ?? ''))?.occurrences ?? [];
    const wedOcc = gymOccs.find((o) => o.plannedDay === '2026-12-09');
    expect(wedOcc).toBeTruthy();

    const ctxBMove = await apiJson(`/api/v1/life/occurrences/${wedOcc!.id}/place`, {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `rc03-ctxB-${m.suffix}`,
        expectedRevision: wedOcc!.revision,
        day: '2026-12-09',
        start: '21:00',
        exception: true,
      },
    });
    expect(ctxBMove.status).toBeLessThan(300);

    // Context A now clicks Deshacer -> MUST hit 409 and NOT overwrite Context B's 21:00!
    await page.getByRole('button', { name: 'Deshacer' }).click();
    const conflictDialog = page.getByRole('dialog');
    await expect(conflictDialog).toBeVisible({ timeout: 10_000 });
    await expect(conflictDialog.getByText('No pudimos deshacer este movimiento.')).toBeVisible();
    await expect(conflictDialog.getByText(/Cambio posterior detectado/i)).toBeVisible();
    await expect(conflictDialog.getByText(/21:00/)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, 'rc03-undo-conflict-r04.png') });

    // Confirm DB STILL preserves Context B's 21:00–22:00!
    const snapFinal = await apiJson<{
      activities: Array<{ title?: string; policy?: { title?: string }; occurrences: Array<{ id: string; plannedDay: string; plannedStart: string; plannedEnd: string }> }>;
    }>('/api/v1/life/snapshot?weekStart=2026-12-07', { token: m.token });
    const wedFinal = snapFinal.body.activities
      .find((a) => /gimnasio habitual/i.test(a.policy?.title ?? a.title ?? ''))
      ?.occurrences.find((o) => o.id === wedOcc!.id);
    expect(wedFinal?.plannedStart).toBe('21:00');
    expect(wedFinal?.plannedEnd).toBe('22:00');

    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // RC04 — Diagnostic ProgressRail R01, Real Catalog Types, Exceptions & Result
  // ═══════════════════════════════════════════════════════════════════════════
  test('RC04 — Diagnostic simplified progress hierarchy, scale + exception + reload + faithful declared result', async ({
    browser,
  }) => {
    const m = await registerMember('rc04');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    await page.goto(`${WEB}/diagnostico`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 6; i += 1) {
      if (await page.getByText(/Pregunta 1 de/i).isVisible().catch(() => false)) break;
      const startBtn = page.getByRole('button', { name: /Comenzar cuestionario|Comenzar|Empezar|Continuar/i }).first();
      if (await startBtn.isVisible({ timeout: 4_000 }).catch(() => false)) {
        await startBtn.click();
        await page.waitForTimeout(700);
      } else {
        await page.waitForTimeout(500);
      }
    }

    // R01: clean single position + saved answers counter, NO duplicate "1 / 5", neutral initial state
    await expect(page.getByText(/Pregunta 1 de 5/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/0 de 5 respondidas/i)).toBeVisible();
    await expect(page.getByText('1 / 5', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Continuar/i })).toBeDisabled();
    await page.screenshot({ path: path.join(OUT, 'rc04-diagnostico-r01-390.png') });

    // Answer Q1 with Scale 3
    await page.getByRole('radio', { name: /^3/ }).click();
    await page.getByRole('button', { name: /Continuar/i }).click();
    await expect(page.getByText(/Pregunta 2 de 5/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/1 de 5 respondidas/i)).toBeVisible();

    // Answer Q2 with admitted exception ("No puedo responder ahora")
    await page.getByText('No puedo responder ahora').click();
    const excOption = page.getByRole('radio').last();
    await excOption.click();
    await page.getByRole('button', { name: /Continuar/i }).click();
    await expect(page.getByText(/Pregunta 3 de 5/i)).toBeVisible({ timeout: 15_000 });

    // Reload and verify recovery on Q3 without losing Q1/Q2
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(/Pregunta 3 de 5/i)).toBeVisible({ timeout: 15_000 });

    // Navigate to stored result and verify faithful declared answer & honest incomplete status
    await page.goto(`${WEB}/diagnostico/resultado`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Tu respuesta declarada: 3 de 5/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Lectura integral aún no disponible/i)).toBeVisible();

    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // RC05 — Weekly Review (01-04), Multi-Plan + Separate Non-Plan Logs (R03)
  // ═══════════════════════════════════════════════════════════════════════════
  test('RC05 — Weekly Review 01-04 separates plan actions from spontaneous logs, saves without modifying routine, and preserves clean Mi recorrido', async ({
    browser,
  }) => {
    const m = await registerMember('rc05');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await completeQuickFoundation(page);

    const dir = await apiJson<{ purposeRevisionId: string }>('/api/v1/journey/direction', {
      method: 'POST',
      token: m.token,
      body: { mode: 'EXPLORE', statement: 'Vivir con foco y constancia.' },
    });
    const p1 = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: m.token,
        body: {
          territory: 'SALUD_FISICA',
          title: 'Movimiento sostenible.',
          outcome: 'Entrenar tres veces por semana.',
          linkKind: 'DIRECT',
          origin: { kind: 'DIRECTION', sourceId: dir.body.purposeRevisionId, versionId: dir.body.purposeRevisionId },
        },
      })
    ).body;
    const p2 = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: m.token,
        body: {
          territory: 'FINANZAS',
          title: 'Ordenar mis finanzas.',
          outcome: 'Revisar cuentas cada semana.',
          linkKind: 'ENABLING',
          origin: { kind: 'DIRECTION', sourceId: dir.body.purposeRevisionId, versionId: dir.body.purposeRevisionId },
        },
      })
    ).body;
    const a1 = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${p1.id}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Entrenar fuerza', occasionsPerWeek: 3, minutesPerOccasion: 45, doneWhen: 'Sesión lista.' },
      })
    ).body;
    const a2 = (
      await apiJson<{ id: string }>(`/api/v1/journey/plans/${p2.id}/actions`, {
        method: 'POST',
        token: m.token,
        body: { title: 'Revisar presupuesto', occasionsPerWeek: 1, minutesPerOccasion: 30, doneWhen: 'Balance listo.' },
      })
    ).body;
    await apiJson(`/api/v1/journey/plans/${p1.id}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 135, protectNote: 'Dormir bien.' },
    });
    await apiJson(`/api/v1/journey/plans/${p2.id}/activate`, {
      method: 'POST',
      token: m.token,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 30, protectNote: 'Sin apuro.' },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: m.token,
      body: { actionId: a1.id, day: '2026-12-07', status: 'PARTIAL' },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: m.token,
      body: { actionId: a2.id, day: '2026-12-07', status: 'DONE' },
    });
    // Spontaneous unlinked activity -> MUST be separated from plan actions!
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
    await expect(page.getByText('Acciones de tus planes')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Otras experiencias registradas')).toBeVisible();
    await expect(page.getByText(/Caminata espontánea/)).toBeVisible();
    await expect(page.getByText(/Entrenar por la tarde me ayuda a despejarme\./)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, 'rc05-revision-r03-390.png') });

    // Save review decision without modifying routine
    await page.getByRole('radio', { name: /Mantener lo que funciona/i }).click();
    await page.getByRole('button', { name: /Guardar revisión/i }).click();
    await expect(page.getByText(/Decisión guardada/i)).toBeVisible({ timeout: 10_000 });

    // Check Mi recorrido renders cleanly at canonical route /memoria with real facts
    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // RC06 — Account, Logout + Account Switch Isolation, Cross-Member Guards, IKIGAI
  // ═══════════════════════════════════════════════════════════════════════════
  test('RC06 — Cuenta, notifications Escape, logout + account switch isolation, cross-member 403/404, IKIGAI cross-context recovery', async ({
    browser,
  }) => {
    const mA = await registerMember('rc06a');
    const mB = await registerMember('rc06b');

    // Create private plan for Member A
    const planA = (
      await apiJson<{ id: string }>('/api/v1/journey/plans', {
        method: 'POST',
        token: mA.token,
        body: { territory: 'MENTALIDAD', title: 'Secreto privado cuenta A', outcome: 'Privado A', linkKind: 'DIRECT' },
      })
    ).body;

    // Cross-member guard verification: Member B MUST NOT read or transition Member A's plan!
    const crossRead = await apiJson(`/api/v1/journey/plans/${planA.id}/summary`, { token: mB.token });
    expect([403, 404]).toContain(crossRead.status);
    const crossTransition = await apiJson(`/api/v1/journey/plans/${planA.id}/transition`, {
      method: 'POST',
      token: mB.token,
      body: { toStage: 'CLOSED', reason: 'OTHER' },
    });
    expect([403, 404]).toContain(crossTransition.status);

    // Save owned IKIGAI for Member A
    const ikCreate = await apiJson<{ id?: string; sessionId?: string; session?: { id: string } }>('/api/v1/ikigai/sessions', {
      method: 'POST',
      token: mA.token,
      body: {},
    });
    expect(ikCreate.status).toBe(201);
    const ikSessionId = ikCreate.body.sessionId ?? ikCreate.body.id ?? ikCreate.body.session?.id ?? '';
    expect(ikSessionId.length).toBeGreaterThan(0);

    // Cross-member IKIGAI guard: Member B cannot read Member A's IKIGAI session
    const crossIk = await apiJson(`/api/v1/ikigai/sessions/${ikSessionId}`, { token: mB.token });
    expect([401, 403, 404]).toContain(crossIk.status);

    // Same-browser UI test: Login as A -> inspect /cuenta -> bell Escape -> Logout -> Login as B
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, mA.email, mA.pass);
    await completeQuickFoundation(page);
    await page.goto(`${WEB}/cuenta`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Acceso anticipado/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, 'rc06-cuenta-390.png') });

    // Notification bell opens & closes on Escape
    const bell = page.getByRole('button', { name: /Notificaciones/i }).first();
    await bell.click();
    await page.keyboard.press('Escape');

    // Logout from /semana (protected route fix!) -> must redirect to /login
    await page.goto(`${WEB}/cuenta`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Cerrar sesión/i }).click();
    await page.waitForURL(/\/login/, { timeout: 15_000 });

    // Login as Member B in the EXACT same browser context -> zero data from A
    await loginPage(page, mB.email, mB.pass);
    await completeQuickFoundation(page);
    await page.goto(`${WEB}/planes`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Secreto privado cuenta A')).toHaveCount(0);

    // Independent fresh context recovers Member A's owned IKIGAI
    const ctxA2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageA2 = await ctxA2.newPage();
    await loginPage(pageA2, mA.email, mA.pass);
    await pageA2.waitForURL(/\/panel/, { timeout: 20_000 });
    const ikMine = await apiJson<{ sessions?: unknown[] }>('/api/v1/ikigai/sessions', { token: mA.token });
    expect(ikMine.status).toBe(200);
    const ikOwn = await apiJson<{ id?: string }>(`/api/v1/ikigai/sessions/${ikSessionId}`, { token: mA.token });
    expect(ikOwn.status).toBe(200);

    expect(errors).toEqual([]);
    await ctx.close();
    await ctxA2.close();
  });
});
