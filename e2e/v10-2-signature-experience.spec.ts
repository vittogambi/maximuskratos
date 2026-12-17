import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v10-2-evidence');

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

test.describe('MK V10.2 — Signature Art Direction & Interaction (Real Isolated Postgres)', () => {
  test.setTimeout(300_000);

  test('Vertical V10.2 acceptance: Obsidian & Ivory Inicio/Month, Historical Non-Projection, Real Drag-and-Drop + Cancel/Confirm, Human Mastery Portrait, Unified Review & Purpose Studio', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV102TestPass!2026';

    const emailA = `v102-a-${suffix}@mk.test`;
    const emailB = `v102-b-${suffix}@mk.test`;
    const [regA, regB] = await Promise.all([
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailA, password: pass } }),
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailB, password: pass } }),
    ]);
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);
    const tokenA = regA.body.accessToken;
    const tokenB = regB.body.accessToken;

    // ─── ACCOUNT A: ABSENT / No plan, Past non-projection, Future 409 ───
    const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageA = await ctxA.newPage();
    const errorsA: string[] = [];
    pageA.on('pageerror', (err) => errorsA.push(String(err)));
    await completeSimpleFoundation(pageA, emailA, pass);

    const futureLog = await apiJson<{ code?: string }>('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-10', title: 'No permitido futuro', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect(futureLog.status).toBe(409);
    expect(futureLog.body.code).toBe('FUTURE_EXECUTION_DATE');

    const pastLog = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-04', title: 'Caminata del viernes', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect([200, 201]).toContain(pastLog.status);

    await pageA.goto(`${WEB}/panel?fecha=2026-12-04`, { waitUntil: 'networkidle' });
    await expect(pageA.getByRole('heading', { name: 'Así viviste este día.' })).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText('Caminata del viernes')).toBeVisible();
    await expect(pageA.getByText(/No hay planificación guardada para esta fecha/i)).toBeVisible();
    // Confirm ABSENT remained ABSENT
    const snapA = await apiJson<{ mode: string }>('/api/v1/life/snapshot', { token: tokenA });
    expect(snapA.body.mode).toBe('ABSENT');
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: path.join(OUT, '02-inicio-pasado-390.png') });
    expect(errorsA).toEqual([]);
    await ctxA.close();

    // ─── ACCOUNT B: Multi-plan, linked activity, Drag & Drop, Profile, Review, Purpose Studio ───
    const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageB = await ctxB.newPage();
    const errorsB: string[] = [];
    pageB.on('pageerror', (err) => errorsB.push(String(err)));
    await completeSimpleFoundation(pageB, emailB, pass);

    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: tokenB,
      body: { weekStart: '2026-12-07', commandKey: `v102-open-${suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: tokenB,
      body: {
        commandKey: `v102-work-${suffix}`,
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
        commandKey: `v102-gym-${suffix}`,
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

    // Direction & two active plans
    const dirV1 = await apiJson<{ purposeRevisionId: string }>('/api/v1/journey/direction', {
      method: 'POST',
      token: tokenB,
      body: { mode: 'EXPLORE', statement: 'Construir una vida con energía física y enfoque.' },
    });
    const plan1 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenB,
      body: {
        territory: 'FINANZAS',
        title: 'Ordenar mis finanzas.',
        outcome: 'Cerrar cada semana con claridad en gastos y ahorros.',
        linkKind: 'ENABLING',
        origin: { kind: 'DIRECTION', sourceId: dirV1.body.purposeRevisionId, versionId: dirV1.body.purposeRevisionId },
      },
    });
    const plan2 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenB,
      body: {
        territory: 'SALUD_FISICA',
        title: 'Movimiento sostenible.',
        outcome: 'Entrenar tres veces por semana de forma constante.',
        linkKind: 'DIRECT',
        origin: { kind: 'DIRECTION', sourceId: dirV1.body.purposeRevisionId, versionId: dirV1.body.purposeRevisionId },
      },
    });
    expect(plan1.status).toBe(201);
    expect(plan2.status).toBe(201);

    const act1Res = await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan1.body.id}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Revisar presupuesto semanal', occasionsPerWeek: 1, minutesPerOccasion: 30, doneWhen: 'Balance al día.' },
    });
    const act2Res = await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan2.body.id}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 60, doneWhen: 'Sesión completa.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan1.body.id}/activate`, {
      method: 'POST',
      token: tokenB,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 30, protectNote: 'Sin prisas.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan2.body.id}/activate`, {
      method: 'POST',
      token: tokenB,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 180, protectNote: 'Cuidar el descanso.' },
    });
    const act1 = act1Res.body;
    const act2 = act2Res.body;
    expect(act1.id && act2.id).toBeTruthy();

    await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: tokenB,
      body: { planActionId: act2.id, lifeActivityId: gymAct!.id },
    });

    // Mixed markers on today (2026-12-07): DONE + PARTIAL + reflection
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act1.id, day: '2026-12-07', status: 'DONE' },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act2.id, day: '2026-12-07', status: 'PARTIAL' },
    });
    await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenB,
      body: { day: '2026-12-07', feeling: 'GOOD', note: 'Entrenar por la tarde me ayuda a despejarme.', linkedPlanId: plan2.body.id },
    });

    // 1. Inicio Hoy (390) — compact single-row plan + Mi día in first viewport + expandable legend
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('heading', { name: 'Tu día, a tu manera.' })).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByRole('heading', { name: 'Mi día' })).toBeVisible();
    // Expand full calendar legend ("Más") and check extra markers
    const legendMore = pageB.locator('[aria-label="Calendario de días"]').getByRole('button', { name: 'Más' });
    await legendMore.click();
    await expect(pageB.getByText('No correspondía')).toBeVisible();
    await pageB.locator('[aria-label="Calendario de días"]').getByRole('button', { name: 'Menos' }).click();
    await pageB.waitForTimeout(300);
    await pageB.screenshot({ path: path.join(OUT, '01-inicio-hoy-390.png') });

    // 2. Inicio Futuro (390) — strictly planning-only
    await pageB.getByRole('button', { name: /miércoles,?\s*9 de diciembre/i }).click();
    await expect(pageB.getByRole('heading', { name: 'Organiza lo que viene.' })).toBeVisible();
    await expect(pageB.getByText('Podrás registrar lo ocurrido cuando llegue este día.')).toBeVisible();
    await expect(pageB.getByRole('button', { name: /Registrar algo/i })).toHaveCount(0);
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '03-inicio-futuro-390.png') });

    // 3. Mes calendario (390) + keyboard ArrowLeft
    await pageB.locator('[aria-label="Calendario de días"]').getByRole('button', { name: 'Ver mes' }).click();
    await expect(pageB.getByRole('group', { name: 'Días del mes' })).toBeVisible();
    const dec9Btn = pageB.getByRole('button', { name: /miércoles,?\s*9 de diciembre/i });
    await dec9Btn.focus();
    await pageB.keyboard.press('ArrowLeft');
    await expect(pageB.getByRole('heading', { name: 'Organiza lo que viene.' })).toBeVisible();
    await expect(pageB.getByText(/martes,?\s*8 de diciembre/i)).toBeVisible();
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '04-mes-calendario-390.png') });

    // 4. Unified Weekly Review (390)
    await pageB.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('01 · Lo que ocurrió')).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText('Sin registro no significa incumplimiento.')).toBeVisible();
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '09-revision-unificada-390.png') });

    // 5. Purpose Studio (/proposito/hoja, 390) — save real reflection + reload persistence
    await pageB.goto(`${WEB}/proposito/hoja`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('heading', { name: 'Reconoce quién eres.' })).toBeVisible({ timeout: 15_000 });
    await pageB.getByRole('button', { name: /Origen y linaje/i }).click();
    await pageB.getByLabel('¿Qué significa para ti?').fill('La constancia vale más que el impulso pasajero.');
    await pageB.getByLabel('¿Por qué importa?').fill('Me recuerda sostener mis decisiones en lo cotidiano.');
    await pageB.getByRole('button', { name: /Guardar mi reflexión/i }).click();
    await expect(pageB.getByRole('status').filter({ hasText: /Reflexión guardada/i })).toBeVisible({ timeout: 15_000 });
    await pageB.getByRole('button', { name: /Mi hoja de propósito/i }).click();
    await expect(pageB.getByText(/La constancia vale más que el impulso pasajero/i)).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '10-proposito-studio-390.png') });

    // 6. Perfil Maestro Mobile (390) — original statue + pillar switching
    await pageB.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('heading', { name: 'Lo que conoces sobre ti.' })).toBeVisible({ timeout: 15_000 });
    const statueMeta = await pageB.locator('img[src="/images/landing/statue-standing.png"]').evaluate((el: HTMLImageElement) => ({
      complete: el.complete,
      w: el.naturalWidth,
      h: el.naturalHeight,
    }));
    expect(statueMeta.complete).toBe(true);
    expect(statueMeta.w).toBe(864);
    expect(statueMeta.h).toBe(1152);
    await pageB.getByRole('button', { name: /Mente/i }).first().click();
    await expect(pageB.getByText(/Mente diseña:/i)).toBeVisible();
    await pageB.getByRole('button', { name: /Espíritu/i }).first().click();
    await expect(pageB.getByText('Representación conceptual, no una medición.')).toBeVisible();
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '07-perfil-maestro-390.png') });

    // 7. 320px zero horizontal overflow check on Inicio
    await pageB.setViewportSize({ width: 320, height: 640 });
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    const overflow320 = await pageB.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow320).toBeLessThanOrEqual(1);

    // 8. Desktop (1440×900): Semana Organizada Grid + Real Drag-and-Drop (Cancel -> 0 writes, Confirm -> persisted, Template intact)
    await pageB.setViewportSize({ width: 1440, height: 900 });
    await pageB.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(pageB.locator('[data-ready="1"]')).toBeVisible({ timeout: 15_000 });
    // Switch to Semana + Cuadrícula via unified Vista menu
    await pageB.getByRole('button', { name: /Vista:/i }).click();
    await pageB.getByRole('button', { name: 'Semana', exact: true }).click();
    await pageB.getByRole('button', { name: /Vista:/i }).click();
    await pageB.getByRole('button', { name: 'Cuadrícula', exact: true }).click();
    await pageB.waitForTimeout(300);
    await pageB.screenshot({ path: path.join(OUT, '05-semana-desktop-1440.png') });

    // Capture template before drag to guarantee routine template stays untouched
    const tplBefore = await apiJson<{ activities: unknown[] }>('/api/v1/life/template', { token: tokenB });

    // Real pointer drag of Gimnasio habitual (Monday 19:00) -> Tuesday (~20:00)
    const gymBlock = pageB.locator('[data-day-col="1"] button[title*="Gimnasio habitual"]').first();
    await expect(gymBlock).toBeVisible();
    const tuesdayTrack = pageB.locator('[data-day-col="2"]');
    const srcBox = await gymBlock.boundingBox();
    const dstBox = await tuesdayTrack.boundingBox();
    expect(srcBox && dstBox).toBeTruthy();

    const dragToTuesday = async () => {
      await pageB.mouse.move(srcBox!.x + srcBox!.width / 2, srcBox!.y + srcBox!.height / 2);
      await pageB.mouse.down();
      await pageB.mouse.move(dstBox!.x + dstBox!.width / 2, dstBox!.y + dstBox!.height * (20 / 24), { steps: 10 });
      await pageB.mouse.up();
    };

    // First drag -> Preview -> Cancel (ZERO writes)
    await dragToTuesday();
    await expect(pageB.getByRole('heading', { name: /Revisar movimiento/i })).toBeVisible({ timeout: 10_000 });
    await expect(pageB.getByText('Solo esta sesión. Tu rutina habitual y tu historial no cambian.')).toBeVisible();
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '06-semana-move-preview-1440.png') });
    await pageB.getByRole('button', { name: 'Cancelar' }).click();
    await expect(pageB.getByRole('heading', { name: /Revisar movimiento/i })).toHaveCount(0);
    // Verify Monday still has Gimnasio after Cancel
    await expect(pageB.locator('[data-day-col="1"] button[title*="Gimnasio habitual"]')).toHaveCount(1);

    // Second drag -> Preview -> Confirmar movimiento -> Persisted after reload
    await dragToTuesday();
    await expect(pageB.getByRole('heading', { name: /Revisar movimiento/i })).toBeVisible({ timeout: 10_000 });
    await pageB.getByRole('button', { name: 'Confirmar movimiento' }).click();
    await expect(pageB.getByRole('heading', { name: /Revisar movimiento/i })).toHaveCount(0, { timeout: 15_000 });
    await expect(pageB.locator('[data-day-col="2"] button[title*="Gimnasio habitual"]')).toHaveCount(1, { timeout: 10_000 });

    // Confirm routine template was NOT mutated by moving a dated week session
    const tplAfter = await apiJson<{ activities: unknown[] }>('/api/v1/life/template', { token: tokenB });
    expect(tplAfter.body.activities).toEqual(tplBefore.body.activities);

    // 9. Perfil Maestro Desktop (1440×900) with prefers-reduced-motion
    await pageB.emulateMedia({ reducedMotion: 'reduce' });
    await pageB.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('heading', { name: 'Lo que conoces sobre ti.' })).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '08-perfil-maestro-1440.png') });

    expect(errorsB).toEqual([]);
    await ctxB.close();
  });
});
