import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  API,
  PASSWORD,
  beginInventory,
  goSetup,
  openGroup,
  pickQuick,
  register,
  sleepClockAllDays,
  waitSaved,
} from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 240_000 });
test.use({ viewport: { width: 390, height: 844 } });

function activity(schedule: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    id: 'act-1',
    catalogKey: 'gym',
    name: 'Gimnasio',
    typeKey: 'sport',
    reviewGroup: 'sport_personal',
    placement: 'flex',
    role: 'life',
    commitment: 'DESIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    exclusive: true,
    compatibleWith: [],
    territory: null,
    configured: true,
    existingActivityId: null,
    schedule,
    ...extra,
  };
}

function payload(activities: unknown[], metrics: unknown[] = []) {
  return {
    step: 2,
    view: 'week',
    focusDay: 1,
    activities,
    metrics,
    skippedGroups: [],
    overloadAccepted: false,
    overloadPlanningHash: null,
  };
}

let sharedAuth: { token: string; revision: number } | null = null;

async function auth(request: APIRequestContext) {
  if (sharedAuth) return sharedAuth;
  const email = `c6.api.${Date.now()}.${Math.random().toString(16).slice(2)}@fixtures.mk.invalid`;
  const registerResponse = await request.post(`${API}/api/v1/auth/register`, {
    headers: { 'content-type': 'application/json', 'x-mk-client': 'web' },
    data: { email, password: PASSWORD },
  });
  const body = (await registerResponse.json()) as { accessToken?: string };
  expect(registerResponse.ok(), await registerResponse.text()).toBeTruthy();
  const token = body.accessToken;
  expect(token).toBeTruthy();
  const read = await request.get(`${API}/api/v1/life/foundation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const draft = (await read.json()) as { revision?: number };
  sharedAuth = { token: token as string, revision: Number(draft.revision ?? 0) };
  return sharedAuth;
}

async function putDraft(
  request: APIRequestContext,
  token: string,
  revision: number,
  body: Record<string, unknown>,
) {
  const response = await request.put(`${API}/api/v1/life/foundation/draft`, {
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    data: { expectedRevision: revision, payload: body },
  });
  const json = (await response.json()) as Record<string, unknown>;
  if (response.ok() && sharedAuth && sharedAuth.token === token) {
    sharedAuth.revision = Number(json.revision ?? revision);
  }
  return { status: response.status(), body: json, text: JSON.stringify(json) };
}

test('live API inspectV4Schedule rejects COUNT 32 with COUNT_RANGE', async ({ request }) => {
  const { token, revision } = await auth(request);
  const response = await putDraft(
    request,
    token,
    revision,
    payload([
      activity({
        kind: 'weekly_count',
        times: 32,
        minutesEach: 60,
        daysAllowed: [],
        moment: null,
        anchors: [],
      }),
    ]),
  );
  expect(response.status).toBe(400);
  expect(response.body.code).toBe('SCHEDULE_SHAPE');
  expect(response.body.details).toMatchObject({ field: 'times', value: 32 });
});

const cases: Array<{ name: string; schedule: Record<string, unknown>; ok: boolean }> = [
  { name: 'empty count', schedule: { kind: 'weekly_count', times: 0, minutesEach: 0, daysAllowed: [], moment: null, anchors: [] }, ok: true },
  { name: 'count 1', schedule: { kind: 'weekly_count', times: 1, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] }, ok: true },
  { name: 'count 21', schedule: { kind: 'weekly_count', times: 21, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] }, ok: true },
  { name: 'count 22', schedule: { kind: 'weekly_count', times: 22, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] }, ok: false },
  { name: 'count decimal', schedule: { kind: 'weekly_count', times: 3.5, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] }, ok: false },
  { name: 'count negative', schedule: { kind: 'weekly_count', times: -1, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] }, ok: false },
  { name: 'duration 1', schedule: { kind: 'duration', days: [1], minutes: 1 }, ok: true },
  { name: 'duration 300', schedule: { kind: 'duration', days: [1], minutes: 300 }, ok: true },
  { name: 'duration 720', schedule: { kind: 'duration', days: [1], minutes: 720 }, ok: true },
  { name: 'duration 1440', schedule: { kind: 'duration', days: [1], minutes: 1440 }, ok: true },
  { name: 'duration 1441', schedule: { kind: 'duration', days: [1], minutes: 1441 }, ok: false },
  { name: 'equal clock', schedule: { kind: 'clock', ranges: [{ id: 'r', days: [1], start: '09:00', end: '09:00', spansNextDay: false }] }, ok: false },
  { name: '00-23:59', schedule: { kind: 'clock', ranges: [{ id: 'r', days: [1], start: '00:00', end: '23:59', spansNextDay: false }] }, ok: true },
  { name: 'overnight', schedule: { kind: 'clock', ranges: [{ id: 'r', days: [7], start: '22:00', end: '06:00', spansNextDay: true }] }, ok: true },
  { name: 'sun to mon', schedule: { kind: 'clock', ranges: [{ id: 'r', days: [7], start: '23:00', end: '07:00', spansNextDay: true }] }, ok: true },
  { name: '24:00 start', schedule: { kind: 'clock', ranges: [{ id: 'r', days: [1], start: '24:00', end: '07:00', spansNextDay: true }] }, ok: false },
  { name: 'adjacent', schedule: { kind: 'clock', ranges: [{ id: 'a', days: [1], start: '10:00', end: '12:00', spansNextDay: false }, { id: 'b', days: [1], start: '12:00', end: '14:00', spansNextDay: false }] }, ok: true },
  { name: 'self overlap', schedule: { kind: 'clock', ranges: [{ id: 'a', days: [1], start: '10:00', end: '12:00', spansNextDay: false }, { id: 'b', days: [1], start: '11:00', end: '13:00', spansNextDay: false }] }, ok: false },
  { name: 'window', schedule: { kind: 'window', days: [1, 2, 3, 4, 5], windowStart: '08:00', windowEnd: '12:00', durationMin: 60, anchor: null }, ok: true },
  {
    name: 'anchors over times',
    schedule: {
      kind: 'weekly_count',
      times: 2,
      minutesEach: 60,
      daysAllowed: [],
      moment: null,
      anchors: [
        { id: 'a1', day: 1, start: null, end: null, spansNextDay: false },
        { id: 'a2', day: 2, start: null, end: null, spansNextDay: false },
        { id: 'a3', day: 3, start: null, end: null, spansNextDay: false },
      ],
    },
    ok: false,
  },
  {
    name: 'all sessions assigned',
    schedule: {
      kind: 'weekly_count',
      times: 2,
      minutesEach: 60,
      daysAllowed: [],
      moment: null,
      anchors: [
        { id: 'a1', day: 1, start: '18:00', end: '19:00', spansNextDay: false },
        { id: 'a2', day: 3, start: '18:00', end: '19:00', spansNextDay: false },
      ],
    },
    ok: true,
  },
  { name: 'hours without clock', schedule: { kind: 'weekly_hours', minutes: 480 }, ok: true },
];

for (const row of cases) {
  test(`API ${row.name}`, async ({ request }) => {
    const { token, revision } = await auth(request);
    const response = await putDraft(request, token, revision, payload([activity(row.schedule)]));
    if (row.ok) expect(response.status, response.text).toBe(200);
    else expect(response.status, response.text).toBe(400);
  });
}

test('API unilateral compatibility is not enough for exclusive overlap', async ({ request }) => {
  const { token, revision } = await auth(request);
  const a = activity(
    { kind: 'clock', ranges: [{ id: 'a', days: [1], start: '10:00', end: '12:00', spansNextDay: false }] },
    { id: 'a1', catalogKey: 'work', name: 'Trabajar', typeKey: 'work', compatibleWith: ['b1'] },
  );
  const b = activity(
    { kind: 'clock', ranges: [{ id: 'b', days: [1], start: '11:00', end: '13:00', spansNextDay: false }] },
    { id: 'b1', catalogKey: 'gym', name: 'Gimnasio', compatibleWith: [] },
  );
  const response = await putDraft(request, token, revision, payload([a, b]));
  expect(response.status).toBe(200);
  const body = response.body as { payload?: { activities?: Array<{ compatibleWith: string[] }> } };
  expect(body.payload?.activities?.[0]?.compatibleWith).toEqual(['b1']);
  expect(body.payload?.activities?.[1]?.compatibleWith).toEqual([]);
});

test('API bilateral compatibility persists', async ({ request }) => {
  const { token, revision } = await auth(request);
  const a = activity(
    { kind: 'clock', ranges: [{ id: 'a', days: [1], start: '10:00', end: '12:00', spansNextDay: false }] },
    { id: 'a1', catalogKey: 'work', name: 'Trabajar', typeKey: 'work', compatibleWith: ['b1'] },
  );
  const b = activity(
    { kind: 'clock', ranges: [{ id: 'b', days: [1], start: '11:00', end: '13:00', spansNextDay: false }] },
    { id: 'b1', catalogKey: 'gym', name: 'Gimnasio', compatibleWith: ['a1'] },
  );
  const response = await putDraft(request, token, revision, payload([a, b]));
  expect(response.status).toBe(200);
});

test('API metric without target and wish without schedule', async ({ request }) => {
  const { token, revision } = await auth(request);
  const response = await putDraft(request, token, revision, {
    ...payload([
      activity({ kind: 'unset' }, { configured: false, incorporation: 'ASPIRATIONAL' }),
    ]),
    metrics: [
      {
        id: 'water',
        catalogKey: 'water',
        title: 'Consumo de agua',
        unit: 'ml',
        aggregation: 'sum',
        period: 'daily',
        targetOp: null,
        targetValue: null,
        tracking: 'OPTIONAL',
      },
    ],
  });
  expect(response.status, response.text).toBe(200);
});

test('UI frequency 32, decimal and duration 24h selector', async ({ page }) => {
  await register(page, `c6.ui.32.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page, '23', '07');
  await pickQuick(page, 'Trabajo');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await goSetup(page);
  if (!(await page.getByLabel('Sesiones por semana').isVisible().catch(() => false))) {
    await page.locator('[data-activity="recover"] button').first().click();
  }
  const sessions = page.getByLabel('Sesiones por semana');
  await sessions.fill('32');
  await expect(page.getByText('Elige entre 1 y 21 sesiones por semana')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Guardar$/ })).toBeDisabled();
  await sessions.fill('');
  await expect(page.getByRole('button', { name: /^Guardar$/ })).toBeDisabled();
  await sessions.fill('0');
  await expect(page.getByRole('button', { name: /^Guardar$/ })).toBeDisabled();
  await sessions.fill('3.5');
  await expect(page.getByRole('button', { name: /^Guardar$/ })).toBeDisabled();
  await sessions.fill('22');
  await expect(page.getByRole('button', { name: /^Guardar$/ })).toBeDisabled();
  await sessions.fill('3');
  await page.getByLabel('Duración de cada sesión, horas').selectOption('24');
  await expect(page.getByLabel('Duración de cada sesión, minutos')).toHaveValue('0');
  const minuteOptions = await page.getByLabel('Duración de cada sesión, minutos').locator('option').allTextContents();
  expect(minuteOptions.join(' ')).not.toMatch(/5 min/);
  await page.getByLabel('Duración de cada sesión, horas').selectOption('1');
  await page.getByRole('button', { name: /^Guardar$/ }).click();
  await waitSaved(page);
});

test('UI clock has 00-23 and no 24:00 start', async ({ page }) => {
  await register(page, `c6.ui.clock.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  const hours = await page.getByLabel('Me acuesto, hora').locator('option').allTextContents();
  expect(hours.join(' ')).toContain('00');
  expect(hours.join(' ')).toContain('23');
  expect(hours.join(' ')).not.toMatch(/\b24\b/);
});

test('an unaccepted proposal does not count as configured', async ({ page }) => {
  await register(page, `c6.ui.prop.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page);
  await pickQuick(page, 'Trabajo');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await goSetup(page);
  await page.locator('[data-activity="gym"] button').first().click();
  await expect(page.getByRole('button', { name: 'Usar propuesta' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toHaveCount(0);
  await expect(page.locator('[data-cta="configure"], [data-cta="blocked"]')).toBeVisible();
  await expect(page.locator('[data-activity="gym"]').getByText(/Por configurar/)).toBeVisible();
});
