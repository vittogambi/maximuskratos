import { expect, test, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const WEB = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3082';
const OLD = process.env.MK_BROWSER_WEB_BEFORE ?? 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API ?? 'http://127.0.0.1:4072';
const SHOT_DIR = path.join(process.cwd(), 'artifacts/evidence/phase-v12-1-evidence');

fs.mkdirSync(SHOT_DIR, { recursive: true });

function uniqEmail(): string {
  return `v121-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@mk-v121.test`;
}

async function registerUser(): Promise<{ email: string; password: string; token: string }> {
  const email = uniqEmail();
  const password = 'MkV121!Password99';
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

async function calendarTop(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll('[data-testid="week-time-grid"], [class*="gridScroll"]')];
    const visible = nodes
      .map((el) => ({ top: el.getBoundingClientRect().top, height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width }))
      .filter((box) => box.height > 80 && box.width > 40)
      .sort((a, b) => a.top - b.top)[0];
    return visible ? Math.round(visible.top) : null;
  });
}

test('V12.1 superficies de fundación y semana', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const user = await registerUser();
  await loginUI(page, user.email, user.password);
  if (!page.url().includes('/fundacion')) await page.goto(`${WEB}/fundacion`, { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { name: /Gobierna tu vida/i })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Ejemplo ilustrado. No son tus datos.')).toBeVisible();
  await expect(page.getByText('Ejemplo de semana')).toHaveCount(0);
  await expect(page.getByText('Ejemplo ilustrativo de una semana habitual.')).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOT_DIR, '01-bienvenida-390.png'), fullPage: true });

  await page.getByRole('button', { name: /Construir mi semana/i }).click();
  await page.getByRole('button', { name: /Suelo dormir en un horario parecido/i }).click();
  await expect(page.getByText(/Lunes 23:00/i)).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '02-descanso-390.png'), fullPage: true });
  await page.getByRole('button', { name: /Guardar descanso|Continuar/i }).first().click();

  await expect(page.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/i })).toBeVisible();
  await page.getByRole('button', { name: /^Trabajo$/i }).click();
  await page.getByRole('button', { name: /^Comidas$/i }).click();
  await page.screenshot({ path: path.join(SHOT_DIR, '03-actividades-390.png'), fullPage: true });
  await page.getByRole('button', { name: /Continuar con 2 actividades/i }).click();

  await page.getByRole('button', { name: /Tengo un horario habitual/i }).click();
  await expect(page.getByText(/Horario sugerido, editable/i)).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '04-trabajo-390.png'), fullPage: true });
  await page.getByRole('button', { name: /Guardar y seguir|Guardar/i }).first().click();

  await page.getByRole('button', { name: /Cambiar la forma de indicarlo/i }).click();
  await page.getByRole('button', { name: /Tengo un horario habitual/i }).click();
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
  await page.getByRole('button', { name: /Hago una pausa para comer/i }).click();
  await expect(page.getByText('Trabajo efectivo')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '05-pausa-comida-390.png'), fullPage: true });
  await page.getByRole('button', { name: /Como mientras trabajo/i }).click();
  await page.getByRole('button', { name: 'Autorizar coincidencia' }).click();
  await page.getByRole('button', { name: /Guardar y seguir|Guardar/i }).first().click();

  await expect(page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
  await expect(page.getByRole('heading', { name: 'Así se distribuye tu semana' })).toBeVisible();
  await expect(page.getByText(/aproximadamente un tercio/i)).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOT_DIR, '06-168h-390.png'), fullPage: true });
  await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
  await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
  await expect(page.getByRole('button', { name: /Entrar a Maximus Kratos/i })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Entrar a Maximus Kratos/i }).click();
  await page.waitForURL(/\/panel/, { timeout: 20_000 });
  await page.getByRole('link', { name: /Consultar semana|Ver agenda|Abrir semana/i }).first().click();
  await page.waitForURL(/\/semana/, { timeout: 20_000 });
  await page.getByRole('tab', { name: 'Día', exact: true }).click();
  await expect(page.getByText('Trabajo').first()).toBeVisible({ timeout: 15_000 });
  const afterY = await calendarTop(page);
  await page.screenshot({ path: path.join(SHOT_DIR, '07-semana-dia-390.png'), fullPage: false });
  await page.getByRole('tab', { name: 'Agenda', exact: true }).click();
  await page.screenshot({ path: path.join(SHOT_DIR, '08-semana-agenda-390.png'), fullPage: false });
  await page.getByRole('tab', { name: 'Semana', exact: true }).click();
  await expect(page.getByTestId('mobile-week-map')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '09-semana-mapa-390.png'), fullPage: false });

  await page.setViewportSize({ width: 320, height: 700 });
  const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow320).toBeLessThanOrEqual(1);
  await page.screenshot({ path: path.join(SHOT_DIR, '10-semana-320.png'), fullPage: false });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('tab', { name: 'Día', exact: true }).click();
  await page.screenshot({ path: path.join(SHOT_DIR, '11-semana-desktop-1280.png'), fullPage: false });

  const beforePage = await page.context().newPage();
  await beforePage.setViewportSize({ width: 390, height: 844 });
  await beforePage.goto(`${OLD}/login`, { waitUntil: 'domcontentloaded' });
  await beforePage.evaluate((token) => {
    localStorage.setItem('mk_access_token', token);
  }, user.token);
  await beforePage.goto(`${OLD}/semana`, { waitUntil: 'networkidle' });
  await beforePage.getByRole('tab', { name: 'Día', exact: true }).click();
  const beforeY = await calendarTop(beforePage);
  await beforePage.screenshot({ path: path.join(SHOT_DIR, '07b-semana-dia-antes-390.png'), fullPage: false });
  await beforePage.close();

  fs.writeFileSync(
    path.join(SHOT_DIR, 'calendar-y.json'),
    JSON.stringify({ beforeY, afterY, recoveredPx: beforeY != null && afterY != null ? beforeY - afterY : null, viewport: '390x844' }, null, 2),
  );
  expect(afterY).not.toBeNull();
  if (beforeY != null && afterY != null) expect(afterY).toBeLessThan(beforeY);
});
