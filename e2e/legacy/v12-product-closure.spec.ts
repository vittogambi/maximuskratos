import { test, expect, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const WEB = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API ?? 'http://127.0.0.1:4072';
const SHOT_DIR = path.join(process.cwd(), 'artifacts/evidence/phase-v12-evidence');

fs.mkdirSync(SHOT_DIR, { recursive: true });

function uniqEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@mk-v12.test`;
}

async function registerUser(prefix: string): Promise<{ email: string; password: string; token: string }> {
  const email = uniqEmail(prefix);
  const password = 'MkV12!Password99';
  const res = await fetch(`${API}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`register failed ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { accessToken?: string; access_token?: string };
  const token = data.accessToken ?? data.access_token;
  if (!token) throw new Error('missing accessToken');
  return { email, password, token };
}

async function loginUI(page: Page, email: string, password: string) {
  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /Entrar|Iniciar sesión/i }).click();
  await page.waitForURL(/\/(fundacion|panel|semana|bienvenida)/, { timeout: 25_000 });
}

test.describe('MK V12 Product Experience & Weekly Execution Closure', () => {
  test('F01-F12: Foundation (wishes, indicators, work 09-17 + meal coexist, 168h) -> first entry Semana -> 3 mobile views & stable filters', async ({
    page,
    browserName,
  }) => {
    const isChromium = browserName === 'chromium';
    await page.setViewportSize({ width: 390, height: 844 });
    const user = await registerUser(`v12-f01-${browserName}`);
    await loginUI(page, user.email, user.password);

    // Ensure we are on /fundacion Welcome
    if (!page.url().includes('/fundacion')) {
      await page.goto(`${WEB}/fundacion`, { waitUntil: 'networkidle' });
    }
    await expect(page.getByRole('heading', { name: /Gobierna tu vida/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Ejemplo ilustrado. No son tus datos.')).toBeVisible();
    // 3 repetitive bullets removed
    await expect(page.getByText('Empieza por tu realidad')).toHaveCount(0);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '01-welcome-390.png'), fullPage: true });

    // Step 1: Sleep mode -> clock -> verify no "fecha civil" & no "Propuesta inicial"
    await page.getByRole('button', { name: /Construir mi semana/i }).click();
    await page.getByRole('button', { name: /Suelo dormir en un horario parecido/i }).click();
    await expect(page.getByText(/Selecciona los días en que empieza este horario/i)).toBeVisible();
    await expect(page.getByText(/fecha civil/i)).toHaveCount(0);
    await expect(page.getByText('Propuesta inicial')).toHaveCount(0);
    await expect(page.getByText(/Te acuestas el lunes a las 23:00 y te levantas el martes a las 07:00/i)).toBeVisible();
    await page.getByRole('button', { name: /Guardar descanso|Continuar/i }).first().click();

    // Step 2: Activity Pick + operable Deseos & Indicadores (F03)
    await expect(page.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/i })).toBeVisible();
    await page.getByRole('button', { name: /^Trabajo$/i }).click();
    await page.getByRole('button', { name: /^Comidas$/i }).click();
    await page.getByRole('button', { name: /^Hogar$/i }).click();

    // Open Wishes & add a wish
    await page.getByRole('button', { name: /Me gustaría incorporar algo/i }).click();
    await page.getByLabel('Nombre del deseo').fill('Leer antes de dormir');
    await page.getByRole('button', { name: 'Añadir deseo' }).click();
    await expect(page.getByTestId('wishes-panel')).toContainText('Leer antes de dormir');

    // Open Indicators & toggle Agua
    await page.getByRole('button', { name: /Indicadores personales/i }).click();
    await page.getByTestId('metrics-panel').getByRole('button').first().click();
    await expect(page.getByTestId('metrics-panel')).toContainText(/1 indicador seleccionado/i);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '02-pick-wishes-indicators-390.png'), fullPage: true });

    await page.getByRole('button', { name: /Continuar con 3 actividades/i }).click();

    // Step 3a: Work -> verify suggested 09:00-17:00 L-V (F05)
    await page.getByRole('button', { name: /Tengo un horario habitual/i }).click();
    await expect(page.getByText(/Horario sugerido, editable/i)).toBeVisible();
    await page.getByRole('button', { name: /Guardar y seguir|Guardar/i }).first().click();

    // Step 3b: Comidas -> switch to clock 13:00-14:00 L-V -> Work+Meal panel appears -> choose "Como mientras trabajo"
    await page.getByRole('button', { name: /Cambiar la forma de indicarlo/i }).click();
    await page.getByRole('button', { name: /Tengo un horario habitual/i }).click();
    // Select L-V preset + 13:00 to 14:00 using CompactClock hour/minute pickers
    await page.getByRole('button', { name: /Lunes a viernes/i }).first().click();
    await page.getByRole('button', { name: 'Empiezo, hora' }).click();
    await page.getByRole('option', { name: '13', exact: true }).click();
    await page.getByRole('button', { name: 'Empiezo, minutos' }).click();
    await page.getByRole('option', { name: '00', exact: true }).click();
    await page.getByRole('button', { name: 'Termino, hora' }).click();
    await page.getByRole('option', { name: '14', exact: true }).click();
    await page.getByRole('button', { name: 'Termino, minutos' }).click();
    await page.getByRole('option', { name: '00', exact: true }).click();

    await expect(page.getByTestId('work-meal-panel')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Como mientras trabajo/i }).click();
    await page.getByRole('button', { name: 'Autorizar coincidencia' }).click();
    await page.getByRole('button', { name: /Guardar y seguir|Guardar/i }).first().click();

    // Step 3c: Hogar -> flexible without fixed hours
    const unqBtn = page.getByRole('button', { name: /Sin duración|No tengo un tiempo|Prefiero dejarlo/i }).first();
    if (await unqBtn.isVisible()) {
      await unqBtn.click();
    } else {
      await page.getByRole('button', { name: /Todos los días/i }).first().click();
      await page.getByRole('button', { name: /1 h/i }).first().click();
      await page.getByRole('button', { name: /Guardar/i }).first().click();
    }

    // Step 4: Map -> Insight 168 h (F06)
    await expect(page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await expect(page.getByRole('heading', { name: 'Así se distribuye tu semana' })).toBeVisible();
    await expect(page.getByText(/Marco descriptivo/i)).toHaveCount(0);
    await expect(page.getByText(/aproximadamente un tercio/i)).toHaveCount(0);
    await expect(page.getByText(/Hay \d+ coincidencia/i)).toHaveCount(0);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '03-insight-168h-390.png'), fullPage: true });

    // Step 5: Review & Confirm Foundation
    await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(page.getByRole('button', { name: /Entrar a Maximus Kratos/i })).toBeVisible({ timeout: 20_000 });

    // Verify backend persisted bilateral compatibility & wish & indicator!
    const tplRes = await fetch(`${API}/api/v1/life/template`, {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    expect(tplRes.status).toBe(200);
    const tplBody = (await tplRes.json()) as {
      wishCount: number;
      metrics: Array<{ catalogKey: string }>;
      activities: Array<{ id: string; policy: { typeKey: string; schedule: { compatibleActivityIds?: string[] } } | null }>;
    };
    expect(tplBody.wishCount).toBeGreaterThanOrEqual(1);
    expect(tplBody.metrics.length).toBeGreaterThanOrEqual(1);
    const workRow = tplBody.activities.find((a) => a.policy?.typeKey === 'work');
    const mealRow = tplBody.activities.find((a) => a.policy?.typeKey === 'food');
    expect(workRow?.policy?.schedule.compatibleActivityIds).toContain(mealRow?.id);
    expect(mealRow?.policy?.schedule.compatibleActivityIds).toContain(workRow?.id);

    // F07 P0: Click "Entrar a Maximus Kratos" -> /panel -> click "Consultar semana" (/semana?vista=reloj&dia=...)
    // MUST load SemanaApp immediately on FIRST entry (NOT empty legacy CalendarScreen!)
    await page.getByRole('button', { name: /Entrar a Maximus Kratos/i }).click();
    await page.waitForURL(/\/panel/, { timeout: 20_000 });
    await page.getByRole('link', { name: /Consultar semana|Ver agenda|Abrir semana/i }).first().click();
    await page.waitForURL(/\/semana/, { timeout: 20_000 });
    await expect(page.getByRole('tab', { name: 'Calendario' })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
    await expect(page.getByText('Trabajo').first()).toBeVisible({ timeout: 10_000 });

    // F10: Verify filter geometry stability (<= 1px shift) & 0 horizontal overflow at 390px and 320px
    const calTab = page.getByRole('tab', { name: 'Calendario' });
    const diaTab = page.getByRole('tab', { name: 'Día', exact: true });
    const agendaTab = page.getByRole('tab', { name: 'Agenda', exact: true });
    const semTab = page.getByRole('tab', { name: 'Semana', exact: true });
    const rectBefore = await diaTab.boundingBox();
    const calRectBefore = await calTab.boundingBox();

    // Switch to Día (24h vertical timeline on mobile!)
    await diaTab.click();
    await expect(diaTab).toHaveAttribute('aria-selected', 'true');
    const rectAfterDia = await diaTab.boundingBox();
    expect(Math.abs((rectAfterDia?.x ?? 0) - (rectBefore?.x ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((rectAfterDia?.width ?? 0) - (rectBefore?.width ?? 0))).toBeLessThanOrEqual(1);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '04-semana-dia-24h-390.png'), fullPage: false });

    // Switch to Agenda
    await agendaTab.click();
    await expect(agendaTab).toHaveAttribute('aria-selected', 'true');
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '05-semana-agenda-390.png'), fullPage: false });

    // Switch to Semana (compact 7-day visual map on mobile!)
    await semTab.click();
    await expect(page.getByTestId('mobile-week-map')).toBeVisible();
    const calRectAfter = await calTab.boundingBox();
    expect(Math.abs((calRectAfter?.width ?? 0) - (calRectBefore?.width ?? 0))).toBeLessThanOrEqual(1);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '06-semana-mapa-390.png'), fullPage: false });

    // 320px overflow check
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(150);
    const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow320).toBeLessThanOrEqual(1);

    // Desktop 1280x800 check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(200);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '07-semana-desktop-1280.png'), fullPage: false });

    // Check HabitualLibrary reports 0 conflicts (Work + Meals authorized!)
    await page.getByRole('tab', { name: 'Rutina habitual' }).click();
    await expect(page.getByTestId('habitual-library')).toBeVisible();
    await expect(page.getByText(/coincidencia horaria en tu rutina habitual/i)).toHaveCount(0);
  });

  test('F13-F18: DesignStudio -> Plan Placement -> Unified /semana?planId= -> Honest Review -> Perfil & Memoria', async ({
    page,
    browserName,
  }) => {
    const isChromium = browserName === 'chromium';
    await page.setViewportSize({ width: 390, height: 844 });
    const user = await registerUser(`v12-f13-${browserName}`);

    // Seed clean Foundation via API so we test DesignStudio -> PlanWeek -> Review -> Perfil/Memoria cleanly
    const readRes = await fetch(`${API}/api/v1/life/foundation`, {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    const readBody = (await readRes.json()) as { revision: number };
    const putRes = await fetch(`${API}/api/v1/life/foundation/draft`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
      body: JSON.stringify({
        expectedRevision: readBody.revision,
        payload: {
          step: 5,
          view: 'day',
          focusDay: 1,
          skippedGroups: [],
          overloadAccepted: false,
          overloadPlanningHash: null,
          metrics: [],
          activities: [
            {
              id: 'rest-1',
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
              territory: null,
              configured: true,
              existingActivityId: null,
              schedule: {
                kind: 'clock',
                ranges: [{ id: 'noche', label: 'Descanso nocturno', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true }],
              },
            },
            {
              id: 'work-1',
              catalogKey: 'work',
              name: 'Trabajo',
              typeKey: 'work',
              reviewGroup: 'work_study',
              placement: 'flex',
              role: 'life',
              commitment: 'REQUIRED',
              tracking: 'NONE',
              incorporation: 'INCORPORATED',
              exclusive: true,
              compatibleWith: ['meal-1'],
              territory: null,
              configured: true,
              existingActivityId: null,
              schedule: {
                kind: 'clock',
                ranges: [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
              },
            },
            {
              id: 'meal-1',
              catalogKey: 'eat',
              name: 'Comidas',
              typeKey: 'food',
              reviewGroup: 'rest_care',
              placement: 'flex',
              role: 'life',
              commitment: 'REQUIRED',
              tracking: 'NONE',
              incorporation: 'INCORPORATED',
              exclusive: true,
              compatibleWith: ['work-1'],
              territory: null,
              configured: true,
              existingActivityId: null,
              schedule: {
                kind: 'clock',
                ranges: [{ id: 'm1', days: [1, 2, 3, 4, 5], start: '13:00', end: '14:00', spansNextDay: false }],
              },
            },
          ],
        },
      }),
    });
    const putBody = (await putRes.json()) as { revision: number };
    const confRes = await fetch(`${API}/api/v1/life/foundation/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
      body: JSON.stringify({ commandKey: `v12-conf-${Date.now()}`, expectedRevision: putBody.revision }),
    });
    expect(confRes.status).toBe(201);

    await loginUI(page, user.email, user.password);

    // DesignStudio: Mentalidad -> Responder mejor bajo presión -> MEN-E1
    await page.goto(`${WEB}/disenar?territorio=MENTALIDAD`, { waitUntil: 'networkidle' });
    await page.locator('textarea').first().fill('Responder con más calma cuando estoy bajo presión');
    await page.getByRole('button', { name: 'Continuar' }).click();

    // Step 2: Result
    await expect(page.getByRole('heading', { name: /¿Qué quieres que sea distinto\?/i })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('radio', { name: /Quiero lograr algo concreto/i }).click();
    await page.locator('#design-sought').fill('Hacer una pausa antes de contestar bajo presión.');
    await page.locator('#design-criterion').fill('Anotaré en cuántas situaciones logré pausar antes de responder.');
    await page.getByRole('radio', { name: /En 3 semanas/i }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();

    // Step 3: Strategy -> verify "Elige cómo empezar", dedupe, and skip empty "Ajusta esta estrategia" on MEN-E1!
    await expect(page.getByRole('heading', { name: 'Elige cómo empezar' })).toBeVisible({ timeout: 15_000 });
    const exploreMoreBtn = page.getByRole('button', { name: /Ver otras ideas|Explorar ideas/i });
    if (await exploreMoreBtn.isVisible()) {
      await exploreMoreBtn.click();
    }
    const menE1Matches = page.getByText('Responder con más calma', { exact: true });
    expect(await menE1Matches.count()).toBe(1);
    await menE1Matches.first().click();
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '08-design-step3-390.png'), fullPage: false });
    await page.getByRole('button', { name: 'Continuar' }).click();

    // MUST skip empty configure phase and land directly on Step 4!
    await expect(page.getByText('Completa lo que esta estrategia pide')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Revisar el plan/i })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('checkbox', { name: /Sí, puedo dedicar este tiempo/i }).click();
    await page.getByRole('checkbox', { name: /No identifico nada especial por ahora/i }).click();
    await page.getByRole('button', { name: /Revisar el plan/i }).click();

    // Step 5: Review + "Hazle espacio en tu semana" + Activation
    await expect(page.getByText('Hazle espacio en tu semana')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Elegir día y hora' }).click();
    // Pick first suggested slot button inside dialog
    const slotBtn = page.locator('[role="dialog"] button[aria-pressed="false"]').first();
    if (await slotBtn.isVisible()) {
      await slotBtn.click();
    }
    await page.getByRole('button', { name: 'Listo' }).click();
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '09-design-step5-review-390.png'), fullPage: true });

    await page.getByRole('checkbox', { name: /Quiero activar este plan/i }).click();
    await page.getByRole('button', { name: 'Activar mi plan' }).click();
    await expect(page.getByTestId('plan-activated-view')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Tu plan está en marcha' })).toBeVisible();

    // F16: Click CTA to unified /semana?planId=...
    await page.getByRole('link', { name: /Ver mi semana|Organizar en Semana/i }).click();
    await page.waitForURL(/\/semana\?planId=/, { timeout: 20_000 });
    const planUrl = page.url();
    const planId = new URL(planUrl).searchParams.get('planId')!;
    expect(planId).toBeTruthy();

    await expect(page.getByTestId('plan-week-strip')).toBeVisible({ timeout: 15_000 });
    // Same unified calendar below!
    await expect(page.getByRole('tab', { name: 'Calendario' })).toBeVisible();
    // Quick record 1 session as done today
    await page.getByRole('button', { name: /Registrar hoy como hecha/i }).first().click();
    await expect(page.getByTestId('plan-week-strip')).toContainText(/1 hecha/i, { timeout: 15_000 });
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '10-semana-plan-filtered-390.png'), fullPage: true });

    // Verify foreign/invalid planId returns authorized error card (no data leak)
    await page.goto(`${WEB}/semana?planId=00000000-0000-0000-0000-000000000000`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('plan-filter-not-found')).toBeVisible({ timeout: 15_000 });

    // F17: Navigate to /semana/revision?planId=... -> verify honest counts (NO "Hiciste lo previsto", NO paternalistic copy)
    await page.goto(`${WEB}/semana/revision?planId=${encodeURIComponent(planId)}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Hiciste lo previsto/i)).toHaveCount(0);
    await expect(page.getByText(/Todavía no toca revisarlo con rigor/i)).toHaveCount(0);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '11-revision-plan-390.png'), fullPage: true });

    // F18: Perfil Maestro & Mi recorrido
    await page.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Sin empezar, 1 plan/i)).toHaveCount(0);
    await expect(page.getByText(/Sin explorar, 1 plan activo/i)).toBeVisible({ timeout: 15_000 });
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '12-perfil-390.png'), fullPage: true });

    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Tu rutina vigente')).toHaveCount(0);
    if (isChromium) await page.screenshot({ path: path.join(SHOT_DIR, '13-memoria-390.png'), fullPage: true });
  });
});
