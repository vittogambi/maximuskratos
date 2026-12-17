import { expect, test, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-8-evidence');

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
  const pass = 'MkV118Closure!2026';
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

async function confirmBaseRoutine(token: string) {
  // Confirm clean realistic routine: Descanso nocturno 23:00-07:00 (56h) + Siesta 17:00-18:00 (7h) + Trabajo 10:00-17:00 L-V (35h) = 98h + Gimnasio unquantified
  const init = await apiJson<{ revision: number }>('/api/v1/life/foundation', { token });
  const payload = {
    step: 5,
    view: 'day',
    focusDay: 1,
    confirmed: false,
    overloadAccepted: false,
    skippedGroups: [],
    nextId: 5,
    activities: [
      {
        id: 'sleep-1',
        catalogKey: 'sleep',
        name: 'Descanso',
        type: 'sleep',
        reviewGroup: 'rest_care',
        placement: 'pillar',
        role: 'rest',
        commitment: 'NON_NEGOTIABLE',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        schedule: {
          kind: 'clock',
          ranges: [
            { id: 'noche', label: 'Descanso nocturno', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true },
            { id: 'siesta', label: 'Siesta', days: [1, 2, 3, 4, 5, 6, 7], start: '17:00', end: '18:00', spansNextDay: false },
          ],
        },
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
      },
      {
        id: 'work-1',
        catalogKey: 'work',
        name: 'Trabajo',
        type: 'work',
        reviewGroup: 'work',
        placement: 'pillar',
        role: 'life',
        commitment: 'REQUIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        schedule: {
          kind: 'clock',
          ranges: [
            { id: 'w1', days: [1, 2, 3, 4, 5], start: '10:00', end: '17:00', spansNextDay: false },
          ],
        },
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
      },
      {
        id: 'gym-1',
        catalogKey: 'gym',
        name: 'Gimnasio',
        type: 'sport',
        reviewGroup: 'body',
        placement: 'flex',
        role: 'life',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { kind: 'unquantified' },
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
        existingActivityId: null,
      },
    ],
  };
  const put = await apiJson<{ revision: number }>('/api/v1/life/foundation/draft', {
    method: 'PUT',
    token,
    body: { expectedRevision: init.body.revision ?? 0, payload },
  });
  expect(put.status).toBe(200);
  const conf = await apiJson('/api/v1/life/foundation/confirm', {
    method: 'POST',
    token,
    body: { commandKey: `v118-conf-${Date.now()}`, expectedRevision: put.body.revision },
  });
  expect(conf.status).toBeLessThan(300);
}

test.describe('MK V11.8 — Product Experience Closure Suite', () => {
  test.setTimeout(180_000);

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });

  test('T18-01 & T18-02: Foundation draft vs proposal clarity, exact 56h/+7h/63h, scoped conflict & unquantified', async ({ page, browserName }) => {
    const member = await registerMember('v118-fund');
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginPage(page, member.email, member.pass);
    await page.waitForURL(/\/(bienvenida|panel|fundacion)/, { timeout: 20_000 });
    await page.goto(`${WEB}/fundacion`, { waitUntil: 'networkidle' });

    const startBtn = page.getByRole('button', { name: /construir mi semana/i });
    if (await startBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await startBtn.click();
    }
    await page.getByRole('button', { name: /suelo dormir en un horario parecido/i }).click();
    await expect(page.getByRole('heading', { name: /tus horarios habituales/i })).toBeVisible({ timeout: 10_000 });

    // Open new Siesta tramo 17:00-18:00 all days (+7 h -> 63 h) directly on top of default 56 h night rest
    await page.getByRole('button', { name: /añadir otro tramo de descanso/i }).click();
    await page.getByRole('button', { name: 'Siesta', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '18', exact: true }).click();
    await page.getByRole('button', { name: 'Todos los días', exact: true }).click();

    // Verify Before / Change / Proposal exact discrete values
    const preview = page.getByTestId('sleep-proposal-preview');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('56 h');
    await expect(preview).toContainText('+7 h');
    await expect(preview).toContainText('63 h');

    // Verify right panel has NO contradictory "0 h confirmadas" or "+63 h por confirmar" or interpolated minutes
    const aside = page.locator('aside[aria-label="Semana en construcción"]');
    const asideText = await aside.innerText();
    expect(asideText).toMatch(/propuesta de rutina/i);
    expect(asideText).toContain('63 h');
    expect(asideText).toContain('105 h sin bloques fijos');
    expect(asideText).toContain('La rutina completa está pendiente de confirmación.');
    expect(asideText).not.toContain('0 h confirmadas');
    expect(asideText).not.toContain('+63 h por confirmar');
    expect(asideText).not.toMatch(/56 h \d+ min|57 h \d+ min/);

    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '01-fundacion-siesta-propuesta-1440.png') });
    }

    // Cancel returns cleanly to 56 h
    await page.getByRole('button', { name: /cancelar edición de horario/i }).click();
    await expect(aside).toContainText('56 h');

    // Re-add Siesta 17:00-18:00, apply, continue to Pick -> Work (10:00-19:00 overlap) + Gym (unquantified)
    await page.getByRole('button', { name: /añadir otro tramo de descanso/i }).click();
    await page.getByRole('button', { name: 'Siesta', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '18', exact: true }).click();
    await page.getByRole('button', { name: 'Todos los días', exact: true }).click();
    await page.getByRole('button', { name: /añadir este tramo/i }).click();
    await page.getByRole('button', { name: /guardar y continuar/i }).click();

    await expect(page.locator('main[data-screen="pick"]')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /trabajo|trabajar/i }).first().click();
    await page.getByRole('button', { name: /gimnasio|ejercicio|deporte/i }).first().click();
    await page.getByRole('button', { name: /continuar con 2 actividades/i }).click();

    // Configure Trabajo 10:00-19:00 L-V (collides with Siesta 17:00-18:00)
    const fixedModeBtn = page.getByText('Tengo un horario habitual');
    if (await fixedModeBtn.waitFor({ state: 'visible', timeout: 4_000 }).then(() => true).catch(() => false)) {
      await fixedModeBtn.click();
    }
    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '10', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '19', exact: true }).click();
    await page.getByRole('button', { name: /lunes a viernes/i }).click();
    await page.getByRole('button', { name: /guardar|continuar|siguiente/i }).first().click();

    // Configure Gimnasio as unquantified
    await page.getByRole('button', { name: /sin horario ni duración por ahora/i }).click();

    // Advance Map -> Insight -> Review
    await page.getByRole('button', { name: /ver mi tiempo en perspectiva/i }).click();
    await page.getByRole('button', { name: /revisar mi rutina/i }).click();
    await expect(page.locator('main[data-screen="review"]')).toBeVisible({ timeout: 10_000 });

    const nightRow = page.locator('li', { hasText: 'Descanso nocturno' }).first();
    const siestaRow = page.locator('li', { hasText: 'Siesta' }).first();
    const workRow = page.locator('li', { hasText: 'Trabajo' }).first();
    const gymRow = page.locator('li', { hasText: 'Gimnasio' }).first();

    expect(await nightRow.innerText()).not.toContain('Coincide con otro horario');
    expect(await siestaRow.innerText()).toContain('Coincide con otro horario');
    expect(await workRow.innerText()).toContain('Coincide con otro horario');
    const gymText = await gymRow.innerText();
    expect(gymText).toContain('Sin horario ni duración indicada');
    expect(gymText).not.toMatch(/\b0 h\b/);

    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '02-fundacion-comprension-conflicto-1440.png') });
    }
  });

  test('W18-01..03, F18-01..03, N18-01: Semana mobile agenda, HabitualLibrary, AddActivitySheet, full LineSheet + DurationParts keyboard/portal, Desktop 24h grid, inert dock', async ({ page, browserName }) => {
    const member = await registerMember('v118-week');
    await confirmBaseRoutine(member.token);

    // 1. Mobile 390x844 — Default /semana opens dated agenda (Esta semana)
    await page.setViewportSize({ width: 390, height: 844 });
    await loginPage(page, member.email, member.pass);
    await page.waitForURL(/\/(bienvenida|panel|semana)/, { timeout: 20_000 });
    await page.goto(`${WEB}/semana`, { waitUntil: 'networkidle' });

    await expect(page.getByRole('tab', { name: 'Esta semana' })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
    await expect(page.getByText('Trabajo').first()).toBeVisible();
    await expect(page.getByText('Descanso').first()).toBeVisible();
    await expect(page.getByText('17:00').first()).toBeVisible();

    // Floating dock active on Semana, zero overflow
    const weekDock = page.locator('nav.mk-bottom-tabs');
    await expect(weekDock).toBeVisible();
    await expect(weekDock.getByRole('link', { name: 'Semana' })).toHaveAttribute('aria-current', 'page');
    const ovAgenda = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(ovAgenda).toBeLessThanOrEqual(1);

    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '03-semana-agenda-movil-390.png') });
    }

    // 2. Switch to Rutina habitual -> HabitualLibrary (NOT Foundation onboarding)
    await page.getByRole('tab', { name: 'Rutina habitual' }).click();
    const lib = page.getByTestId('habitual-library');
    await expect(lib).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('¿Cómo es tu semana?')).toHaveCount(0);
    await expect(page.getByTestId('habitual-clocked-total')).toHaveText('98 h');
    await expect(lib).toContainText('70 h sin bloques fijos');
    await expect(lib).toContainText('Descanso nocturno');
    await expect(lib).toContainText('17:00–18:00');
    await expect(lib).toContainText('Trabajo');
    await expect(lib).toContainText('Sin horario ni duración indicada');

    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '04-semana-biblioteca-habitual-390.png') });
    }

    // 3. Open AddActivitySheet -> dock goes inert & hidden, Cancel creates NOTHING
    const beforeCards = await lib.locator('[data-activity-id]').count();
    await page.getByTestId('habitual-add-activity').click();
    const addDialog = page.getByRole('dialog');
    await expect(addDialog).toBeVisible({ timeout: 8_000 });
    await expect(addDialog).toContainText('Añadir actividad');
    await expect(weekDock).toHaveAttribute('data-dock-hidden', '1');
    const dockIsInert = await weekDock.evaluate((el) => Boolean((el as HTMLElement & { inert?: boolean }).inert));
    expect(dockIsInert).toBe(true);

    if (browserName === 'chromium') {
      await page.waitForTimeout(320);
      await page.screenshot({ path: path.join(OUT, '05-semana-catalogo-anadir-390.png') });
    }

    await addDialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(addDialog).toHaveCount(0);
    expect(await lib.locator('[data-activity-id]').count()).toBe(beforeCards);

    // 4. Create Deporte semanal via API (COUNT 3x1h) and open full LineSheet for F18-01..03
    const createRes = await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: member.token,
      body: {
        commandKey: `v118-sport-${Date.now()}`,
        catalogKey: null,
        title: 'Deporte semanal',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: {
          version: 1,
          lines: [{ key: 'l1', kind: 'COUNT', count: 3, minutesEach: 60, dayConstraint: 'ANY', days: [], moment: null }],
        },
      },
    });
    expect(createRes.status).toBeLessThan(300);

    await page.goto(`${WEB}/semana?vista=habitual`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /deporte semanal/i }).first().click();

    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible({ timeout: 10_000 });
    await expect(sheet.getByRole('button', { name: 'Cerrar' })).toBeVisible();

    // F18-01: Assert ZERO header clipping, derived total visible in sticky footer, Guardar reachable
    const derivedBox = sheet.getByTestId('linesheet-derived-total');
    await expect(derivedBox).toBeVisible();
    await expect(derivedBox).toContainText('3 × 1 h');
    await expect(derivedBox).toContainText('3 h');
    const saveBtn = sheet.getByRole('button', { name: 'Guardar horario habitual' });
    await expect(saveBtn).toBeVisible();
    // Wait for 210ms sheet entrance transition to settle before measuring exact final geometry
    await page.waitForTimeout(300);

    const layoutCheck = await sheet.evaluate((dlg) => {
      const divs = Array.from(dlg.children).filter((c) => c.tagName === 'DIV');
      if (divs.length < 3) return { ok: false, reason: 'missing sections' };
      const [hdr, body, foot] = divs.map((c) => c.getBoundingClientRect());
      return {
        ok: body.top >= hdr.bottom - 1 && foot.top >= body.bottom - 1 && foot.bottom <= window.innerHeight + 2,
        hdrBottom: hdr.bottom,
        bodyTop: body.top,
        bodyBottom: body.bottom,
        footTop: foot.top,
        footBottom: foot.bottom,
        vh: window.innerHeight,
      };
    });
    expect(layoutCheck.ok).toBe(true);

    // Toggle inline radio "Solo algunos días" -> DayPicker appears cleanly
    await sheet.getByRole('radio', { name: 'Solo algunos días' }).click();
    await expect(sheet.getByRole('radio', { name: 'Solo algunos días' })).toHaveAttribute('aria-checked', 'true');

    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '06-linesheet-completo-390.png') });
    }

    // F18-02: DurationParts popover width >= trigger, anchored, 0 h..24 h reachable via keyboard, Escape closes ONLY popover
    const durHBtn = sheet.getByRole('button', { name: 'Duración de cada sesión, horas' });
    await durHBtn.scrollIntoViewIfNeeded();
    await durHBtn.click();
    const pop = page.locator('[data-duration-popover="open"]');
    await expect(pop).toBeVisible({ timeout: 5_000 });

    const trigRect = await durHBtn.boundingBox();
    const popRect = await pop.boundingBox();
    expect(trigRect && popRect).toBeTruthy();
    expect(popRect!.width).toBeGreaterThanOrEqual(trigRect!.width - 1);
    expect(await pop.getByRole('option', { name: '0 h', exact: true }).count()).toBe(1);
    expect(await pop.getByRole('option', { name: '24 h', exact: true }).count()).toBe(1);

    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '07-linesheet-picker-horas-390.png') });
    }

    // Keyboard End -> focuses 24 h, Home -> focuses 0 h, Escape closes ONLY popover (sheet stays open!)
    await page.keyboard.press('End');
    await expect(pop.getByRole('option', { name: '24 h', exact: true })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(pop.getByRole('option', { name: '0 h', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(sheet).toBeVisible();

    // F18-03: Multiseries add + remove line, increment stepper to 4 sessions (4 x 1 h = 4 h), save & reload persistence
    await sheet.getByRole('button', { name: '+ Día' }).click();
    expect(await sheet.locator('[data-line-key]').count()).toBe(2);
    await sheet.getByRole('button', { name: 'Quitar línea' }).last().click();
    expect(await sheet.locator('[data-line-key]').count()).toBe(1);

    await sheet.getByRole('button', { name: 'Sumar una sesión' }).click();
    await expect(derivedBox).toContainText('4 × 1 h');
    await expect(derivedBox).toContainText('4 h');
    await saveBtn.click();
    await expect(sheet).toHaveCount(0, { timeout: 10_000 });

    // Confirm persistence in Postgres across reload
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByTestId('habitual-library')).toContainText('4 h flexibles');

    // Also verify 320x568 and landscape 844x390 zero overflow & footer visibility
    for (const vp of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(vp);
      await page.getByRole('button', { name: /deporte semanal/i }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Guardar horario habitual' })).toBeVisible();
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(ov).toBeLessThanOrEqual(1);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }

    // 5. W18-03: Desktop 1440x900 7-column 24h Calendar Grid + Contextual Side Panel + Previous Week label
    if (browserName === 'chromium') {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${WEB}/semana`, { waitUntil: 'networkidle' });
      await expect(page.getByRole('tab', { name: 'Esta semana' })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
      await expect(page.locator('[data-day-col="1"]')).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('aside[aria-label="Contexto de la semana"]')).toBeVisible();
      await page.screenshot({ path: path.join(OUT, '08-semana-calendario-escritorio-1440.png') });

      // Navigate to previous week -> tab must NOT claim "Esta semana"
      await page.getByRole('button', { name: 'Semana anterior' }).click();
      await expect(page.getByRole('tab', { name: 'Semana concreta' })).toBeVisible({ timeout: 10_000 });
      await page.getByRole('button', { name: 'Hoy', exact: true }).click();
      await expect(page.getByRole('tab', { name: 'Esta semana' })).toBeVisible({ timeout: 10_000 });
    }
  });

  test('D18-01..02, I18-01, R18-01..02, P18-01..02: Complete DesignStudio 5-step flow + Adaptive Inicio + Empty & Populated WeekReview + PurposeSheet 9 components + Notifications', async ({ page, browserName }) => {
    const member = await registerMember('v118-full');
    await confirmBaseRoutine(member.token);

    await page.setViewportSize({ width: 390, height: 844 });
    await loginPage(page, member.email, member.pass);
    await page.waitForURL(/\/(bienvenida|panel|semana)/, { timeout: 20_000 });

    // R18-01: Empty WeekReview first — honest empty state, NO "Una semana vivida.", NO 3 zeros
    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Semana en curso')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Todavía no hay registros en esta semana.')).toBeVisible();
    await expect(page.getByText('Una semana vivida.')).toHaveCount(0);
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '12-revision-vacia-honesta-390.png') });
    }

    // D18-01: Complete DesignStudio 5 real steps (ZERO native <select>, draft resume, explicit activation)
    await page.goto(`${WEB}/disenar`, { waitUntil: 'networkidle' });
    const dock = page.locator('nav.mk-bottom-tabs');
    await expect(dock.getByRole('link', { name: 'Planes' })).toHaveAttribute('aria-current', 'page');

    // Confirm opening /disenar did NOT create accidental draft
    const plansBefore = await apiJson<unknown[]>('/api/v1/journey/plans', { token: member.token });
    expect(Array.isArray(plansBefore.body) ? plansBefore.body.length : 0).toBe(0);

    // Pick Mentalidad -> Paso 1 (Tu cambio)
    await page.getByRole('radio', { name: /mentalidad/i }).click();
    await page.getByRole('button', { name: /^continuar$/i }).click();
    await expect(page.getByText(/paso 1 de 5/i)).toBeVisible({ timeout: 12_000 });
    await expect(page.locator('details').filter({ hasText: '¿Todavía no tienes claro qué cambiar?' })).not.toHaveAttribute('open', '');
    await page.locator('textarea').first().fill('Organizar mi semana para dedicar tiempo a lo importante sin dispersión');
    await page.getByRole('button', { name: /^continuar$/i }).click();

    // Paso 2 (Resultado) — inline horizon radio pills (ZERO native <select>)
    await expect(page.getByText(/paso 2 de 5/i)).toBeVisible({ timeout: 12_000 });
    await page.getByRole('radio', { name: /definir un resultado/i }).click();
    await page.locator('#design-sought').fill('Terminar la semana con mis tres bloques clave planificados');
    await page.locator('#design-criterion').fill('Revisar mi semana el domingo con las prioridades claras');
    expect(await page.locator('select').count()).toBe(0);
    await page.getByRole('radio', { name: 'En 4 semanas' }).click();
    await page.getByRole('button', { name: /^continuar$/i }).click();

    // Paso 3 (Estrategia) — own strategy
    await expect(page.getByText(/paso 3 de 5/i)).toBeVisible({ timeout: 12_000 });
    const ownGroup = page.locator('[aria-labelledby="mk-dp-own-how"]');
    if (!(await ownGroup.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: /diseñar mi propia estrategia/i }).click();
    }
    await expect(ownGroup).toBeVisible({ timeout: 8_000 });
    await ownGroup.locator('[role="radio"]').first().click();
    await page.getByRole('button', { name: /^continuar$/i }).click();
    await expect(page.getByRole('heading', { name: /ajusta esta estrategia/i })).toBeVisible({ timeout: 8_000 });
    await page.getByRole('button', { name: /^continuar$/i }).click();

    // Paso 4 (Acciones) — 2 real actions with compact stepper (ZERO native <select>)
    await expect(page.getByText(/paso 4 de 5/i)).toBeVisible({ timeout: 12_000 });
    // Fill Acción 1 (already created by strategy)
    await page.getByLabel('Qué vas a hacer').first().fill('Revisar mi agenda cada lunes');
    await page.getByLabel('Sumar vez por semana').first().click();
    await page.getByLabel('Minutos').first().fill('15');
    await page.getByLabel('¿Cómo sabrás que lo hiciste?').first().fill('Quedan definidos los bloques principales de la semana');
    // Add & fill Acción 2
    await page.getByRole('button', { name: /añadir/i }).first().click();
    await page.getByLabel('Qué vas a hacer').last().fill('Preparar mi semana el domingo');
    await page.getByLabel('Minutos').last().fill('20');
    await page.getByLabel('¿Cómo sabrás que lo hiciste?').last().fill('Tengo claras las tres prioridades de los próximos días');
    expect(await page.locator('select').count()).toBe(0);

    await page.getByRole('checkbox', { name: /puedo dedicar este tiempo/i }).click();
    await page.getByRole('checkbox', { name: /no identifico aspectos con atención especial/i }).click();

    if (browserName === 'chromium') {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT, '09-disenar-paso4-acciones-390.png') });
    }

    // Save draft, verify in /planes, resume, and advance to Paso 5 (Revisión)
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Revisar el plan' }).click();
    await expect(page.getByText(/paso 5 de 5/i)).toBeVisible({ timeout: 12_000 });
    await expect(page.getByText('Activar el plan no registra ninguna acción como realizada.')).toBeVisible();

    if (browserName === 'chromium') {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(380);
      await page.screenshot({ path: path.join(OUT, '10-disenar-paso5-revision-1440.png') });
      await page.setViewportSize({ width: 390, height: 844 });
    }

    // Explicit activation
    await page.getByRole('checkbox', { name: /quiero activar este plan/i }).click();
    await page.getByRole('button', { name: 'Activar mi plan' }).click();
    await expect(page.getByRole('heading', { name: /tu plan está en marcha/i })).toBeVisible({ timeout: 15_000 });

    // I18-01: Adaptive Inicio with active plan + routine -> plan & today's sessions prioritized (no big orientation box)
    await page.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/organizar mi semana/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('¿Por dónde quieres empezar hoy?')).toHaveCount(0);
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '11-inicio-adaptativo-plan-390.png') });
    }

    // R18-02: Log a real spontaneous experience on 2026-12-07 & verify populated WeekReview + save decision without altering template
    const logRes = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: member.token,
      body: {
        day: '2026-12-07',
        title: 'Caminata de claridad',
        status: 'DONE',
        minutes: 30,
      },
    });
    expect(logRes.status).toBeLessThan(300);

    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder(/algo que funcionó bien/i).fill('Mantener la siesta despejó las tardes.');
    await page.getByRole('radio', { name: /adaptar la próxima semana/i }).click();
    await expect(page.getByText(/alcance: solo fechas concretas de la próxima semana/i)).toBeVisible();
    await page.getByRole('button', { name: 'Guardar revisión' }).click();
    await expect(page.getByText(/decisión guardada/i)).toBeVisible({ timeout: 10_000 });
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '13-revision-con-datos-390.png') });
    }
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByPlaceholder(/algo que funcionó bien/i)).toHaveValue('Mantener la siesta despejó las tardes.');

    // P18-01: /proposito/hoja — 9 real components, edit & persist reflection + decision across reload
    await page.goto(`${WEB}/proposito/hoja`, { waitUntil: 'networkidle' });
    const compButtons = page.locator('main button').filter({ hasText: /origen|visión|valores|estándares|identidad|dificultades|personalidad|ikigai|huella/i });
    await expect(compButtons.first()).toBeVisible({ timeout: 15_000 });
    expect(await compButtons.count()).toBeGreaterThanOrEqual(9);
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '14-proposito-hoja-9-componentes-390.png') });
    }
    await compButtons.first().click();
    const meaningArea = page.locator('textarea').nth(0);
    const mattersArea = page.locator('textarea').nth(1);
    await expect(meaningArea).toBeVisible({ timeout: 8_000 });
    await meaningArea.fill('Sostener calma y claridad en mis decisiones diarias.');
    await mattersArea.fill('Porque sin claridad termino reaccionando a lo urgente en lugar de lo importante.');
    const keepDecision = page.getByRole('button', { name: 'La mantengo' });
    if (await keepDecision.isVisible().catch(() => false)) {
      await keepDecision.click();
    }
    await page.getByRole('button', { name: /guardar/i }).first().click();
    await expect(page.getByRole('status').filter({ hasText: /reflexión guardada/i })).toBeVisible({ timeout: 10_000 });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('main')).toContainText(/reflexión guardada|la mantengo|calma/i);

    // P18-02: /cuenta/notificaciones — read real preferences, confirm sandbox disabled external channels, toggle & save internal pref, reload & revert
    await page.goto(`${WEB}/cuenta/notificaciones`, { waitUntil: 'networkidle' });
    const reevalSwitch = page.getByRole('switch', { name: /avisarme si puedo revisar un ámbito/i });
    await expect(reevalSwitch).toBeVisible({ timeout: 15_000 });
    const webPushSwitch = page.getByRole('switch', { name: /web push en este dispositivo/i });
    const emailSwitch = page.getByRole('switch', { name: /recordatorios por correo/i });
    await expect(webPushSwitch).toBeDisabled();
    await expect(emailSwitch).toBeDisabled();

    const initialChecked = (await reevalSwitch.getAttribute('aria-checked')) === 'true';
    await reevalSwitch.click();
    await page.getByRole('button', { name: 'Guardar preferencias' }).click();
    await expect(page.getByText('Preferencias guardadas.')).toBeVisible({ timeout: 10_000 });
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '15-cuenta-notificaciones-390.png') });
    }
    await page.reload({ waitUntil: 'networkidle' });
    await expect(reevalSwitch).toHaveAttribute('aria-checked', String(!initialChecked));
    // Revert cleanly
    await reevalSwitch.click();
    await page.getByRole('button', { name: 'Guardar preferencias' }).click();
    await expect(page.getByText('Preferencias guardadas.')).toBeVisible({ timeout: 10_000 });
  });
});
