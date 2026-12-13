import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { openGroup, waitSaved } from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4072';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5a-evidence';
const PASSWORD = 'LifeSlice2026!';

const OLD = JSON.parse(
  readFileSync(join(process.cwd(), 'e2e/fixtures/old-foundation-step5-empty.json'), 'utf8'),
) as Record<string, unknown>;
delete OLD.comment;

test.describe.configure({ timeout: 180_000 });

async function waitReady(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function register(page: Page, email: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().clearCookies();
  await page.goto(`${WEB}/register`, { waitUntil: 'load' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible({ timeout: 30_000 });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  if (page.url().includes('/bienvenida')) {
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await waitReady(page);
}

async function seedOldDraft(page: Page, request: APIRequestContext) {
  const token = await page.evaluate(() => localStorage.getItem('mk_access_token'));
  expect(token).toBeTruthy();
  const current = await request.get(`${API}/api/v1/life/foundation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(current.ok()).toBeTruthy();
  const body = (await current.json()) as { revision: number; payload?: { step?: number } };
  const put = await request.put(`${API}/api/v1/life/foundation/draft`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    data: { expectedRevision: body.revision, payload: OLD },
  });
  expect(put.ok(), await put.text()).toBeTruthy();
  const saved = (await put.json()) as { payload: { step: number; activities: unknown[]; metrics: unknown[] } };
  expect(saved.payload.step).toBe(5);
  expect(saved.payload.activities).toHaveLength(1);
  expect(saved.payload.metrics).toHaveLength(4);
}

test('old step-5 JSON with zero temporal activities recovers without losing metrics or wishes', async ({
  page,
  request,
}) => {
  const email = `audit.recovery.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await seedOldDraft(page, request);
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);

  await expect(page.locator('[data-flow-step="1"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dale un lugar a cada actividad' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Revisa tu rutina|Tu semana está lista para confirmar/ })).toHaveCount(0);
  await expect(
    page.getByText('Esta organización todavía no tiene las actividades necesarias. Empecemos por identificar tu rutina.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Tus actividades.*1 deseo.*4 indicadores/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprender italiano', exact: true })).toBeVisible();
  await expect(page.getByText('Deseo').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Consumo de agua', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pasos', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cafeína', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Duración de sueño', exact: true })).toBeVisible();
  await expect(page.locator('[data-cta="blocked"]')).toBeVisible();
  await expect(page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ })).toBeDisabled();
  await page.screenshot({ path: `${EVIDENCE}/recovery-01-clamped.png`, fullPage: true });

  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await waitSaved(page);
  await expect(page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ })).toBeEnabled();
  await page.screenshot({ path: `${EVIDENCE}/recovery-02-preserved.png`, fullPage: true });

  const token = await page.evaluate(() => localStorage.getItem('mk_access_token'));
  const after = await request.get(`${API}/api/v1/life/foundation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(after.ok()).toBeTruthy();
  const persisted = (await after.json()) as {
    payload: {
      step: number;
      activities: Array<{ name: string; incorporation: string }>;
      metrics: Array<{ catalogKey: string }>;
    };
  };
  expect(persisted.payload.metrics.map((row) => row.catalogKey).sort()).toEqual([
    'caffeine',
    'sleep-log',
    'steps',
    'water',
  ]);
  expect(persisted.payload.activities.some((row) => row.name === 'Aprender italiano' && row.incorporation === 'ASPIRATIONAL')).toBe(
    true,
  );
  expect(persisted.payload.activities.some((row) => row.name === 'Dormir')).toBe(true);
  expect(persisted.payload.step).toBeLessThanOrEqual(2);
});
