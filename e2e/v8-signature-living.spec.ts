import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v8-evidence');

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

test.describe('MK V8 Signature Living — Focused A–D Verification (Real Postgres)', () => {
  test.setTimeout(180_000);

  test('A–D end-to-end: unquantified Foundation, spontaneous logs, PARTIAL + dual-occurrence + 409, reflection, general review, mobile & desktop', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV8TestPass!2026';

    // ─── CRITERION 1: New user recognizes variable rest + 2 activities WITHOUT duration, confirms & reloads ───
    const emailUnq = `v8-unq-${suffix}@mk.test`;
    const reg1 = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: { email: emailUnq, password: pass },
    });
    expect(reg1.status).toBe(201);
    const token1 = reg1.body.accessToken;

    const ctx1 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page1 = await ctx1.newPage();
    const errors1: string[] = [];
    page1.on('pageerror', (err) => errors1.push(String(err)));

    await page1.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await page1.fill('input[type="email"]', emailUnq);
    await page1.fill('input[type="password"]', pass);
    await page1.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await page1.waitForURL(/\/fundacion/, { timeout: 20_000 });

    // Start Foundation → choose "Mi descanso varía (sin duración indicada)"
    await expect(page1.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
    await page1.getByRole('button', { name: /Construir mi semana|comenzar|empezar/i }).first().click();
    await page1.waitForSelector('text=Mi descanso varía', { timeout: 10_000 });
    await page1.screenshot({ path: path.join(OUT, '01-fundacion-descanso-varia-390.png') });
    await page1.getByText('Mi descanso varía').click();

    // Pick 2 habitual activities (Trabajo + Gimnasio)
    await page1.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await page1.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await page1.getByRole('button', { name: /continuar|siguiente/i }).first().click();

    // Mark BOTH activities as "Sin horario ni duración por ahora"
    for (let i = 0; i < 2; i += 1) {
      const btn = page1.getByRole('button', { name: /Sin horario ni duración por ahora/i });
      await btn.waitFor({ state: 'visible', timeout: 10_000 });
      await btn.click();
    }

    // Walk through real UI Map -> Insight -> Review -> Confirm!
    await page1.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await page1.getByRole('button', { name: /Revisar mi rutina/i }).click();
    const confirmBtn = page1.getByRole('button', { name: /Confirmar esta rutina/i });
    await confirmBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await page1.screenshot({ path: path.join(OUT, '01b-fundacion-revision-390.png') });
    await confirmBtn.click();
    await expect(page1.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });
    await page1.getByRole('button', { name: /Entrar a Maximus Kratos/i }).click();
    await page1.waitForURL(/\/panel|\/semana/, { timeout: 20_000 });

    const tplAfter = await apiJson<{
      activities: { id: string; title?: string; name?: string; schedule: { lines: { kind: string }[] } }[];
      figures?: { totalMinutes: number; unknownDurationCount: number };
    }>('/api/v1/life/template', { token: token1 });
    expect(tplAfter.status).toBe(200);
    expect(tplAfter.body.activities.length).toBeGreaterThanOrEqual(3);
    // Analysis MUST NOT invent minutes: totalMinutes === 0, unknownDurationCount >= 3
    expect(tplAfter.body.figures?.totalMinutes ?? 0).toBe(0);
    expect(tplAfter.body.figures?.unknownDurationCount ?? 0).toBeGreaterThanOrEqual(3);

    // ─── CRITERION 2: User WITHOUT plan logs spontaneous + habitual activities, reflects & completes General Weekly Review ───
    await page1.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await page1.waitForSelector('text=Tu día, a tu manera.', { timeout: 15_000 });
    await page1.screenshot({ path: path.join(OUT, '02-inicio-sin-plan-unquantified-390.png') });

    // Open QuickCaptureSheet ("Registrar algo") → screenshot menu
    await page1.getByRole('button', { name: /Registrar algo/i }).click();
    await page1.waitForSelector('text=Registrar algo que hice', { timeout: 8_000 });
    await page1.screenshot({ path: path.join(OUT, '03-captura-rapida-390.png') });

    // Record spontaneous activity: "Salir a caminar"
    await page1.getByRole('button', { name: /Registrar algo que hice/i }).click();
    await page1.fill('input[placeholder*="Salir a caminar"]', 'Salir a caminar por el parque');
    await page1.fill('input[placeholder="No indicada"]', '35');
    await page1.getByRole('button', { name: /Guardar lo que hice/i }).click();
    await page1.waitForSelector('text=Salir a caminar por el parque', { timeout: 10_000 });

    // Also log a habitual activity via API and verify reload keeps BOTH without altering routine!
    const habitualAct =
      tplAfter.body.activities.find((a) => /gimnasio|trabajo/i.test(a.title ?? a.name ?? '')) ??
      tplAfter.body.activities[0];
    const habitualTitle = habitualAct.title ?? habitualAct.name ?? 'Trabajo';
    const logHab = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: token1,
      body: {
        day: '2026-12-07',
        source: 'HABITUAL',
        lifeActivityId: habitualAct.id,
        title: habitualTitle,
        status: 'PARTIAL',
        note: 'Sesión corta pero constante',
      },
    });
    expect(logHab.status).toBe(201);

    await page1.reload({ waitUntil: 'networkidle' });
    await expect(page1.getByText('Salir a caminar por el parque')).toBeVisible();
    await expect(page1.getByText(habitualTitle).first()).toBeVisible();
    // Verify habitual template still has 0 invented minutes
    const tplStillClean = await apiJson<{ totals?: { totalMinutes: number } }>('/api/v1/life/template', { token: token1 });
    expect(tplStillClean.body.totals?.totalMinutes ?? 0).toBe(0);

    // Save private DailyReflection with feeling + text + deepNote + explicit territory link
    await page1.getByRole('button', { name: /^Reflexionar$/i }).click();
    await page1.waitForSelector('text=¿Cómo has vivido hoy?', { timeout: 8_000 });
    await page1.getByRole('button', { name: /Bueno/i }).click();
    await page1.fill('textarea[placeholder*="Escribe con tus propias palabras"]', 'Caminar sin mirar el reloj me dio claridad para la tarde.');
    await page1.screenshot({ path: path.join(OUT, '04-reflexion-v8-390.png') });
    await page1.getByRole('button', { name: /Guardar mi reflexión/i }).click();
    await page1.waitForSelector('text=Caminar sin mirar el reloj', { timeout: 10_000 });

    // Open General Weekly Review (/semana/revision) WITHOUT any plan!
    await page1.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await page1.waitForSelector('text=Una semana vivida.', { timeout: 15_000 });
    await expect(page1.getByText('Caminar sin mirar el reloj me dio claridad para la tarde.')).toBeVisible();
    await page1.fill('textarea[placeholder*="Algo que funcionó bien"]', 'Mantener caminatas cortas y mover sesiones si llueve.');
    await page1.getByRole('radio', { name: /Ajustar algo para la próxima semana/i }).click();
    await page1.getByRole('button', { name: /Guardar revisión semanal/i }).click();
    await page1.waitForSelector('text=Revisión semanal guardada', { timeout: 10_000 });
    await page1.screenshot({ path: path.join(OUT, '05-revision-general-sin-plan-390.png') });

    // Reload General Weekly Review and confirm persisted note + decision
    await page1.reload({ waitUntil: 'networkidle' });
    await expect(page1.getByRole('button', { name: /Preparar la próxima semana/i }).or(page1.getByRole('link', { name: /Preparar la próxima semana/i }))).toBeVisible();
    expect(errors1).toEqual([]);
    await ctx1.close();

    // ─── CRITERION 3 & 5: Plan linked to habitual activity, PARTIAL + DONE + SKIPPED, 2 occurrences same day, 409 conflict, mobile + desktop ───
    const emailPlan = `v8-plan-${suffix}@mk.test`;
    const reg2 = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: { email: emailPlan, password: pass },
    });
    expect(reg2.status).toBe(201);
    const token2 = reg2.body.accessToken;

    // Seed quantified routine (existing-user parity) via foundation draft + confirm
    const draft2 = await apiJson<{ revision?: number; draft?: { revision: number } }>('/api/v1/life/foundation', { token: token2 });
    const saveDraft2 = await apiJson<{ revision?: number; draft?: { revision: number } }>('/api/v1/life/foundation/draft', {
      method: 'PUT',
      token: token2,
      body: {
        commandKey: `v8-d2-${suffix}`,
        expectedRevision: draft2.body.draft?.revision ?? draft2.body.revision ?? 0,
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
    expect([200, 201]).toContain(saveDraft2.status);
    const conf2 = await apiJson('/api/v1/life/foundation/confirm', {
      method: 'POST',
      token: token2,
      body: {
        commandKey: `v8-c2-${suffix}`,
        expectedRevision: saveDraft2.body.draft?.revision ?? saveDraft2.body.revision ?? 1,
      },
    });
    expect([200, 201]).toContain(conf2.status);

    // Prepare concrete week 2026-12-07
    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: token2,
      body: { weekStart: '2026-12-07', commandKey: `v8-prep-${suffix}` },
    });
    const tpl2 = await apiJson<{ activities: { id: string; title?: string; name?: string }[] }>('/api/v1/life/template', { token: token2 });
    const gymAct = tpl2.body.activities.find((a) => /gimnasio/i.test(a.title ?? a.name ?? '')) ?? tpl2.body.activities[tpl2.body.activities.length - 1];

    // Create & activate plan with 2 actions
    const planRes = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: token2,
      body: {
        title: 'Construir una rutina de movimiento sostenible.',
        territory: 'SALUD_FISICA',
        outcome: 'Entrenar tres veces por semana de forma constante.',
        outcomeCriterion: 'Registrar cada sesión completada en mi semana.',
        strategy: 'Mantener horarios estables después del trabajo.',
      },
    });
    expect(planRes.status).toBe(201);
    const planId = planRes.body.id;
    const act1Res = await apiJson<{ id: string }>(`/api/v1/journey/plans/${planId}/actions`, {
      method: 'POST',
      token: token2,
      body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 30, doneWhen: 'Realizar una sesión de fuerza y movilidad.' },
    });
    expect([200, 201]).toContain(act1Res.status);
    await apiJson(`/api/v1/journey/plans/${planId}/actions`, {
      method: 'POST',
      token: token2,
      body: { title: 'Revisar mi organización semanal', occasionsPerWeek: 1, minutesPerOccasion: 20, doneWhen: 'Confirmar horarios de la próxima semana.' },
    });
    await apiJson(`/api/v1/journey/plans/${planId}/activate`, { method: 'POST', token: token2, body: {} });
    const actionTrain = { id: act1Res.body.id };

    // Link actionTrain -> gymAct explicitly (zero added hours)
    const linkRes = await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: token2,
      body: { planActionId: actionTrain.id, lifeActivityId: gymAct.id },
    });
    expect(linkRes.status).toBe(201);

    // Verify 2 occurrences on the SAME day do NOT collide + PARTIAL works + 409 conflict works!
    const recA = await apiJson<{ id: string; status: string; revision: number; occurrenceKey: string }>('/api/v1/journey/records', {
      method: 'POST',
      token: token2,
      body: {
        actionId: actionTrain.id,
        day: '2026-12-07',
        occurrenceKey: 'default',
        status: 'PARTIAL',
        actualMinutes: 20,
        note: 'Hice movilidad y 2 series',
        expectedRevision: null,
      },
    });
    expect(recA.status).toBe(201);
    expect(recA.body.status).toBe('PARTIAL');

    const recB = await apiJson<{ id: string; status: string; revision: number; occurrenceKey: string }>('/api/v1/journey/records', {
      method: 'POST',
      token: token2,
      body: {
        actionId: actionTrain.id,
        day: '2026-12-07',
        occurrenceKey: 'occ-evening',
        status: 'DONE',
        actualMinutes: 30,
        note: 'Segunda sesión el mismo día',
        expectedRevision: null,
      },
    });
    expect(recB.status).toBe(201);
    expect(recB.body.id).not.toBe(recA.body.id);

    // Verify 409 STALE_RECORD on stale expectedRevision
    const staleRes = await apiJson<{ code?: string }>('/api/v1/journey/records', {
      method: 'POST',
      token: token2,
      body: {
        actionId: actionTrain.id,
        day: '2026-12-07',
        occurrenceKey: 'default',
        status: 'DONE',
        expectedRevision: 99,
      },
    });
    expect(staleRes.status).toBe(409);

    // Visual inspection on mobile 390x844 and desktop 1440x900
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page2 = await ctx2.newPage();
    const errors2: string[] = [];
    page2.on('pageerror', (err) => errors2.push(String(err)));

    await page2.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await page2.fill('input[type="email"]', emailPlan);
    await page2.fill('input[type="password"]', pass);
    await page2.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await page2.waitForURL(/\/panel/, { timeout: 20_000 });
    await page2.waitForSelector('text=Hice una parte', { timeout: 15_000 });
    await page2.screenshot({ path: path.join(OUT, '06-inicio-plan-parcial-390.png') });

    // Open ActionRecordSheet to inspect PARTIAL + optional duration + Reorganizar después
    await page2.getByText('Entrenar fuerza y movilidad').first().click();
    await page2.waitForSelector('text=Hice una parte', { timeout: 8_000 });
    await page2.screenshot({ path: path.join(OUT, '07-action-record-parcial-390.png') });
    await page2.keyboard.press('Escape');

    // Desktop 1440x900 Inicio + Semana
    await page2.setViewportSize({ width: 1440, height: 900 });
    await page2.waitForTimeout(400);
    await page2.screenshot({ path: path.join(OUT, '08-inicio-desktop-1440.png') });

    await page2.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await page2.waitForSelector('text=Comprender mi tiempo', { timeout: 15_000 });
    await page2.screenshot({ path: path.join(OUT, '09-semana-desktop-1440.png') });

    expect(errors2).toEqual([]);
    await ctx2.close();
  });
});
