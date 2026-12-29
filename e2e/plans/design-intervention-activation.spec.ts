import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const API = process.env.MK_API ?? 'http://127.0.0.1:4010';
const configured = /@?(127\.0\.0\.1|localhost):(3010|3099)/.test(BASE);
const SHOTS = join(process.cwd(), 'docs/ui/evidence/fase-2-after');

test.skip(!configured, 'Set MK_BROWSER_WEB to the local audit web (default 127.0.0.1:3010)');

test('diseña y D9: crear plan, activar, registrar en Semana, bloquear mutación in-place y ajustar versionado en revisión', async ({ page, request }) => {
  test.setTimeout(240_000);
  mkdirSync(SHOTS, { recursive: true });
  const email = `planes.d9.${Date.now()}@fixtures.mk.invalid`;
  const password = 'Recorrido2026';

  const reg = await request.post(`${API}/api/v1/auth/register`, { data: { email, password } });
  expect(reg.ok()).toBeTruthy();
  const { accessToken } = (await reg.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${accessToken}` };

  // Confirm minimal foundation on audit DB
  const draft = await request.put(`${API}/api/v1/life/foundation/draft`, {
    headers,
    data: {
      expectedRevision: 0,
      payload: {
        step: 5,
        view: 'week',
        focusDay: 1,
        skippedGroups: ['relations'],
        overloadAccepted: false,
        activities: [
          { id: 'sleep', catalogKey: 'sleep', name: 'Dormir', typeKey: 'sleep', reviewGroup: 'rest', placement: 'fixed', role: 'rest', commitment: 'NON_NEGOTIABLE', tracking: 'NONE', incorporation: 'INCORPORATED', exclusive: true, compatibleWith: [], territory: null, configured: true, existingActivityId: null, schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 480 } },
          { id: 'work', catalogKey: 'work', name: 'Trabajo', typeKey: 'work', reviewGroup: 'work', placement: 'fixed', role: 'life', commitment: 'REQUIRED', tracking: 'NONE', incorporation: 'INCORPORATED', exclusive: true, compatibleWith: [], territory: null, configured: true, existingActivityId: null, schedule: { kind: 'clock', ranges: [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }] } },
          { id: 'personal', catalogKey: null, name: 'Proyecto personal', typeKey: 'work', reviewGroup: 'transit_other', placement: 'flex', role: 'life', commitment: 'DESIRED', tracking: 'NONE', incorporation: 'INCORPORATED', exclusive: true, compatibleWith: [], territory: null, configured: true, existingActivityId: null, schedule: { kind: 'weekly_hours', minutes: 120 } },
        ],
        metrics: [],
      },
    },
  });
  expect(draft.ok(), await draft.text()).toBeTruthy();
  const dBody = (await draft.json()) as { revision?: number };
  const confirm = await request.post(`${API}/api/v1/life/foundation/confirm`, {
    headers,
    data: { commandKey: `p2-d9-${Date.now()}`, expectedRevision: dBody.revision ?? 1 },
  });
  expect(confirm.ok(), await confirm.text()).toBeTruthy();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((t) => {
    localStorage.setItem('mk_access_token', t);
    sessionStorage.setItem('mk_access_token', t);
  }, accessToken);

  // 1. /planes empty without arrow in CTA
  await page.goto(`${BASE}/planes`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: 'Diseñar un cambio', exact: true })).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: join(SHOTS, 'm-390-planes-empty.png'), fullPage: false });

  // 2. DesignStudio 5 steps -> Activate
  await page.goto(`${BASE}/disenar?territorio=MENTALIDAD`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill('Planificar mis tres prioridades antes de empezar la semana');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=2/);
  const planId = page.url().match(/\/disenar\/([^/?]+)/)?.[1] ?? '';
  expect(planId).toBeTruthy();

  await page.getByText('Quiero lograr algo concreto').click();
  const textareas2 = page.locator('textarea');
  await textareas2.nth(0).waitFor();
  await textareas2.nth(0).fill('Cerrar la semana con avances reales en mis prioridades');
  await textareas2.nth(1).fill('Al menos dos prioridades avanzaron esta semana');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=3/);

  await page.getByRole('button', { name: 'Explorar ideas' }).click();
  await page.locator('button[aria-pressed]').first().waitFor();
  await page.locator('button[aria-pressed]').first().click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=4/);

  await page.getByText('Sí, puedo dedicar este tiempo').click();
  const checks = page.getByRole('checkbox');
  const count = await checks.count();
  for (let i = 0; i < count; i += 1) {
    const c = checks.nth(i);
    if (!(await c.isChecked())) await c.check({ force: true });
  }
  await page.getByRole('button', { name: 'Revisar el plan' }).click();
  await page.waitForURL(/paso=5/);

  await page.getByRole('checkbox', { name: /activar este plan/i }).check({ force: true });
  await page.getByRole('button', { name: /Activar mi plan/i }).click();
  await expect(page.getByRole('heading', { name: 'Tu plan está en marcha' })).toBeVisible();

  // 3. Open Semana with planId and record today
  await page.getByRole('link', { name: 'Organizar en Semana' }).click();
  await page.waitForURL(new RegExp(`/semana\\?planId=${planId}`));
  await expect(page.getByText('Acciones de la semana')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Marcar como realizada hoy/i }).click();
  await expect(page.getByText('1 de 1')).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: join(SHOTS, 'm-390-semana-plan-registrado.png'), fullPage: false });

  // Preparación MEN-A1 mientras la semana sigue abierta: guardar, recargar y conservar el texto.
  await page.goto(`${BASE}/planes/${planId}/preparar`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Prepara tus prioridades' })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel('¿Qué quieres dejar avanzado?').first().fill('Dejar escrita la prioridad de esta semana');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page.getByText('Borrador guardado.')).toBeVisible();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByLabel('¿Qué quieres dejar avanzado?').first()).toHaveValue('Dejar escrita la prioridad de esta semana');

  // 4. Verify D9 API guard: PATCH /journey/actions/:id on active intervention plan MUST return 409
  const calRes = await request.get(`${API}/api/v1/journey/calendar`, { headers });
  const cal = (await calRes.json()) as {
    weekStart: string;
    plans: { id: string; actions: { id: string; title: string }[] }[];
  };
  const actionId = cal.plans.find((p) => p.id === planId)?.actions[0]?.id ?? '';
  expect(actionId).toBeTruthy();

  const blockedPatch = await request.patch(`${API}/api/v1/journey/actions/${actionId}`, {
    headers,
    data: { title: 'Intento de reescritura histórica' },
  });
  expect(blockedPatch.status()).toBe(409);
  const blockedBody = (await blockedPatch.json()) as { code?: string };
  expect(blockedBody.code).toBe('ACTION_IMMUTABLE_USE_REVIEW');

  // 5. Verify versioned D9 adjustment via review-decision + apply preserves historical record
  const decisionRes = await request.post(`${API}/api/v1/journey/intervention/MENTALIDAD/plans/${planId}/review-decision`, {
    headers,
    data: {
      weekStart: cal.weekStart,
      actions: [{ actionId, op: 'REDUCE', minutesPerOccasion: 15 }],
      commandKey: `d9-reduce-${Date.now()}`,
    },
  });
  expect(decisionRes.ok(), await decisionRes.text()).toBeTruthy();
  const applyRes = await request.post(`${API}/api/v1/journey/intervention/week-review/apply`, {
    headers,
    data: { weekStart: cal.weekStart, commandKey: `d9-apply-${Date.now()}` },
  });
  expect(applyRes.ok(), await applyRes.text()).toBeTruthy();

  // Verify old action closed with effectiveTo and successor created with replacesActionId
  const calAfter = (await (await request.get(`${API}/api/v1/journey/calendar`, { headers })).json()) as {
    plans: { id: string; actions: { id: string; replacesActionId?: string | null; minutesPerOccasion?: number | null }[] }[];
    records: { actionId: string; status: string }[];
  };
  const planActions = calAfter.plans.find((p) => p.id === planId)?.actions ?? [];
  expect(planActions.some((a) => a.replacesActionId === actionId && a.minutesPerOccasion === 15)).toBe(true);
  expect(calAfter.records.some((r) => r.actionId === actionId && r.status === 'DONE')).toBe(true);

  // 6. Inspect PlanDetailScreen (390 & 1440) and verify unified links & single primary CTA
  await page.goto(`${BASE}/planes/${planId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/Tiempo estimado: 15 min por semana, 1 sesión programada\./)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('a[href="/semana?vista=reloj"]')).toHaveCount(0);
  await page.screenshot({ path: join(SHOTS, 'm-390-ficha.png'), fullPage: false });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, 'd-1440-ficha.png'), fullPage: false });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/planes/${planId}/preparar`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Prepara tus prioridades' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Esta semana ya cerró. Lo acordado queda como referencia.')).toBeVisible();
  await expect(page.getByText('Dejar escrita la prioridad de esta semana')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar borrador' })).toHaveCount(0);

  await page.goto(`${BASE}/planes/${planId}/logro`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Registrar un logro' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Qué tipo de evidencia tienes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Registrar el logro y cerrar el plan' })).toHaveCount(0);

  await page.goto(`${BASE}/planes/${planId}/mantener`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Pasar a mantenimiento' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('checkbox', { name: 'Mantener sin acciones programadas' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pasar a mantenimiento' })).toBeEnabled();
});
