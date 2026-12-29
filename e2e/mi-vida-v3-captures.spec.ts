import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const WEB = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3000';
const API = process.env.MK_BROWSER_API ?? 'http://127.0.0.1:4000';
const PASSWORD = 'SimMentalidad2026';
const OUT = process.env.MK_VIDA_V3_OUT ?? '/tmp/mk-vida-v3';

const FOUNDATION_PAYLOAD = {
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
};

async function ensureFoundation(page: Page) {
  const result = await page.evaluate(async (payload) => {
    const token = localStorage.getItem('mk_access_token') ?? sessionStorage.getItem('mk_access_token');
    if (!token) return 'sin token';
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const access = await fetch('/api/v1/life/foundation/access', { headers });
    if (access.ok) {
      const body = (await access.json()) as { allowed?: boolean };
      if (body.allowed) return 'ok';
    }
    const draft = await fetch('/api/v1/life/foundation/draft', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ expectedRevision: 0, payload }),
    });
    if (!draft.ok) return `borrador ${draft.status}`;
    const saved = (await draft.json()) as { revision?: number };
    const confirm = await fetch('/api/v1/life/foundation/confirm', {
      method: 'POST',
      headers,
      body: JSON.stringify({ commandKey: `vida-v3-${Date.now()}`, expectedRevision: saved.revision ?? 1 }),
    });
    if (!confirm.ok) return `confirmar ${confirm.status}`;
    return 'ok';
  }, FOUNDATION_PAYLOAD);
  expect(result).toBe('ok');
}

async function loginWithToken(page: Page, request: APIRequestContext, email: string) {
  const login = await request.post(`${API}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(login.ok()).toBeTruthy();
  const body = (await login.json()) as { accessToken?: string };
  expect(body.accessToken).toBeTruthy();
  await page.context().clearCookies();
  await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((token) => {
    localStorage.setItem('mk_access_token', token);
  }, body.accessToken!);
  await page.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });
  await ensureFoundation(page);
}

test('capturas Mi vida V3', async ({ page, request }) => {
  test.setTimeout(180_000);

  await page.setViewportSize({ width: 390, height: 844 });
  await loginWithToken(page, request, 'sim.mentalidad.vacia@fixtures.mk.invalid');
  await page.goto(`${WEB}/explorar`, { waitUntil: 'networkidle' });
  await page.getByRole('group', { name: 'Mapa de ámbitos' }).waitFor({ timeout: 30_000 });
  await page.screenshot({ path: `${OUT}/life-compass-mobile.png`, fullPage: true });

  await loginWithToken(page, request, 'sim.finanzas.respuestas@fixtures.mk.invalid');
  await page.goto(`${WEB}/explorar`, { waitUntil: 'networkidle' });
  await page.getByRole('group', { name: 'Mapa de ámbitos' }).waitFor({ timeout: 30_000 });
  await page.screenshot({ path: `${OUT}/life-compass-en-curso-mobile.png`, fullPage: true });

  await loginWithToken(page, request, 'sim.mentalidad.respuestas@fixtures.mk.invalid');
  await page.goto(`${WEB}/ambito/MENTALIDAD`, { waitUntil: 'networkidle' });
  await page.getByText('Exploración completada', { timeout: 30_000 });
  await page.screenshot({ path: `${OUT}/ambito-mentalidad-mobile.png`, fullPage: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  await loginWithToken(page, request, 'sim.mentalidad.vacia@fixtures.mk.invalid');
  await page.goto(`${WEB}/explorar`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/life-compass-desktop.png`, fullPage: true });

  await loginWithToken(page, request, 'sim.mentalidad.seguimiento@fixtures.mk.invalid');
  await page.goto(`${WEB}/ambito/MENTALIDAD`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Tus planes' }).waitFor({ timeout: 30_000 });
  await page.screenshot({ path: `${OUT}/ambito-mentalidad-desktop.png`, fullPage: true });
});