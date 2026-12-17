import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v8f-evidence');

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

test.describe('MK V8-F — Personal Intelligence, Master Profile, Meaningful Memory & A7 Routine Snapshots (Real Postgres)', () => {
  test.setTimeout(240_000);

  test('Full V8-F vertical acceptance: F0 gaps, F1 Territory, F2 11/11 Diagnostic Responses, F3 Master Profile, F4 Memory + F5 A7 Snapshots & Cross-Member Isolation', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV8fTestPass!2026';

    // ─── 1. Register User A & User B (for cross-member isolation verification) ───
    const emailA = `v8f-a-${suffix}@mk.test`;
    const emailB = `v8f-b-${suffix}@mk.test`;
    const [regA, regB] = await Promise.all([
      apiJson<{ accessToken: string }>('/api/v1/auth/register', {
        method: 'POST',
        body: { email: emailA, password: pass },
      }),
      apiJson<{ accessToken: string }>('/api/v1/auth/register', {
        method: 'POST',
        body: { email: emailB, password: pass },
      }),
    ]);
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);
    const tokenA = regA.body.accessToken;
    const tokenB = regB.body.accessToken;

    // ─── 2. User A completes Foundation with irregular rest + 2 unquantified activities ───
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', emailA);
    await page.fill('input[type="password"]', pass);
    await page.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await page.waitForURL(/\/fundacion/, { timeout: 20_000 });

    await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();
    await page.getByText('Mi descanso es irregular').click();
    await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await page.getByRole('button', { name: /continuar|siguiente/i }).first().click();

    for (let i = 0; i < 2; i += 1) {
      const btn = page.getByRole('button', { name: /Sin horario ni duración por ahora/i });
      await btn.waitFor({ state: 'visible', timeout: 10_000 });
      await btn.click();
    }
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });

    // Verify A7 captured 1 FOUNDATION_CONFIRMED snapshot atomically
    const snapsAfterFoundation = await apiJson<{
      snapshots: Array<{ id: string; source: string; activityCount: number; payload: { activities: Array<{ activityId: string; title: string }> } }>;
    }>('/api/v1/life/routine-snapshots', { token: tokenA });
    expect(snapsAfterFoundation.status).toBe(200);
    expect(snapsAfterFoundation.body.snapshots.length).toBe(1);
    expect(snapsAfterFoundation.body.snapshots[0].source).toBe('FOUNDATION_CONFIRMED');
    const firstSnapId = snapsAfterFoundation.body.snapshots[0].id;

    // Cross-member isolation check: User B must NOT read User A's snapshot
    // First confirm User B's foundation isn't even needed — must get 403 or 404 (never 200!)
    const crossRead = await apiJson(`/api/v1/life/routine-snapshots/${firstSnapId}`, { token: tokenB });
    expect([403, 404]).toContain(crossRead.status);

    // ─── 3. F0: Inicio without plan — "Actividad habitual", contextual quick-register, NO prepare needed ───
    await page.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Lo que forma parte de tu vida')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Sin duración definida')).toHaveCount(0);
    await expect(page.getByText('Actividad habitual').first()).toBeVisible();

    // Contextually register first unquantified activity via its quick-register button
    await page.getByRole('button', { name: /^Registrar (Trabajo|Trabajar|Gimnasio|Ejercicio|Deporte)/i }).first().click();
    await expect(page.getByRole('button', { name: /Guardar lo que hice/i })).toBeVisible({ timeout: 8_000 });
    await page.getByRole('button', { name: /Guardar lo que hice/i }).click();
    await expect(page.getByRole('button', { name: /Guardar lo que hice/i })).toBeHidden({ timeout: 10_000 });
    await expect(page.getByText('Registrada hoy').first()).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, '01-home-unquantified-390.png'), fullPage: true });

    // 320px overflow check on Inicio
    await page.setViewportSize({ width: 320, height: 640 });
    const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow320).toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 390, height: 844 });

    // ─── 4. F0: Semana Vivida hides ABSENT materialization banner & planning grid switchers ───
    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Vista previa', { exact: true })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('tab', { name: 'Vivida' }).click();
    await expect(page.getByText('Vista previa', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Presentación' })).toHaveCount(0);
    await expect(page.getByText('MAPA HORARIO')).toHaveCount(0);
    await expect(page.getByText(/Cargando experiencias/)).toBeHidden({ timeout: 10_000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, '02-week-lived-absent-390.png'), fullPage: true });

    // Switch back to Organizada — ABSENT banner stays preserved
    await page.getByRole('tab', { name: 'Organizada' }).click();
    await expect(page.getByText('Vista previa', { exact: true })).toBeVisible();

    // ─── 5. F5 (A7): Conscious template mutation creates 2nd snapshot; retry is idempotent; openWeek does NOT create snapshot ───
    const tplRes = await apiJson<{
      activities: Array<{ id: string; policyRevision: number; policy: { title: string; typeKey: string } }>;
    }>('/api/v1/life/template', { token: tokenA });
    expect(tplRes.status).toBe(200);
    const gymAct = tplRes.body.activities.find((a) => /gimnasio|ejercicio|deporte/i.test(a.policy?.title ?? '')) ?? tplRes.body.activities[0];

    // Rename existing activity AND attach canonical territory SALUD_FISICA (explicit user choice)
    const renameCmd = `v8f-rename-${suffix}`;
    const renameRes = await apiJson(`/api/v1/life/activities/${gymAct.id}/policy`, {
      method: 'POST',
      token: tokenA,
      body: {
        commandKey: renameCmd,
        expectedPolicyRevision: gymAct.policyRevision,
        title: 'Entrenamiento funcional',
        territory: 'SALUD_FISICA',
      },
    });
    expect([200, 201]).toContain(renameRes.status);

    // Retry exact same commandKey -> idempotent, must NOT create duplicate snapshot!
    const retryRes = await apiJson(`/api/v1/life/activities/${gymAct.id}/policy`, {
      method: 'POST',
      token: tokenA,
      body: {
        commandKey: renameCmd,
        expectedPolicyRevision: gymAct.policyRevision,
        title: 'Entrenamiento funcional',
        territory: 'SALUD_FISICA',
      },
    });
    expect([200, 201]).toContain(retryRes.status);

    // Add a new habitual activity ("Lectura")
    const addCmd = `v8f-add-lectura-${suffix}`;
    const addRes = await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: tokenA,
      body: {
        commandKey: addCmd,
        title: 'Lectura nocturna',
        typeKey: 'learning',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: {
          version: 1,
          lines: [{ key: 'read', kind: 'UNQUANTIFIED' }],
        },
        territory: 'MENTALIDAD',
      },
    });
    expect([200, 201]).toContain(addRes.status);

    // Open concrete week -> MUST NOT create a routine snapshot!
    const openWk = await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: tokenA,
      body: { commandKey: `v8f-openwk-${suffix}`, weekStart: '2026-12-07' },
    });
    expect([200, 201]).toContain(openWk.status);

    const snapsAfterMutations = await apiJson<{
      snapshots: Array<{ id: string; source: string; activityCount: number }>;
    }>('/api/v1/life/routine-snapshots', { token: tokenA });
    expect(snapsAfterMutations.status).toBe(200);
    // Exact count: 1 foundation + 1 rename + 1 add = 3 (retry did NOT duplicate, openWeek did NOT add!)
    expect(snapsAfterMutations.body.snapshots.length).toBe(3);

    // ─── 6. Save provisional Direction (EXPLORE), daily reflection (linked to SALUD_FISICA), & weekly review decision ───
    const dirRes = await apiJson('/api/v1/journey/direction', {
      method: 'POST',
      token: tokenA,
      body: {
        mode: 'EXPLORE',
        statement: 'Construir una vida con energía física, enfoque profesional y tiempo para mi familia.',
      },
    });
    expect([200, 201]).toContain(dirRes.status);
    await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenA,
      body: {
        day: '2026-12-07',
        feeling: 'GOOD',
        note: 'Entrenar por la tarde me ayuda a despejarme.',
        linkedTerritory: 'SALUD_FISICA',
      },
    });
    await apiJson('/api/v1/life/week-reviews', {
      method: 'POST',
      token: tokenA,
      body: {
        weekStart: '2026-12-07',
        decision: 'ADJUST_NEXT_WEEK',
        note: 'Mantener las caminatas y mover las sesiones cuando llueva.',
        adjustmentSummary: 'Mover entrenamiento a martes y jueves',
      },
    });

    // ─── 7. F2: Complete Mentalidad 11/11 real diagnostic questions & verify /diagnostico/resultado ───
    type QDto = { id: string; type: string; options?: Array<{ id: string; value: string }> };
    const startDiag = await apiJson<{ nextStep?: { type: string; data?: QDto } }>(
      '/api/v1/diagnostic/territory/mentalidad/start',
      { method: 'POST', token: tokenA },
    );
    expect([200, 201]).toContain(startDiag.status);

    let currentQ: QDto | null =
      startDiag.body?.nextStep?.type === 'question' && startDiag.body.nextStep.data?.id
        ? startDiag.body.nextStep.data
        : null;
    let answeredCount = 0;
    for (let guard = 0; guard < 25 && currentQ; guard += 1) {
      const opts = currentQ.options ?? [];
      const pick = opts[Math.min(2, opts.length - 1)];
      const sub = await apiJson<{
        nextStep?: { type: string; data?: QDto & { moduleSlug?: string } };
      }>('/api/v1/diagnostic/response', {
        method: 'POST',
        token: tokenA,
        body: {
          questionId: currentQ.id,
          selectedOptionIds: pick ? [pick.id] : [],
          freeText: opts.length === 0 ? 'Claridad en mis decisiones cotidianas' : undefined,
        },
      });
      expect([200, 201]).toContain(sub.status);
      answeredCount += 1;
      const step = sub.body?.nextStep;
      if (step?.type === 'question' && step.data?.id) {
        currentQ = step.data;
      } else {
        currentQ = null;
      }
    }
    expect(answeredCount).toBeGreaterThanOrEqual(11);

    // Verify GET /api/v1/diagnostic/responses returns grouped declared answers with catalog anchors
    const declaredRes = await apiJson<{
      totalAnswered: number;
      modules: Array<{ moduleTitle: string; items: Array<{ promptEs: string; options: Array<{ value: string; label: string }> }> }>;
    }>('/api/v1/diagnostic/responses', { token: tokenA });
    expect(declaredRes.status).toBe(200);
    expect(declaredRes.body.totalAnswered).toBe(answeredCount);
    expect(declaredRes.body.modules.length).toBeGreaterThanOrEqual(1);

    await page.goto(`${WEB}/diagnostico/resultado`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Una mirada a lo que has compartido.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Tus respuestas por módulo')).toBeVisible();
    await expect(page.getByText('Tu lectura integral todavía no está disponible')).toBeVisible();
    // Open scale meaning disclosure to verify catalog anchors render cleanly
    const scaleDisclosure = page.getByText('Significado de la escala +').first();
    if (await scaleDisclosure.isVisible()) {
      await scaleDisclosure.click();
    }
    await page.screenshot({ path: path.join(OUT, '03-diagnostic-responses-390.png'), fullPage: true });

    // ─── 8. F1: /ambito/salud_fisica — explicit habitual activity, plan CTA, linked reflection ───
    await page.goto(`${WEB}/ambito/salud_fisica`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Lo que forma parte de tu vida')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Entrenamiento funcional')).toBeVisible();
    await expect(page.getByText('Lo que estás construyendo')).toBeVisible();
    await expect(page.getByText(/Entrenar por la tarde me ayuda a despejarme/)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '04-territory-salud-390.png'), fullPage: true });

    // ─── 9. F3: /perfil (390×844 + 1440×900) — consistent provisional direction, conceptual pillars, reflection, habitual count ───
    await page.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Lo que conoces sobre ti.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Los pilares de Human Mastery')).toBeVisible();
    await expect(page.getByText('Representación conceptual, no una medición.')).toBeVisible();
    await expect(page.getByText('Lo que estás aprendiendo')).toBeVisible();
    await expect(page.getByText(/Entrenar por la tarde me ayuda a despejarme/)).toBeVisible();
    await expect(page.getByText(/actividades reconocidas/)).toBeVisible();
    // Crucial F3 invariant: provisional direction in hero must NOT also display "Explora lo que quieres construir"
    await expect(page.getByText('Explora lo que quieres construir')).toHaveCount(0);
    await page.screenshot({ path: path.join(OUT, '05-profile-mobile-390.png'), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, '06-profile-desktop-1440.png'), fullPage: true });

    // ─── 10. F4 + F5: /memoria (390×844 + 1440×900) — filters, reflection, week decision, A7 RoutineEvolutionDiff ───
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Tu historia, en construcción.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('7 de diciembre de 2026')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Autoconocimiento' })).toBeVisible();
    await expect(page.getByText('Decidiste adaptar tu próxima semana')).toBeVisible();
    await expect(page.getByText('Cómo ha cambiado tu rutina.')).toBeVisible();
    await expect(page.getByText('Lectura nocturna')).toBeVisible();
    await expect(page.getByText(/Incorporada/)).toBeVisible();
    await expect(page.getByText('Estos cambios describen tu organización. No determinan si tu vida mejoró o empeoró.')).toBeVisible();
    await expect(page.getByText('Tu rutina vigente')).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '07-memory-evolution-390.png'), fullPage: true });

    // Switch Antes dropdown to earliest Foundation snapshot so rename shows as CHANGED (NOT removed + added!)
    const beforeSelect = page.getByLabel('Antes');
    const firstOptVal = await beforeSelect.locator('option').first().getAttribute('value');
    if (firstOptVal) {
      await beforeSelect.selectOption(firstOptVal);
      await expect(page.getByText(/Antes llamada/)).toBeVisible();
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, '08-memory-desktop-1440.png'), fullPage: true });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    await ctx.close();
  });
});
