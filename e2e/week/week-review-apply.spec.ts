import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const API = process.env.MK_API ?? 'http://127.0.0.1:4010';
const configured = /@?(127\.0\.0\.1|localhost):3010/.test(BASE);
const SHOTS = join(process.cwd(), 'docs/ui/evidence/fase-1a-cierre');

test.skip(!configured, 'Set MK_BROWSER_WEB to the local audit web (default 127.0.0.1:3010)');

test('revisión: abrir revisión sin porcentaje, navegar semanas y verificar panel', async ({ page, request }) => {
  mkdirSync(SHOTS, { recursive: true });
  const email = `review.audit.${Date.now()}@fixtures.mk.invalid`;
  const password = 'SimMentalidad2026';
  const reg = await request.post(`${API}/api/v1/auth/register`, {
    data: { email, password },
  });
  expect(reg.ok()).toBeTruthy();
  const { accessToken } = (await reg.json()) as { accessToken: string };

  const headers = { Authorization: `Bearer ${accessToken}` };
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
          {
            id: 'sleep',
            catalogKey: 'sleep',
            name: 'Dormir',
            typeKey: 'sleep',
            reviewGroup: 'rest',
            placement: 'fixed',
            role: 'rest',
            commitment: 'NON_NEGOTIABLE',
            tracking: 'NONE',
            incorporation: 'INCORPORATED',
            exclusive: true,
            compatibleWith: [],
            territory: null,
            configured: true,
            existingActivityId: null,
            schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 480 },
          },
          {
            id: 'work',
            catalogKey: 'work',
            name: 'Trabajo',
            typeKey: 'work',
            reviewGroup: 'work',
            placement: 'fixed',
            role: 'life',
            commitment: 'REQUIRED',
            tracking: 'NONE',
            incorporation: 'INCORPORATED',
            exclusive: true,
            compatibleWith: [],
            territory: null,
            configured: true,
            existingActivityId: null,
            schedule: {
              kind: 'clock',
              ranges: [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
            },
          },
          {
            id: 'personal',
            catalogKey: null,
            name: 'Proyecto personal',
            typeKey: 'work',
            reviewGroup: 'transit_other',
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
            schedule: { kind: 'weekly_hours', minutes: 120 },
          },
        ],
        metrics: [],
      },
    },
  });
  expect(draft.ok(), await draft.text()).toBeTruthy();
  const draftBody = (await draft.json()) as { revision?: number; draftRevision?: number };
  const confirm = await request.post(`${API}/api/v1/life/foundation/confirm`, {
    headers,
    data: {
      commandKey: `audit-review-confirm-${Date.now()}`,
      expectedRevision: draftBody.revision ?? draftBody.draftRevision ?? 1,
    },
  });
  expect(confirm.ok(), await confirm.text()).toBeTruthy();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((token) => {
    localStorage.setItem('mk_access_token', token);
    sessionStorage.setItem('mk_access_token', token);
  }, accessToken);

  await page.goto(`${BASE}/semana/revision`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Revisión semanal', { exact: true })).toBeVisible({ timeout: 60_000 });
  const navGroup = page.getByRole('group', { name: 'Navegación de la semana' });
  await expect(navGroup).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.screenshot({ path: join(SHOTS, 'm-390-revision.png'), fullPage: true });

  // Navigate to previous week and back to today
  const initialRange = await navGroup.locator('time').textContent();
  await navGroup.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(navGroup.locator('time')).not.toHaveText(initialRange ?? '');
  await navGroup.getByRole('button', { name: /Hoy\./ }).click();
  await expect(navGroup.locator('time')).toHaveText(initialRange ?? '');

  // Desktop 1440 capture
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(navGroup).toBeVisible();
  await page.screenshot({ path: join(SHOTS, 'd-1440-revision.png'), fullPage: false });

  // Verify WeekPlanPanel recoverable error state when /journey/calendar fails
  await page.route('**/api/v1/journey/calendar*', (route) => route.fulfill({ status: 500, body: '{}' }));
  await page.goto(`${BASE}/semana`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('No pudimos cargar las acciones de tus planes. Inténtalo de nuevo.')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Reintentar' }).first()).toBeVisible();
  await page.screenshot({ path: join(SHOTS, 'd-1440-week-plan-panel-error.png'), fullPage: false });
});
