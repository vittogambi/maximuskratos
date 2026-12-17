import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-1-evidence');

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

test.describe('MK V11.1 — Complete Product Experience (Real Isolated Postgres)', () => {
  test.setTimeout(300_000);

  test('F1–F6 Vertical Acceptance: Unquantified Foundation, Wide 24h Desktop Calendar + Panel + Drag, Real Diagnostic + Partial Result, Plan Outcome Separation, Unified 01-04 Review & Account Smoke', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV111TestPass!2026';

    const emailA = `v111-a-${suffix}@mk.test`;
    const emailB = `v111-b-${suffix}@mk.test`;
    const [regA, regB] = await Promise.all([
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailA, password: pass } }),
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailB, password: pass } }),
    ]);
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);
    const tokenA = regA.body.accessToken;
    const tokenB = regB.body.accessToken;

    // ═══════════════════════════════════════════════════════════════════════════
    // F1 — Member A: Unquantified Foundation -> Inicio -> Past & Future 409 -> No-Plan Review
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
    await expect(pageA.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
    await pageA.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();

    // Sleep mode scene: verify no-168h reassurance
    await expect(pageA.getByText(/No necesitas describir las 168 horas/i)).toBeVisible({ timeout: 10_000 });
    await pageA.waitForTimeout(250);
    await pageA.screenshot({ path: path.join(OUT, '01-fundacion-descanso-390.png') });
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
    // Verify honest unquantified summary: recognized activities listed, NO "0 h organizadas"
    await expect(pageA.getByText('Descanso irregular')).toBeVisible();
    await expect(pageA.getByText(/Sin duración indicada/i)).toBeVisible();
    await pageA.waitForTimeout(250);
    await pageA.screenshot({ path: path.join(OUT, '02-fundacion-cierre-390.png') });

    // API future execution rejection intact + retrospective past log without opening ABSENT
    const futureLog = await apiJson<{ code?: string }>('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-10', title: 'Prohibido futuro', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect(futureLog.status).toBe(409);
    expect(futureLog.body.code).toBe('FUTURE_EXECUTION_DATE');

    await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenA,
      body: { day: '2026-12-04', title: 'Caminata del viernes', source: 'SPONTANEOUS', status: 'DONE' },
    });
    await pageA.goto(`${WEB}/panel?fecha=2026-12-04`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText(/No tenemos una planificación guardada para este día/i)).toBeVisible({ timeout: 15_000 });
    const snapA = await apiJson<{ mode: string }>('/api/v1/life/snapshot', { token: tokenA });
    expect(snapA.body.mode).toBe('ABSENT');

    // No-plan weekly review: save without changing any activity
    await pageA.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText('01 · Lo que ocurrió')).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText('02 · Lo que aprendiste')).toBeVisible();
    await expect(pageA.getByText('03 · Cómo quieres seguir')).toBeVisible();
    await pageA.getByRole('radio', { name: /No cambiar nada por ahora/i }).click();
    await pageA.getByRole('button', { name: 'Guardar revisión' }).click();
    await expect(pageA.getByRole('status').filter({ hasText: /guardada/i })).toBeVisible({ timeout: 10_000 });
    expect(errorsA).toEqual([]);
    await ctxA.close();

    // ═══════════════════════════════════════════════════════════════════════════
    // F2–F6 — Member B: Quantified + 2 plans + Wide Calendar + Diagnostic + Review + Account
    // ═══════════════════════════════════════════════════════════════════════════
    const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageB = await ctxB.newPage();
    const errorsB: string[] = [];
    pageB.on('pageerror', (err) => errorsB.push(String(err)));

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

    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: tokenB,
      body: { weekStart: '2026-12-07', commandKey: `v111-open-${suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: tokenB,
      body: {
        commandKey: `v111-work-${suffix}`,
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
        commandKey: `v111-gym-${suffix}`,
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

    const dirV1 = await apiJson<{ purposeRevisionId: string }>('/api/v1/journey/direction', {
      method: 'POST',
      token: tokenB,
      body: { mode: 'EXPLORE', statement: 'Construir una vida con energía física y enfoque.' },
    });
    const plan1 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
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
    const plan2 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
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
    const act1 = (await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan1.body.id}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 60, doneWhen: 'Sesión completa.' },
    })).body;
    const act2 = (await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan2.body.id}/actions`, {
      method: 'POST',
      token: tokenB,
      body: { title: 'Revisar presupuesto semanal', occasionsPerWeek: 1, minutesPerOccasion: 30, doneWhen: 'Balance al día.' },
    })).body;
    await apiJson(`/api/v1/journey/plans/${plan1.body.id}/activate`, {
      method: 'POST',
      token: tokenB,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 180, protectNote: 'Cuidar el descanso.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan2.body.id}/activate`, {
      method: 'POST',
      token: tokenB,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 30, protectNote: 'Sin prisas.' },
    });
    await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: tokenB,
      body: { planActionId: act1.id, lifeActivityId: gymAct!.id },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act1.id, day: '2026-12-07', status: 'PARTIAL' },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenB,
      body: { actionId: act2.id, day: '2026-12-07', status: 'DONE' },
    });
    await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenB,
      body: { day: '2026-12-07', feeling: 'GOOD', note: 'Entrenar por la tarde me ayuda a despejarme.', linkedPlanId: plan1.body.id },
    });

    // F2a: Inicio Hoy (390) + no duplicate Mes/Ver mes on future date
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('Tu cambio esta semana')).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '05-inicio-hoy-390.png') });
    await pageB.getByRole('button', { name: /miércoles,?\s*9 de diciembre/i }).click();
    await expect(pageB.getByRole('link', { name: 'Consultar semana' })).toBeVisible();
    // Only ONE Mes toggle exists on screen (inside LivingDateStrip)
    await expect(pageB.getByRole('button', { name: 'Ver mes' })).toHaveCount(1);

    // F4: Plan detail outcome vs execution separation
    await pageB.goto(`${WEB}/planes/${plan1.body.id}`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText(/Resultado aún sin comprobar/i)).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '08-plan-detalle-390.png') });

    // F5: Unified Multi-Plan Weekly Review (01 -> 02 -> 03 -> 04 optional)
    await pageB.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText('01 · Lo que ocurrió')).toBeVisible({ timeout: 15_000 });
    await expect(pageB.getByText('02 · Lo que aprendiste')).toBeVisible();
    await expect(pageB.getByText('03 · Cómo quieres seguir')).toBeVisible();
    await pageB.locator('textarea').first().fill('Mantener el entrenamiento después del trabajo me dio energía.');
    await pageB.getByRole('radio', { name: /Mantener lo que funciona/i }).click();
    await pageB.getByRole('button', { name: 'Guardar revisión' }).click();
    await expect(pageB.getByRole('status').filter({ hasText: /guardada/i })).toBeVisible({ timeout: 10_000 });
    await pageB.reload({ waitUntil: 'networkidle' });
    await expect(pageB.locator('textarea').first()).toHaveValue(/Mantener el entrenamiento/i, { timeout: 15_000 });
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '09-revision-completa-390.png') });
    // Selecting Adaptar opens 04 Ajuste opcional on demand
    await pageB.getByRole('radio', { name: /Adaptar la próxima semana/i }).click();
    await expect(pageB.getByText('04 · Ajuste opcional')).toBeVisible();

    // F3: Real Diagnostic (module progress distinct from global + answer saved + honest partial result)
    await pageB.goto(`${WEB}/diagnostico`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 6; i += 1) {
      if (await pageB.getByText(/Pregunta 1 de/i).isVisible().catch(() => false)) break;
      const startBtn = pageB.getByRole('button', { name: /Comenzar cuestionario|Comenzar|Empezar|Continuar/i }).first();
      if (await startBtn.isVisible({ timeout: 4_000 }).catch(() => false)) {
        await startBtn.click();
        await pageB.waitForTimeout(800);
      } else {
        await pageB.waitForTimeout(600);
      }
    }
    await expect(pageB.getByText(/Pregunta 1 de/i).first()).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '06-diagnostico-pregunta-390.png') });
    // Pick first radio option (if scale/single) and advance to persist 1 real answer
    const radioChoice = pageB.locator('[role="radio"]').nth(2);
    if (await radioChoice.isVisible({ timeout: 3000 }).catch(() => false)) {
      await radioChoice.click();
      await pageB.getByRole('button', { name: 'Continuar' }).click();
      await expect(pageB.getByText(/Pregunta 2 de/i)).toBeVisible({ timeout: 10_000 });
    }
    await pageB.goto(`${WEB}/diagnostico/resultado`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText(/Lectura integral aún no disponible/i)).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '07-diagnostico-resultado-390.png') });

    // F6: Account & NotificationBell smoke + 320px overflow check
    await pageB.goto(`${WEB}/cuenta`, { waitUntil: 'networkidle' });
    await expect(pageB.getByText(emailB)).toBeVisible({ timeout: 15_000 });
    await pageB.getByRole('button', { name: /Notificaciones/i }).click();
    await expect(pageB.getByText(/No tienes notificaciones pendientes/i)).toBeVisible({ timeout: 10_000 });
    await pageB.keyboard.press('Escape');
    await pageB.waitForTimeout(200);
    await pageB.screenshot({ path: path.join(OUT, '10-cuenta-390.png') });

    await pageB.setViewportSize({ width: 320, height: 640 });
    await pageB.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    const overflow320 = await pageB.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow320).toBeLessThanOrEqual(1);

    // F2b: Desktop Semana Wide Grid (1440×900) + Single Sticky Header + Collapsible Panel + Drag Cancel/Confirm
    await pageB.setViewportSize({ width: 1440, height: 900 });
    await pageB.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(pageB.locator('[data-ready="1"]')).toBeVisible({ timeout: 15_000 });
    await pageB.getByRole('button', { name: /Vista:/i }).click();
    await pageB.getByRole('button', { name: 'Semana', exact: true }).click();
    await pageB.getByRole('button', { name: /Vista:/i }).click();
    await pageB.getByRole('button', { name: 'Cuadrícula', exact: true }).click();
    await pageB.waitForTimeout(350);

    // Assert wide day columns (>= 115px each with Panel collapsed) & single date header (no LivingDateStrip week row!)
    const colWidth = await pageB.locator('[data-day-col="1"]').evaluate((el) => el.getBoundingClientRect().width);
    expect(colWidth).toBeGreaterThanOrEqual(115);
    await expect(pageB.locator('[aria-label="Calendario de días"]')).toHaveCount(0);
    await pageB.screenshot({ path: path.join(OUT, '03-semana-wide-1440.png') });

    // Open collapsible contextual Panel and capture
    await pageB.getByRole('button', { name: /Panel contextual/i }).click();
    await expect(pageB.getByText('Acciones de tus planes')).toBeVisible();
    await pageB.waitForTimeout(250);
    await pageB.screenshot({ path: path.join(OUT, '04-semana-panel-open-1440.png') });
    await pageB.getByRole('button', { name: /Panel contextual/i }).click();

    // Drag-and-drop Gimnasio habitual Monday 19:00 -> Tuesday 20:00: Cancel = 0 writes, Confirm = persisted + template & prior record intact
    const tplBefore = await apiJson<{ activities: unknown[] }>('/api/v1/life/template', { token: tokenB });
    const calRecBefore = await apiJson<{ records: Array<{ actionId: string; day: string; status: string }> }>('/api/v1/journey/calendar', { token: tokenB });
    const gymBlock = pageB.locator('[data-day-col="1"] button[title*="Gimnasio habitual"]').first();
    await gymBlock.scrollIntoViewIfNeeded();
    const tuesdayCol = pageB.locator('[data-day-col="2"]');
    const dragGym = async () => {
      await gymBlock.scrollIntoViewIfNeeded();
      const sBox = await gymBlock.boundingBox();
      const dBox = await tuesdayCol.boundingBox();
      expect(sBox && dBox).toBeTruthy();
      await pageB.mouse.move(sBox!.x + sBox!.width / 2, sBox!.y + sBox!.height / 2);
      await pageB.mouse.down();
      await pageB.mouse.move(dBox!.x + dBox!.width / 2, sBox!.y + sBox!.height / 2 + 48, { steps: 10 });
      await pageB.mouse.up();
    };

    await dragGym();
    await expect(pageB.getByRole('heading', { name: /Revisar movimiento/i })).toBeVisible({ timeout: 10_000 });
    await expect(pageB.getByText(/Los registros ya guardados y tu rutina habitual no cambian/i)).toBeVisible();
    await pageB.getByRole('button', { name: 'Cancelar' }).click();
    await expect(pageB.locator('[data-day-col="1"] button[title*="Gimnasio habitual"]')).toHaveCount(1);

    await dragGym();
    await expect(pageB.getByRole('heading', { name: /Revisar movimiento/i })).toBeVisible({ timeout: 10_000 });
    await pageB.getByRole('button', { name: 'Confirmar movimiento' }).click();
    await expect(pageB.getByRole('heading', { name: /Revisar movimiento/i })).toHaveCount(0, { timeout: 15_000 });
    await expect(pageB.locator('[data-day-col="2"] button[title*="Gimnasio habitual"]')).toHaveCount(1, { timeout: 10_000 });

    const tplAfter = await apiJson<{ activities: unknown[] }>('/api/v1/life/template', { token: tokenB });
    expect(tplAfter.body.activities).toEqual(tplBefore.body.activities);
    const calRecAfter = await apiJson<{ records: Array<{ actionId: string; day: string; status: string }> }>('/api/v1/journey/calendar', { token: tokenB });
    const partialBefore = calRecBefore.body.records.find((r) => r.actionId === act1.id && r.day === '2026-12-07');
    const partialAfter = calRecAfter.body.records.find((r) => r.actionId === act1.id && r.day === '2026-12-07');
    expect(partialAfter?.status).toBe(partialBefore?.status);

    expect(errorsB).toEqual([]);
    await ctxB.close();
  });
});
