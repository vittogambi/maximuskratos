import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v10-1-evidence');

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

async function completeSimpleFoundation(page: import('@playwright/test').Page, email: string, pass: string) {
  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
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
}

test.describe('MK V10.1 — Living Calendar & Daily Experience (Real Isolated Postgres)', () => {
  test.setTimeout(300_000);

  test('Full V10.1 acceptance: Retrospective-only execution policy, LivingDateStrip week/month + keyboard, Past/Today/Future Inicio, Historical PlanDetail, Unified Multi-Plan Review & Desktop Semana', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV101TestPass!2026';

    const emailA = `v101-a-${suffix}@mk.test`;
    const emailB = `v101-b-${suffix}@mk.test`;
    const [regA, regB] = await Promise.all([
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailA, password: pass } }),
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailB, password: pass } }),
    ]);
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);
    const tokenA = regA.body.accessToken;
    const tokenB = regB.body.accessToken;

    // ═══════════════════════════════════════════════════════════════════════════
    // CRITERION 1: Past day without opened week + Retrospective writes + Future API rejection
    // ═══════════════════════════════════════════════════════════════════════════
    const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageA = await ctxA.newPage();
    await completeSimpleFoundation(pageA, emailA, pass);

    // Direct API rejections on future & invalid dates (MK_CLOCK_DAY = 2026-12-07)
    const futureLog = await apiJson<{ code?: string }>('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-10', title: 'No permitido en futuro', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect(futureLog.status).toBe(409);
    expect(futureLog.body.code).toBe('FUTURE_EXECUTION_DATE');

    const futureRef = await apiJson<{ code?: string }>('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-10', note: 'Reflexión futura prohibida' },
    });
    expect(futureRef.status).toBe(409);
    expect(futureRef.body.code).toBe('FUTURE_EXECUTION_DATE');

    const invalidDateLog = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-02-30', title: 'Fecha inválida', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect(invalidDateLog.status).toBe(400);

    // Confirm ZERO future rows persisted
    const futureLogsCheck = await apiJson<{ logs: unknown[] }>('/api/v1/life/activity-logs?from=2026-12-08&to=2026-12-31', { token: tokenA });
    expect(futureLogsCheck.body.logs).toHaveLength(0);

    // Past day (2026-12-04) retrospective log & reflection without opening week
    const pastLog = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-04', title: 'Caminata del viernes', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect([200, 201]).toContain(pastLog.status);

    const pastRef = await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-04', feeling: 'GOOD', note: 'Cerrar la semana caminando me despejó la cabeza.' },
    });
    expect([200, 201]).toContain(pastRef.status);

    // Verify ABSENT stayed ABSENT and calendar-summary reports 2026-12-04 accurately
    const snapA = await apiJson<{ mode: string }>('/api/v1/life/snapshot', { token: tokenA });
    expect(snapA.body.mode).toBe('ABSENT');

    const sumA = await apiJson<{
      days: Array<{ date: string; plannedCount: number; completedCount: number; reflectionCount: number; canRecord: boolean }>;
    }>('/api/v1/life/calendar-summary?from=2026-12-01&to=2026-12-14', { token: tokenA });
    expect(sumA.status).toBe(200);
    const dec4 = sumA.body.days.find((d) => d.date === '2026-12-04');
    expect(dec4?.completedCount).toBe(1);
    expect(dec4?.reflectionCount).toBe(1);
    expect(dec4?.canRecord).toBe(true);
    // Unquantified activities without days must NOT add daily plannedCount dots
    const dec9 = sumA.body.days.find((d) => d.date === '2026-12-09');
    expect(dec9?.plannedCount).toBe(0);
    expect(dec9?.canRecord).toBe(false);

    // Open Inicio on past date 2026-12-04 and verify retrospective view + reload persistence
    await pageA.goto(`${WEB}/panel?fecha=2026-12-04`, { waitUntil: 'networkidle' });
    await expect(pageA.getByRole('heading', { name: 'Así viviste este día.' })).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText('Caminata del viernes')).toBeVisible();
    await expect(pageA.getByText(/Cerrar la semana caminando me despejó/i)).toBeVisible();
    await pageA.reload({ waitUntil: 'networkidle' });
    await expect(pageA.getByText('Caminata del viernes')).toBeVisible({ timeout: 15_000 });
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '02-inicio-pasado-390.png') });
    await ctxA.close();

    // ═══════════════════════════════════════════════════════════════════════════
    // CRITERION 2–5: Active multi-plan Account B, markers, future UI, month grid,
    // historical PlanDetail, unified multi-plan Review, Desktop Semana & Profile
    // ═══════════════════════════════════════════════════════════════════════════
    const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageB = await ctxB.newPage();
    const errorsB: string[] = [];
    pageB.on('pageerror', (err) => errorsB.push(String(err)));
    await completeSimpleFoundation(pageB, emailB, pass);

    // Open week & add quantified Trabajo (Mon-Fri 09:00-18:00) + Gimnasio (Mon/Wed/Fri 19:00-20:00)
    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: tokenB,
      body: { weekStart: '2026-12-07', commandKey: `v101-open-${suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: tokenB,
      body: {
        commandKey: `v101-work-${suffix}`,
        title: 'Trabajo habitual',
        typeKey: 'work',
        commitment: 'REQUIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'work', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', spansNextDay: false }] },
      },
    });
    const gymCreated = await apiJson<{ activities: Array<{ id: string; policy?: { title?: string } }> }>('/api/v1/life/activities', {
      method: 'POST',
      token: tokenB,
      body: {
        commandKey: `v101-gym-${suffix}`,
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

    // Direction v1 -> Plan 1 (with verified origin) -> Direction v2 -> Plan 2
    const dirV1 = await apiJson<{ purposeRevisionId: string }>('/api/v1/journey/direction', {
      method: 'POST',
      token: tokenB,
      body: { mode: 'EXPLORE', statement: 'Construir una vida con energía física y enfoque.' },
    });
    const plan1 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenB,
      body: {
        title: 'Movimiento sostenible.',
        territory: 'SALUD_FISICA',
        outcome: 'Entrenar tres veces por semana de forma constante.',
        linkKind: 'DIRECT',
        origin: { kind: 'DIRECTION', sourceId: dirV1.body.purposeRevisionId, versionId: dirV1.body.purposeRevisionId },
      },
    });
    const plan1Id = plan1.body.id;

    const act1 = await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan1Id}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 60, doneWhen: 'Sesión completa.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan1Id}/activate`, {
      method: 'POST',
      token: tokenB,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 180, protectNote: 'Cuidar el descanso.' },
    });
    await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: tokenB,
      body: { planActionId: act1.body.id, lifeActivityId: gymAct!.id },
    });

    const plan2 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenB,
      body: {
        title: 'Ordenar mis finanzas.',
        territory: 'FINANZAS',
        outcome: 'Balance semanal claro.',
        linkKind: 'ENABLING',
      },
    });
    const plan2Id = plan2.body.id;
    const act2 = await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan2Id}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Revisar presupuesto semanal', occasionsPerWeek: 1, minutesPerOccasion: 30, doneWhen: 'Presupuesto al día.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan2Id}/activate`, {
      method: 'POST',
      token: tokenB,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 30, protectNote: 'Sin sobrecarga.' },
    });

    // Direct API rejection on future action record!
    const futureActionRec = await apiJson<{ code?: string }>('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act1.body.id, day: '2026-12-12', status: 'DONE', expectedRevision: null },
    });
    expect(futureActionRec.status).toBe(409);
    expect(futureActionRec.body.code).toBe('FUTURE_EXECUTION_DATE');

    // Record 2 distinct occurrences on today (2026-12-07): PARTIAL & DONE, plus 1 DONE on past day (2026-12-05) and Plan 2 DONE
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act1.body.id, day: '2026-12-07', occurrenceKey: 'default', status: 'PARTIAL', expectedRevision: null },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act1.body.id, day: '2026-12-07', occurrenceKey: 'occ-2', status: 'DONE', expectedRevision: null },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act1.body.id, day: '2026-12-05', occurrenceKey: 'default', status: 'DONE', expectedRevision: null },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act2.body.id, day: '2026-12-07', occurrenceKey: 'default', status: 'DONE', expectedRevision: null },
    });
    await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenB,
      body: { day: '2026-12-07', feeling: 'GOOD', note: 'Entrenar por la tarde me ayuda a despejarme.', linkedPlanId: plan1Id },
    });

    // Today Inicio (390×844) with LivingDateStrip markers
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('heading', { name: 'Tu día, a tu manera.' })).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText('DICIEMBRE 2026')).toBeVisible();
    await pageB.waitForTimeout(400);
    await pageB.screenshot({ path: path.join(OUT, '01-inicio-hoy-390.png') });

    // Select Future Day (2026-12-09 Wednesday) on LivingDateStrip -> NO recording allowed!
    await pageB.getByRole('button', { name: /Miércoles 9 de diciembre/i }).click();
    await expect(pageB.getByRole('heading', { name: 'Organiza lo que viene.' })).toBeVisible({ timeout: 10_000 });
    await expect(pageB.getByText('Podrás registrar lo ocurrido cuando llegue este día.')).toBeVisible();
    await expect(pageB.getByRole('button', { name: /Registrar algo/i })).toHaveCount(0);
    await pageB.waitForTimeout(350);
    await pageB.screenshot({ path: path.join(OUT, '03-inicio-futuro-390.png') });

    // Toggle Month Grid View + test keyboard ArrowLeft
    await pageB.getByRole('button', { name: 'Ver mes' }).first().click();
    await expect(pageB.getByRole('group', { name: 'Días del mes' })).toBeVisible({ timeout: 10_000 });
    await pageB.getByRole('button', { name: /Miércoles 9 de diciembre/i }).focus();
    await pageB.keyboard.press('ArrowLeft');
    await expect(pageB).toHaveURL(/fecha=2026-12-08/);
    await pageB.waitForTimeout(350);
    await pageB.screenshot({ path: path.join(OUT, '04-mes-calendario-390.png') });

    // Historical PlanDetail: navigate to previous week (2026-12-05) without mutating
    await pageB.goto(`${WEB}/planes/${plan1Id}`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('De dónde nació este cambio')).toBeVisible({ timeout: 15_000 });
    await pageB.getByRole('button', { name: 'Semana anterior' }).click();
    await expect(pageB.getByText('Semana anterior')).toBeVisible({ timeout: 10_000 });
    await expect(pageB.getByText('1 realizada', { exact: true })).toBeVisible({ timeout: 10_000 });
    await pageB.waitForTimeout(350);
    await pageB.screenshot({ path: path.join(OUT, '05-plan-historico-390.png') });

    // Unified Multi-Plan Weekly Review (01 · Lo que ocurrió with both plans compactly)
    await pageB.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('01 · Lo que ocurrió')).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText('Movimiento sostenible.')).toBeVisible();
    await expect(pageB.getByText('Ordenar mis finanzas.')).toBeVisible();
    await pageB.waitForTimeout(350);
    await pageB.screenshot({ path: path.join(OUT, '06-revision-unificada-390.png') });

    // 320px overflow check on Inicio
    await pageB.setViewportSize({ width: 320, height: 680 });
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await pageB.waitForTimeout(250);
    const overflow320 = await pageB.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow320).toBeLessThanOrEqual(2);

    // Desktop 1440×900 Semana (Esta semana + LivingDateStrip)
    await pageB.setViewportSize({ width: 1440, height: 900 });
    await pageB.goto(`${WEB}/semana`, { waitUntil: 'networkidle' });
    await pageB.getByRole('tab', { name: 'Esta semana' }).click();
    await expect(pageB.getByText('DICIEMBRE 2026', { exact: true })).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(400);
    await pageB.screenshot({ path: path.join(OUT, '07-semana-desktop-1440.png') });

    // Confirm Perfil Maestro original sculpture preserved + reduced-motion safe
    await pageB.emulateMedia({ reducedMotion: 'reduce' });
    await pageB.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    const statue = pageB.locator('img[src="/images/landing/statue-standing.png"]');
    await expect(statue).toBeVisible({ timeout: 15_000 });
    const dims = await statue.evaluate((el) => ({
      w: (el as HTMLImageElement).naturalWidth,
      h: (el as HTMLImageElement).naturalHeight,
    }));
    expect(dims.w).toBeGreaterThan(200);
    await pageB.waitForTimeout(350);
    await pageB.screenshot({ path: path.join(OUT, '08-perfil-preservado-1440.png') });

    await ctxB.close();
    expect(errorsB).toEqual([]);
  });
});
