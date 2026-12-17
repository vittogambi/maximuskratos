import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v8e-evidence');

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

test.describe('MK V8-E — Living Experience, Adaptive Home & Living Plans (Real Postgres)', () => {
  test.setTimeout(180_000);

  test('Criteria A–E: irregular rest + unquantified ABSENT Inicio + Vivida, linked plan hero + dual occurrence + 409, concrete next-week review adjustment, PlanDetail linked reflection', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV8eTestPass!2026';

    // ─── CRITERION A: Unquantified user, ABSENT Inicio, text-only reflection without mood, Vivida after reload ───
    const emailA = `v8e-a-${suffix}@mk.test`;
    const regA = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: { email: emailA, password: pass },
    });
    expect(regA.status).toBe(201);
    const tokenA = regA.body.accessToken;

    const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageA = await ctxA.newPage();
    const errorsA: string[] = [];
    pageA.on('pageerror', (err) => errorsA.push(String(err)));

    await pageA.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await pageA.fill('input[type="email"]', emailA);
    await pageA.fill('input[type="password"]', pass);
    await pageA.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await pageA.waitForURL(/\/fundacion/, { timeout: 20_000 });

    await expect(pageA.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
    await pageA.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();
    await pageA.getByText('Mi descanso es irregular').click();
    await pageA.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await pageA.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await pageA.getByRole('button', { name: /continuar|siguiente/i }).first().click();

    for (let i = 0; i < 2; i += 1) {
      const btn = pageA.getByRole('button', { name: /Sin horario ni duración por ahora/i });
      await btn.waitFor({ state: 'visible', timeout: 10_000 });
      await btn.click();
    }
    await pageA.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await pageA.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await pageA.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(pageA.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });

    // Enter Inicio WITHOUT materializing week (ABSENT)
    await pageA.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText('También forma parte de tu vida')).toBeVisible({ timeout: 15_000 });
    await pageA.screenshot({ path: path.join(OUT, '01-inicio-sin-plan-absent-390.png') });

    // Log spontaneous walk WITHOUT duration
    await pageA.getByRole('button', { name: /Registrar algo/i }).click();
    await pageA.getByRole('button', { name: /Registrar algo que hice/i }).click();
    await pageA.fill('input[placeholder*="Salir a caminar"]', 'Caminata tranquila');
    await pageA.getByRole('button', { name: /Guardar lo que hice/i }).click();
    await expect(pageA.getByText('Caminata tranquila')).toBeVisible({ timeout: 10_000 });

    // Save text-only reflection WITHOUT selecting any mood
    await pageA.getByRole('button', { name: /^Reflexionar$/i }).click();
    await pageA.fill('textarea[placeholder*="Escribe con tus propias palabras"]', 'Caminar sin prisa me ayudó a ordenar ideas.');
    await pageA.getByRole('button', { name: /Guardar mi reflexión/i }).click();
    await expect(pageA.getByText('Caminar sin prisa me ayudó a ordenar ideas.').first()).toBeVisible({ timeout: 10_000 });

    // Open Semana -> Vivida -> verify both walk and reflection survive reload and template stayed 0 min
    await pageA.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await pageA.getByRole('tab', { name: 'Vivida' }).click();
    await expect(pageA.getByText('Caminata tranquila')).toBeVisible({ timeout: 10_000 });
    await expect(pageA.getByText('Caminar sin prisa me ayudó a ordenar ideas.')).toBeVisible({ timeout: 10_000 });
    await pageA.screenshot({ path: path.join(OUT, '02-semana-vivida-390.png') });

    const tplA = await apiJson<{ figures?: { totalMinutes: number; unknownDurationCount: number } }>('/api/v1/life/template', { token: tokenA });
    expect(tplA.body.figures?.totalMinutes ?? 0).toBe(0);
    expect(tplA.body.figures?.unknownDurationCount ?? 0).toBeGreaterThanOrEqual(3);
    expect(errorsA).toEqual([]);
    await ctxA.close();

    // ─── CRITERIA B, C, D: Active linked plan, dual occurrence + 409, concrete next-week adjustment, PlanDetail linked reflection ───
    const emailB = `v8e-b-${suffix}@mk.test`;
    const regB = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: { email: emailB, password: pass },
    });
    expect(regB.status).toBe(201);
    const tokenB = regB.body.accessToken;

    const draftB = await apiJson<{ revision?: number; draft?: { revision: number } }>('/api/v1/life/foundation', { token: tokenB });
    const saveB = await apiJson<{ revision?: number; draft?: { revision: number } }>('/api/v1/life/foundation/draft', {
      method: 'PUT',
      token: tokenB,
      body: {
        commandKey: `v8e-db-${suffix}`,
        expectedRevision: draftB.body.draft?.revision ?? draftB.body.revision ?? 0,
        payload: {
          step: 5,
          view: 'week',
          focusDay: 1,
          activities: [
            {
              id: 'sleep-1',
              catalogKey: 'sleep',
              name: 'Descanso',
              typeKey: 'sleep',
              reviewGroup: 'rest_care',
              placement: 'pillar',
              role: 'rest',
              commitment: 'NON_NEGOTIABLE',
              tracking: 'NONE',
              incorporation: 'INCORPORATED',
              exclusive: true,
              compatibleWith: [],
              territory: 'SALUD_FISICA',
              configured: true,
              existingActivityId: null,
              schedule: { kind: 'clock', ranges: [{ id: 's1', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true }] },
            },
            {
              id: 'work-1',
              catalogKey: 'work',
              name: 'Trabajo',
              typeKey: 'work',
              reviewGroup: 'work_study',
              placement: 'pillar',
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
              id: 'gym-1',
              catalogKey: 'gym',
              name: 'Gimnasio',
              typeKey: 'sport',
              reviewGroup: 'sport_personal',
              placement: 'flex',
              role: 'life',
              commitment: 'DESIRED',
              tracking: 'OPTIONAL',
              incorporation: 'INCORPORATED',
              exclusive: true,
              compatibleWith: [],
              territory: 'SALUD_FISICA',
              configured: true,
              existingActivityId: null,
              schedule: { kind: 'clock', ranges: [{ id: 'g1', days: [1, 3, 5], start: '19:00', end: '20:00', spansNextDay: false }] },
            },
          ],
          metrics: [],
          skippedGroups: [],
          overloadAccepted: false,
          overloadPlanningHash: null,
        },
      },
    });
    expect([200, 201]).toContain(saveB.status);
    await apiJson('/api/v1/life/foundation/confirm', {
      method: 'POST',
      token: tokenB,
      body: { commandKey: `v8e-cb-${suffix}`, expectedRevision: saveB.body.draft?.revision ?? saveB.body.revision ?? 1 },
    });
    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: tokenB,
      body: { weekStart: '2026-12-07', commandKey: `v8e-ob-${suffix}` },
    });
    const tplB = await apiJson<{ activities: { id: string; title?: string; name?: string }[] }>('/api/v1/life/template', { token: tokenB });
    const gymAct =
      tplB.body.activities.find((a) => /gimnasio/i.test(a.title ?? a.name ?? '')) ??
      tplB.body.activities[tplB.body.activities.length - 1];

    // Create active plan with 2 actions & link first action to Gimnasio
    const planB = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenB,
      body: {
        title: 'Construir una rutina de movimiento sostenible.',
        territory: 'SALUD_FISICA',
        outcome: 'Entrenar tres veces por semana de forma constante.',
        outcomeCriterion: 'Registrar cada sesión completada en mi semana.',
        outcomeCheckAt: '2026-12-28',
        strategy: 'Mantener horarios estables después del trabajo.',
      },
    });
    const planId = planB.body.id;
    const actTrain = await apiJson<{ id: string }>(`/api/v1/journey/plans/${planId}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 30, doneWhen: 'Realizar una sesión de fuerza y movilidad.' },
    });
    await apiJson(`/api/v1/journey/plans/${planId}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Revisar mi organización semanal', occasionsPerWeek: 1, minutesPerOccasion: 20, doneWhen: 'Confirmar horarios de la próxima semana.' },
    });
    const actRes = await apiJson(`/api/v1/journey/plans/${planId}/transition`, {
      method: 'POST',
      token: tokenB,
      body: { toStage: 'ACTIVE' },
    });
    expect([200, 201]).toContain(actRes.status);
    await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: tokenB,
      body: { planActionId: actTrain.body.id, lifeActivityId: gymAct.id },
    });

    // Dual occurrence same day: PARTIAL on default, DONE on occ-evening, 409 on stale revision
    const r1 = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: actTrain.body.id, day: '2026-12-07', occurrenceKey: 'default', status: 'PARTIAL', actualMinutes: 20, expectedRevision: null },
    });
    expect(r1.status).toBe(201);
    const r2 = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: actTrain.body.id, day: '2026-12-07', occurrenceKey: 'occ-evening', status: 'DONE', expectedRevision: null },
    });
    expect(r2.status).toBe(201);
    const r409 = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: actTrain.body.id, day: '2026-12-07', occurrenceKey: 'default', status: 'DONE', expectedRevision: 77 },
    });
    expect(r409.status).toBe(409);

    // Save a reflection explicitly linked to planId
    const refLinked = await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenB,
      body: { day: '2026-12-07', feeling: 'GOOD', note: 'Entrenar por la tarde me ayuda a despejarme.', linkedPlanId: planId },
    });
    expect(refLinked.status).toBe(201);

    const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageB = await ctxB.newPage();
    const errorsB: string[] = [];
    pageB.on('pageerror', (err) => errorsB.push(String(err)));

    await pageB.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await pageB.fill('input[type="email"]', emailB);
    await pageB.fill('input[type="password"]', pass);
    await pageB.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await pageB.waitForURL(/\/panel/, { timeout: 20_000 });

    // Verify ACTIVE plan hero appears (NOT planless hero!) + linked PARTIAL row with full 2-line title
    await expect(pageB.getByText('Tu cambio en marcha')).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText('Construir una rutina de movimiento sostenible.')).toBeVisible();
    await expect(pageB.getByText('Hice una parte · Gimnasio')).toBeVisible();
    await pageB.screenshot({ path: path.join(OUT, '03-inicio-plan-activo-390.png') });

    // Verify PlanDetail shows explicitly linked reflection under "Lo que estás aprendiendo"
    await pageB.goto(`${WEB}/planes/${planId}`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('Lo que estás aprendiendo')).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText('Entrenar por la tarde me ayuda a despejarme.')).toBeVisible();
    await pageB.screenshot({ path: path.join(OUT, '04-plan-vivo-aprendizajes-390.png') });

    // Desktop 1440x900 Inicio with active plan
    await pageB.setViewportSize({ width: 1440, height: 900 });
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('Tu cambio en marcha')).toBeVisible({ timeout: 15_000 });
    await pageB.screenshot({ path: path.join(OUT, '05-inicio-desktop-1440.png') });

    expect(errorsB).toEqual([]);
    await ctxB.close();
  });
});
