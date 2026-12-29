import { expect, test, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-8-1-evidence');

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
  const pass = 'MkV1181Closure!2026';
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

async function confirmReferenceRoutine(token: string) {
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
    body: { commandKey: `v1181-conf-${Date.now()}`, expectedRevision: put.body.revision },
  });
  expect(conf.status).toBeLessThan(300);
}

test.describe('MK V11.8.1 — Focused Closure & Acceptance Gate', () => {
  test.setTimeout(150_000);

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });

  test('C81-A01..A03, C81-C01, C81-D01..D04: Overnight prospective conflict, rest tramo labels, max-scroll dock clearance, LineSheet top scroll, copy cleanup & P2002 concurrency', async ({ page, browserName }) => {
    // C81-D04: Concurrent read on brand-new synthetic user -> ALL return 200, zero P2002
    const fresh = await registerMember('v1181-conc');
    const [r1, r2, r3] = await Promise.all([
      apiJson('/api/v1/notifications', { token: fresh.token }),
      apiJson('/api/v1/notifications/unread-count', { token: fresh.token }),
      apiJson('/api/v1/notifications', { token: fresh.token }),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);

    // Controlled single-account fixture for A, C, D
    const member = await registerMember('v1181-acd');
    await confirmReferenceRoutine(member.token);

    await page.setViewportSize({ width: 390, height: 844 });
    await loginPage(page, member.email, member.pass);
    await page.waitForURL(/\/(bienvenida|panel|semana)/, { timeout: 20_000 });

    // C81-C01: Mobile Semana agenda shows specific rest tramo labels "Descanso nocturno" & "Siesta"
    await page.goto(`${WEB}/semana`, { waitUntil: 'networkidle' });
    const agendaRegion = page.getByRole('region', { name: 'Lunes' });
    await expect(agendaRegion).toBeVisible({ timeout: 15_000 });
    await expect(agendaRegion).toContainText('Descanso nocturno');
    await expect(agendaRegion).toContainText('Siesta');
    await expect(agendaRegion).toContainText('Trabajo');
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '03-semana-agenda-siesta-tramos-390.png') });
    }

    // C81-D01 & D02: HabitualLibrary honest unquantified label + max-scroll CTA strictly above floating dock + LineSheet top scroll
    await page.getByRole('tab', { name: 'Rutina habitual' }).click();
    const lib = page.getByTestId('habitual-library');
    await expect(lib).toBeVisible({ timeout: 10_000 });
    await expect(lib).toContainText('Sin duración flexible indicada');

    const addBtn = page.getByTestId('habitual-add-activity');
    await addBtn.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(250);
    const dock = page.locator('nav.mk-bottom-tabs');
    const addBox = await addBtn.boundingBox();
    const dockBox = await dock.boundingBox();
    expect(addBox && dockBox).toBeTruthy();
    expect(addBox!.y + addBox!.height).toBeLessThanOrEqual(dockBox!.y + 1);
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '04-habitual-scroll-maximo-dock-390.png') });
    }

    // Open LineSheet on Trabajo -> assert initial scrollTop === 0 & Nombre visible at top (zero orphan line)
    await page.getByRole('button', { name: /trabajo/i }).first().click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible({ timeout: 8_000 });
    await page.waitForTimeout(300);
    await expect(sheet.getByLabel('Nombre')).toBeVisible();
    const bodyScrollTop = await sheet.evaluate((dlg) => {
      const divs = Array.from(dlg.children).filter((c) => c.tagName === 'DIV');
      return divs[1]?.scrollTop ?? -1;
    });
    expect(bodyScrollTop).toBe(0);
    if (browserName === 'chromium') {
      await page.screenshot({ path: path.join(OUT, '05-linesheet-inicio-limpio-390.png') });
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    // C81-A01..A03: WeekReview -> Adaptar la próxima semana -> Trabajo Lun 14 10:00 -> Mar 15 19:00 (crosses midnight to Mié 16 02:00)
    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await page.getByRole('radio', { name: /adaptar la próxima semana/i }).click();
    await expect(page.getByText('Vista previa sin abrir')).toBeVisible({ timeout: 10_000 });

    const startSelect = page.getByLabel('Nueva hora');
    await startSelect.selectOption('19:00');
    const warn = page.getByTestId('next-week-overlap-warning');
    await expect(warn).toBeVisible({ timeout: 8_000 });
    await expect(warn).toContainText('Descanso nocturno');
    await expect(warn).toContainText('23:00');
    await expect(warn).toContainText('02:00');
    await expect(warn).toContainText('3 h');
    await expect(warn).toContainText('proyectado de tu rutina habitual');
    await expect(page.getByText('Mar 15 → Mié 16')).toBeVisible();

    if (browserName === 'chromium') {
      await warn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT, '01-revision-conflicto-medianoche-390.png') });
    }

    // Switch to non-overlapping Saturday 19 at 09:00 (09:00-16:00, no Trabajo on Saturday) -> warning disappears
    await page.getByLabel('Nuevo día').selectOption('2026-12-19');
    await startSelect.selectOption('09:00');
    await expect(warn).toHaveCount(0);
    await expect(page.getByTestId('next-week-no-overlap')).toBeVisible();

    // Save decision without applying -> next week MUST remain FORECAST (not materialized!)
    await page.getByRole('button', { name: 'Guardar decisión sin aplicar' }).click();
    await expect(page.getByText(/decisión guardada sin modificar/i)).toBeVisible({ timeout: 10_000 });
    const nextWeekApi = await apiJson<{ mode: string }>('/api/v1/life/week?weekStart=2026-12-14', { token: member.token });
    expect(nextWeekApi.status).toBe(200);
    expect(nextWeekApi.body.mode).toBe('FORECAST');

    // C81-D03: PurposeSheet duplicate sentence removed
    await page.goto(`${WEB}/proposito/hoja`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Nueve perspectivas. Explora en el orden que tenga sentido para ti.')).toBeVisible({ timeout: 12_000 });
    await expect(page.getByText('Explora cualquier perspectiva en el orden que tenga sentido para ti.')).toHaveCount(0);
  });

  test('C81-B01 & C81-B02: Multi-action plan (4x15 min + 1x20 min = 5 sessions / 80 min) coherence across DesignStudio -> Inicio -> record persistence', async ({ page, browserName }) => {
    const member = await registerMember('v1181-plan');
    await confirmReferenceRoutine(member.token);

    await page.setViewportSize({ width: 390, height: 844 });
    await loginPage(page, member.email, member.pass);
    await page.waitForURL(/\/(bienvenida|panel|semana)/, { timeout: 20_000 });

    // Create 2-action plan in DesignStudio: "Revisar mi agenda" (4x15 min) + "Preparar mi semana" (1x20 min) = 5 sessions, 80 min
    await page.goto(`${WEB}/disenar`, { waitUntil: 'networkidle' });
    await page.getByRole('radio', { name: /mentalidad/i }).click();
    await page.getByRole('button', { name: /^continuar$/i }).click();
    await page.locator('textarea').first().fill('Organizar mi semana para dedicar tiempo a lo importante');
    await page.getByRole('button', { name: /^continuar$/i }).click();

    await page.getByRole('radio', { name: /quiero lograr algo concreto|definir un resultado/i }).click();
    await page.locator('#design-sought').fill('Terminar la semana con mis bloques clave revisados');
    await page.locator('#design-criterion').fill('Tener el panorama claro al cerrar cada domingo');
    await page.getByRole('radio', { name: 'En 4 semanas' }).click();
    await page.getByRole('button', { name: /^continuar$/i }).click();

    const ownGroup = page.locator('[aria-labelledby="mk-dp-own-how"]');
    if (!(await ownGroup.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: /diseñar mi propio enfoque|diseñar mi propia estrategia/i }).click();
    }
    await expect(ownGroup).toBeVisible({ timeout: 8_000 });
    await ownGroup.locator('[role="radio"]').first().click();
    await page.getByRole('button', { name: /^continuar$/i }).click();
    await page.getByRole('button', { name: /^continuar$/i }).click();

    // Paso 4: Action 1 (4 x 15 min) + Action 2 (1 x 20 min)
    await expect(page.getByText(/paso 4 de 5/i)).toBeVisible({ timeout: 12_000 });
    await page.getByLabel('Qué vas a hacer').first().fill('Revisar mi agenda');
    await page.getByLabel('Sumar vez por semana').first().click(); // default 3 -> 4
    await page.getByLabel('Minutos').first().fill('15');
    await page.getByLabel('¿Cómo sabrás que lo hiciste?').first().fill('Ajusté las prioridades del día');

    await page.getByRole('button', { name: /añadir/i }).first().click();
    await page.getByLabel('Qué vas a hacer').last().fill('Preparar mi semana');
    await page.getByLabel('Minutos').last().fill('20');
    await page.getByLabel('¿Cómo sabrás que lo hiciste?').last().fill('Definí las tres prioridades de la semana');

    await page.getByRole('checkbox', { name: /puedo dedicar este tiempo/i }).click();
    await page.getByRole('checkbox', { name: /no identifico nada especial|no identifico aspectos con atención especial/i }).click();
    await page.getByRole('button', { name: 'Revisar el plan' }).click();

    // Paso 5: Wait for StepReview to mount, verify 80 min/week and NO duplicate "Repetir algo cada semana"
    await expect(page.getByText('Tu plan listo para revisar')).toBeVisible({ timeout: 12_000 });
    await expect(page.getByText(/80 min por semana/i)).toBeVisible();
    expect(await page.getByText('Repetir algo cada semana', { exact: true }).count()).toBe(1);

    // Activate explicitly
    await page.getByRole('checkbox', { name: /quiero activar este plan/i }).click();
    await page.getByRole('button', { name: 'Activar mi plan' }).click();
    await expect(page.getByRole('heading', { name: /tu plan está en marcha/i })).toBeVisible({ timeout: 15_000 });

    // Open Inicio (/panel) -> verify true plan-wide count: "5 sesiones programadas esta semana · 2 acciones" + BOTH actions visible
    await page.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    const summary = page.getByTestId('home-plan-week-summary');
    await expect(summary).toBeVisible({ timeout: 15_000 });
    await expect(summary).toContainText('5 sesiones programadas esta semana · 2 acciones');
    await expect(page.getByText('Revisar mi agenda').first()).toBeVisible();
    await expect(page.getByText('Preparar mi semana').first()).toBeVisible();

    if (browserName === 'chromium') {
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT, '02-inicio-plan-5-sesiones-coherente-390.png') });
    }

    // Record ONLY "Preparar mi semana" as DONE via UI -> reload -> verify exact 1 realizada persisted
    await page.getByRole('button', { name: /preparar mi semana/i }).first().click();
    const recDialog = page.getByRole('dialog');
    await expect(recDialog).toBeVisible({ timeout: 8_000 });
    await recDialog.getByRole('radio').first().click();
    const saveRecBtn = recDialog.getByRole('button', { name: /guardar|confirmar/i }).first();
    if (await saveRecBtn.isVisible().catch(() => false)) {
      await saveRecBtn.click();
    }
    await expect(recDialog).toHaveCount(0, { timeout: 10_000 });

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByTestId('home-plan-week-summary')).toContainText('1 realizada');
  });
});
