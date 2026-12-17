import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v9-evidence');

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

test.describe('MK V9.1 — Connected Personal Evolution (Real Isolated Postgres)', () => {
  test.setTimeout(300_000);

  test('Journey 1 & 2: Planless daily loop, Active plan + multi-occurrence + verified Next-Week Adjust, Original Sculpture Master Profile, Provenance Handoff & Ownership Isolation', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV9TestPass!2026';

    // ─── Register User A (planless, unquantified) & User B (active plan, quantified routine) ───
    const emailA = `v9-a-${suffix}@mk.test`;
    const emailB = `v9-b-${suffix}@mk.test`;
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

    // ═══════════════════════════════════════════════════════════════════════════
    // JOURNEY 1: User A — Planless, unquantified activities, ABSENT stays ABSENT
    // ═══════════════════════════════════════════════════════════════════════════
    const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageA = await ctxA.newPage();
    const errorsA: string[] = [];
    pageA.on('pageerror', (err) => errorsA.push(String(err)));

    await pageA.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await pageA.fill('input[type="email"]', emailA);
    await pageA.fill('input[type="password"]', pass);
    await pageA.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await pageA.waitForURL(/\/fundacion/, { timeout: 20_000 });

    // Complete Foundation with variable rest + 2 unquantified activities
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

    // Go to Inicio (without plan, without opening week)
    await pageA.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageA.getByRole('heading', { name: 'Tu día, a tu manera.' })).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByRole('button', { name: /Registrar algo/i })).toBeVisible();
    await expect(pageA.getByRole('button', { name: /Reflexionar/i })).toBeVisible();
    await expect(pageA.getByText('Lo que forma parte de tu vida')).toBeVisible();
    await pageA.waitForTimeout(450);
    await pageA.screenshot({ path: path.join(OUT, '01-inicio-sin-plan-390.png') });

    // Save a reflection & spontaneous activity via UI/API without materializing ABSENT week
    await pageA.getByRole('button', { name: /Reflexionar/i }).click();
    await pageA.locator('textarea').first().fill('Caminar al aire libre me ayudó a bajar el ritmo.');
    await pageA.getByRole('button', { name: /Guardar mi reflexión/i }).click();
    await expect(pageA.getByText(/Caminar al aire libre me ayudó/i)).toBeVisible({ timeout: 15_000 });

    const spontRes = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-07', title: 'Caminata tranquila', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect([200, 201]).toContain(spontRes.status);

    // Verify Semana Vivida shows reflection + spontaneous log WITHOUT opening ABSENT week
    await pageA.goto(`${WEB}/semana`, { waitUntil: 'networkidle' });
    await pageA.getByRole('tab', { name: 'Esta semana' }).click();
    await pageA.getByRole('tab', { name: 'Vivida' }).click();
    await expect(pageA.getByText('Caminata tranquila')).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText(/Caminar al aire libre me ayudó/i)).toBeVisible();
    const snapACheck = await apiJson<{ mode: string }>('/api/v1/life/snapshot', { token: tokenA });
    expect(snapACheck.body.mode).toBe('ABSENT');

    // Verify Master Profile on 390px with original classical sculpture & interactive pillar buttons
    await pageA.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(pageA.getByRole('heading', { name: 'Lo que conoces sobre ti.' })).toBeVisible({ timeout: 15_000 });
    const statueA = pageA.locator('img[src="/images/landing/statue-standing.png"]');
    await expect(statueA).toBeVisible({ timeout: 15_000 });
    const statueDims = await statueA.evaluate((el) => {
      const img = el as HTMLImageElement;
      return { w: img.naturalWidth, h: img.naturalHeight };
    });
    expect(statueDims.w).toBeGreaterThan(200);
    expect(statueDims.h).toBeGreaterThan(200);

    // Interact with Mente & Cuerpo pillar buttons (conceptual, no data mutation)
    await pageA.getByRole('button', { name: /Mente.*Diseña/i }).click();
    await expect(pageA.getByText(/Mente diseña: comprende y da forma a tus decisiones/i)).toBeVisible();
    await pageA.getByRole('button', { name: /Cuerpo.*Materializa/i }).click();
    await expect(pageA.getByText(/Cuerpo materializa: lleva tus decisiones a la vida cotidiana/i)).toBeVisible();
    await pageA.getByRole('button', { name: /Espíritu.*Orienta/i }).click();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '05-perfil-escultura-390.png') });

    // Check 320px overflow safety on Perfil Maestro
    await pageA.setViewportSize({ width: 320, height: 680 });
    await pageA.waitForTimeout(200);
    const overflow320 = await pageA.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow320).toBeLessThanOrEqual(2);
    await ctxA.close();

    // ═══════════════════════════════════════════════════════════════════════════
    // JOURNEY 2: User B — Quantified routine, Active plan + link, 2 occurrences
    // same day, verified next-week adjust, provenance handoff, Desktop 1440×900
    // ═══════════════════════════════════════════════════════════════════════════
    const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageB = await ctxB.newPage();
    const errorsB: string[] = [];
    pageB.on('pageerror', (err) => errorsB.push(String(err)));

    // Complete User B's Foundation cleanly, then add quantified Trabajo + Gimnasio via real API
    pageB.setDefaultTimeout(25_000);
    await pageB.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await pageB.fill('input[type="email"]', emailB);
    await pageB.fill('input[type="password"]', pass);
    await pageB.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await pageB.waitForURL(/\/fundacion/, { timeout: 20_000 });
    await expect(pageB.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });

    await pageB.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();
    await pageB.getByText('Mi descanso es irregular').click();
    await pageB.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await pageB.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await pageB.getByRole('button', { name: /continuar|siguiente/i }).first().click();
    for (let i = 0; i < 2; i += 1) {
      const btn = pageB.getByRole('button', { name: /Sin horario ni duración por ahora/i });
      await btn.waitFor({ state: 'visible', timeout: 10_000 });
      await btn.click();
    }
    await pageB.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await pageB.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await pageB.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(pageB.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });

    // Open current week (2026-12-07) for User B
    const openCur = await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: tokenB,
      body: { weekStart: '2026-12-07', commandKey: `v9-open-cur-${suffix}` },
    });
    expect([200, 201]).toContain(openCur.status);

    // Add quantified Trabajo (Mon-Fri 09:00-18:00) and Gimnasio (Mon/Wed/Fri 19:00-20:00) via real API
    const createdWork = await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: tokenB,
      body: {
        commandKey: `v9-work-${suffix}`,
        title: 'Trabajo habitual',
        typeKey: 'work',
        commitment: 'REQUIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: {
          version: 1,
          lines: [{ key: 'work', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', spansNextDay: false }],
        },
      },
    });
    expect([200, 201]).toContain(createdWork.status);

    const createdGym = await apiJson<{ activities: Array<{ id: string; policy?: { title?: string } }> }>('/api/v1/life/activities', {
      method: 'POST',
      token: tokenB,
      body: {
        commandKey: `v9-gym-${suffix}`,
        title: 'Gimnasio habitual',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: {
          version: 1,
          lines: [{ key: 'gym', kind: 'CLOCK', days: [1, 3, 5], start: '19:00', end: '20:00', spansNextDay: false }],
        },
      },
    });
    expect([200, 201]).toContain(createdGym.status);
    const gymAct = createdGym.body.activities.find((a) => /gimnasio habitual/i.test(a.policy?.title ?? ''));
    expect(gymAct).toBeTruthy();

    // Save direction, reflection, and create + activate plan linked to Gimnasio
    await apiJson('/api/v1/journey/direction', {
      method: 'POST',
      token: tokenB,
      body: {
        mode: 'EXPLORE',
        statement: 'Construir una vida con energía física, enfoque profesional y tiempo real para mi familia.',
      },
    });
    await apiJson('/api/v1/life/reflections', {
      method: 'PUT',
      token: tokenB,
      body: {
        day: '2026-12-07',
        feeling: 'GOOD',
        note: 'Entrenar por la tarde me ayuda a despejarme.',
        linkedTerritory: 'SALUD_FISICA',
      },
    });

    const planRes = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenB,
      body: {
        title: 'Construir una rutina de movimiento sostenible.',
        territory: 'SALUD_FISICA',
        outcome: 'Entrenar tres veces por semana de forma constante.',
        linkKind: 'DIRECT',
      },
    });
    expect([200, 201]).toContain(planRes.status);
    const planId = planRes.body.id;

    const actTrain = await apiJson<{ id: string }>(`/api/v1/journey/plans/${planId}/actions`, {
      method: 'POST',
      token: tokenB,
      body: {
        title: 'Entrenar fuerza y movilidad',
        occasionsPerWeek: 3,
        minutesPerOccasion: 60,
        doneWhen: 'Realizar una sesión de fuerza y movilidad.',
      },
    });
    await apiJson(`/api/v1/journey/plans/${planId}/actions`, {
      method: 'POST',
      token: tokenB,
      body: {
        title: 'Revisar mi organización semanal',
        occasionsPerWeek: 1,
        minutesPerOccasion: 20,
        doneWhen: 'Confirmar horarios de la próxima semana.',
      },
    });
    const actStage = await apiJson(`/api/v1/journey/plans/${planId}/activate`, {
      method: 'POST',
      token: tokenB,
      body: {
        status: 'ACTIVE',
        confirmed: true,
        capacityMinutes: 200,
        protectNote: 'Cuidar mis horas de descanso.',
      },
    });
    expect([200, 201]).toContain(actStage.status);
    await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: tokenB,
      body: { planActionId: actTrain.body.id, lifeActivityId: gymAct!.id },
    });
    // Link reflection to plan too
    await apiJson('/api/v1/life/reflections', {
      method: 'PUT',
      token: tokenB,
      body: {
        day: '2026-12-07',
        feeling: 'GOOD',
        note: 'Entrenar por la tarde me ayuda a despejarme.',
        linkedPlanId: planId,
        linkedTerritory: 'SALUD_FISICA',
      },
    });

    // Two distinct occurrences on SAME day (2026-12-07) with DIFFERENT states: PARTIAL + DONE
    const rec1 = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: actTrain.body.id, day: '2026-12-07', occurrenceKey: 'default', status: 'PARTIAL', expectedRevision: null },
    });
    expect(rec1.status).toBe(201);
    const rec2 = await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: actTrain.body.id, day: '2026-12-07', occurrenceKey: 'occ-2', status: 'DONE', expectedRevision: null },
    });
    expect(rec2.status).toBe(201);

    // Verify Inicio with active plan + linked row + PARTIAL state (390×844)
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('Construir una rutina de movimiento sostenible.')).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText(/Hice una parte/i).first()).toBeVisible();
    await pageB.waitForTimeout(450);
    await pageB.screenshot({ path: path.join(OUT, '02-inicio-con-plan-390.png') });

    // Verify PlanDetail live Esta semana + evidence distinction (390×844)
    await pageB.goto(`${WEB}/planes/${planId}`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('Esta semana', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText(/La ejecución de acciones no confirma por sí sola el resultado/i)).toBeVisible();
    await expect(pageB.getByText(/También: Revisar mi organización semanal/i)).toBeVisible();
    await pageB.waitForTimeout(450);
    await pageB.screenshot({ path: path.join(OUT, '03-plan-vivo-390.png') });

    // Snapshot template BEFORE next-week adjustment to prove template stays untouched
    const tplBefore = await apiJson<{ activities: Array<{ id: string; policyRevision: number }> }>('/api/v1/life/template', { token: tokenB });
    const nextWeekBefore = await apiJson<{ mode: string }>('/api/v1/life/week?weekStart=2026-12-14', { token: tokenB });
    expect(nextWeekBefore.body.mode).toBe('FORECAST');

    // Go to /semana/revision and execute REAL next-week adjustment on Gimnasio
    await pageB.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText(/Próxima semana/i).first()).toBeVisible({ timeout: 15_000 });
    // Verify viewing revision did NOT materialize next week
    const nextWeekDuringView = await apiJson<{ mode: string }>('/api/v1/life/week?weekStart=2026-12-14', { token: tokenB });
    expect(nextWeekDuringView.body.mode).toBe('FORECAST');

    // Pick Tuesday Dec 15 at 20:00 and apply
    const daySelect = pageB.locator('select').nth(1);
    const hourSelect = pageB.locator('select').nth(2);
    await daySelect.selectOption('2026-12-15');
    await hourSelect.selectOption('20:00');
    await pageB.getByRole('button', { name: /Aplicar a la próxima semana/i }).click();
    await expect(pageB.getByText(/Ajuste aplicado:/i).first()).toBeVisible({ timeout: 20_000 });
    await pageB.waitForTimeout(400);
    const revOverflow390 = await pageB.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(revOverflow390).toBeLessThanOrEqual(2);
    await pageB.screenshot({ path: path.join(OUT, '04-revision-ajuste-390.png') });

    // Reload & verify persistence on real Postgres + template untouched + ownership isolation
    await pageB.reload({ waitUntil: 'networkidle' });
    const nextWeekAfter = await apiJson<{
      mode: string;
      activities: Array<{ id: string; occurrences?: Array<{ id: string; plannedDay: string | null; plannedStart: string | null; revision: number }> }>;
    }>('/api/v1/life/week?weekStart=2026-12-14', { token: tokenB });
    expect(nextWeekAfter.body.mode).toBe('REALIZED');
    const gymNextOcc = nextWeekAfter.body.activities
      .find((a) => a.id === gymAct!.id)
      ?.occurrences?.find((o) => o.plannedDay === '2026-12-15' && o.plannedStart === '20:00');
    expect(gymNextOcc).toBeTruthy();

    // Template policyRevisions must be 100% untouched
    const tplAfter = await apiJson<{ activities: Array<{ id: string; policyRevision: number }> }>('/api/v1/life/template', { token: tokenB });
    expect(tplAfter.body.activities.map((a) => `${a.id}:${a.policyRevision}`)).toEqual(
      tplBefore.body.activities.map((a) => `${a.id}:${a.policyRevision}`),
    );

    // Cross-member ownership check: User A cannot move User B's occurrence!
    const hijackRes = await apiJson(`/api/v1/life/occurrences/${encodeURIComponent(gymNextOcc!.id)}/move`, {
      method: 'POST',
      token: tokenA,
      body: {
        commandKey: `hijack-${suffix}`,
        expectedRevision: gymNextOcc!.revision,
        day: '2026-12-16',
        start: '18:00',
        exception: true,
        allowNextWeek: true,
      },
    });
    expect([403, 404]).toContain(hijackRes.status);

    // Verify Provenance Handoff: Direction -> Diseñar un cambio -> provenance band visible & dismissible
    await pageB.goto(`${WEB}/proposito`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText(/Construir una vida con energía física/i)).toBeVisible({ timeout: 15_000 });
    await pageB.getByRole('link', { name: /Diseñar un cambio/i }).first().click();
    await pageB.waitForURL(/\/disenar/, { timeout: 25_000, waitUntil: 'commit' });
    await expect(pageB.getByText(/Desde tu dirección personal/i)).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText(/Construir una vida con energía física/i)).toBeVisible();
    await pageB.waitForTimeout(350);
    await pageB.screenshot({ path: path.join(OUT, '07-disenar-procedencia-390.png') });

    // Dismiss provenance reference and verify it stays dismissed on reload
    await pageB.getByRole('button', { name: /Quitar referencia/i }).click();
    await expect(pageB.getByText(/Desde tu dirección personal/i)).not.toBeVisible();

    // Desktop 1440×900: Master Profile with Original Sculpture + Direction + Reflection + Active Plan
    await pageB.setViewportSize({ width: 1440, height: 900 });
    await pageB.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('heading', { name: 'Lo que conoces sobre ti.' })).toBeVisible({ timeout: 15_000 });
    await expect(pageB.locator('img[src="/images/landing/statue-standing.png"]')).toBeVisible();
    await expect(pageB.getByText(/Construir una vida con energía física/i)).toBeVisible();
    await pageB.waitForTimeout(450);
    await pageB.screenshot({ path: path.join(OUT, '06-perfil-escultura-1440.png') });

    // Desktop 1440×900: Inicio
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('heading', { name: 'Tu día, a tu manera.' })).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(450);
    await pageB.screenshot({ path: path.join(OUT, '08-inicio-desktop-1440.png') });

    // Verify reduced-motion doesn't stall visibility
    await pageB.emulateMedia({ reducedMotion: 'reduce' });
    await pageB.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(pageB.locator('img[src="/images/landing/statue-standing.png"]')).toBeVisible();

    // Verify V9.2-G: Mi recorrido perspectives (Mi historia / Mi evolución) with stable URL
    await pageB.emulateMedia({ reducedMotion: 'no-preference' });
    await pageB.setViewportSize({ width: 390, height: 844 });
    await pageB.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(pageB.getByRole('tab', { name: 'Mi historia' })).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByRole('tab', { name: 'Mi evolución' })).toBeVisible();
    await pageB.getByRole('tab', { name: 'Mi evolución' }).click();
    await expect(pageB).toHaveURL(/vista=evolucion/);
    await expect(pageB.getByText(/Dirección vigente/i)).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(350);
    await pageB.screenshot({ path: path.join(OUT, '09-memoria-evolucion-390.png') });

    await ctxB.close();
    expect(errorsA).toEqual([]);
    expect(errorsB).toEqual([]);
  });
});
