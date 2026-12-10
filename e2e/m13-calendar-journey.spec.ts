import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const RUN = Date.now();
const PASSWORD = 'Recorrido2026';
const SHOTS = 'tmp/mk-master/M13/screenshots';
const VIEWPORTS = [
  { w: 320, h: 640 },
  { w: 360, h: 800 },
  { w: 390, h: 844 },
  { w: 430, h: 932 },
  { w: 768, h: 1024 },
  { w: 1024, h: 768 },
  { w: 1280, h: 800 },
  { w: 1440, h: 900 },
] as const;

mkdirSync(SHOTS, { recursive: true });
test.skip(process.env.MK_M13 !== '1', 'Recorrido del candidato M13');
test.describe.configure({ mode: 'serial' });

async function shot(page: Page, name: string) {
  const box = page.viewportSize();
  const engine = test.info().project.name;
  const size = box ? `${box.width}x${box.height}` : 'unknown';
  await page.screenshot({ path: `${SHOTS}/${engine}-${name}-${size}.png`, fullPage: true });
}

async function shootSet(page: Page, name: string, sizes: readonly { w: number; h: number }[] = VIEWPORTS) {
  for (const size of sizes) {
    await page.setViewportSize({ width: size.w, height: size.h });
    await page.waitForTimeout(150);
    await shot(page, name);
  }
}

test('organiza la semana sin inventar un horario nocturno', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const email = `m13.${testInfo.project.name}.${RUN}@fixtures.mk.invalid`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/register');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="new-password"]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/register'), { timeout: 30_000 });
  await page.goto('/semana/organizar?paso=1');
  await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana' })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Añadir compromiso' }).click();
  await page.getByRole('radio', { name: 'Con horario' }).click();
  await page.getByLabel('Desde').fill('10:02');
  await page.getByLabel('Hasta').fill('09:00');
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await expect(page.getByText(/Confirma que termina al día siguiente/)).toBeVisible();
  await expect(page.getByText('10:02 a 09:00, hasta el día siguiente')).toHaveCount(0);
  if (testInfo.project.name === 'chromium') await shootSet(page, '01-horario-invalido');

  await page.getByLabel('Desde').fill('09:00');
  await page.getByLabel('Hasta').fill('18:00');
  await expect(page.getByText('Duración: 9 h.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await expect(page.getByRole('button', { name: 'Editar Trabajo' })).toBeVisible();

  await page.getByRole('button', { name: 'Añadir compromiso' }).click();
  await page.getByLabel('Nombre').fill('Reunión');
  await page.getByRole('radio', { name: 'Con horario' }).click();
  await page.getByLabel('Desde').fill('10:00');
  await page.getByLabel('Hasta').fill('12:00');
  await expect(page.getByText(/Se cruza con Trabajo/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await expect(page.getByText(/Confírmalo para guardarlo igual/)).toBeVisible();
  await page.getByRole('checkbox', { name: 'Guardar aunque se cruza' }).click();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await expect(page.getByRole('button', { name: 'Editar Reunión' })).toBeVisible();

  await page.getByRole('button', { name: 'Añadir compromiso' }).click();
  await page.getByLabel('Nombre').fill('Turno');
  await page.getByRole('button', { name: 'Viernes' }).click();
  await page.getByRole('radio', { name: 'Con horario' }).click();
  await page.getByLabel('Desde').fill('22:00');
  await page.getByLabel('Hasta').fill('06:00');
  await page.getByRole('checkbox', { name: 'Termina al día siguiente' }).click();
  await expect(page.getByText('Duración: 8 h.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await expect(page.getByRole('button', { name: 'Editar Turno' })).toBeVisible();

  await page.getByRole('button', { name: 'Añadir descanso' }).click();
  await page.getByRole('button', { name: 'Lunes' }).click();
  await page.getByLabel('Hora de acostarme').fill('23:00');
  await page.getByLabel('Hora de levantarme').fill('07:00');
  await page.getByRole('checkbox', { name: 'Termina al día siguiente' }).click();
  await page.getByRole('button', { name: 'Guardar descanso' }).click();
  await expect(page.getByRole('button', { name: /Editar descanso/ })).toBeVisible();
  if (testInfo.project.name === 'chromium') await shootSet(page, '02-tiempo');

  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/paso=2/);
  await page.getByRole('radio', { name: 'Todavía no lo sé' }).click();
  await expect(page.getByLabel('¿Qué quieres atender esta semana?')).toHaveCount(0);
  await page.getByLabel('Qué quieres conseguir').fill('Dejar la semana ordenada');
  if (testInfo.project.name === 'chromium') await shootSet(page, '03-prioridad', [{ w: 390, h: 844 }, { w: 1280, h: 800 }]);

  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/paso=3/);
  await page.getByRole('button', { name: 'Añadir acción' }).click();
  await page.getByLabel('¿Qué vas a hacer?').fill('Cerrar el escritorio');
  await page.getByLabel('¿Cuándo cuenta como hecha?').fill('La mesa queda despejada');
  await page.getByText('Una vez esta semana', { exact: true }).click();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page).toHaveURL(/paso=4/);
  await expect(page.getByText('Confirmar organiza esta semana. No marca ninguna acción como hecha.')).toBeVisible();
  await expect(page.getByText(/Tiempo programado/).first()).toBeVisible();
  await page.getByText('Mentalidad', { exact: true }).click();
  if (testInfo.project.name === 'chromium') await shootSet(page, '04-confirmar', [{ w: 390, h: 844 }, { w: 1280, h: 800 }]);
  await page.getByRole('button', { name: 'Confirmar semana' }).click();
  await page.waitForURL(/\/semana$/, { timeout: 30_000 });

  await page.reload();
  await expect(page.getByText('Trabajo').first()).toBeVisible({ timeout: 20_000 });
  const zoom = page.getByRole('group', { name: 'Alcance del calendario' });
  await zoom.getByRole('button', { name: 'Mes' }).click();
  if (testInfo.project.name === 'chromium') await shootSet(page, '05-mes', [{ w: 390, h: 844 }, { w: 1280, h: 800 }]);
  await zoom.getByRole('button', { name: 'Semana' }).click();
  if (testInfo.project.name === 'chromium') await shootSet(page, '06-semana', [{ w: 390, h: 844 }, { w: 1440, h: 900 }]);
  await zoom.getByRole('button', { name: 'Día' }).click();
  await page.goto('/semana?hora=15:43');
  await zoom.getByRole('button', { name: 'Día' }).click();
  await expect(page.getByRole('status', { name: /Hora actual/ })).toBeVisible({ timeout: 15_000 });
  if (testInfo.project.name === 'chromium') await shootSet(page, '07-dia-ahora');
  else await shootSet(page, '07-dia-ahora', [{ w: 390, h: 844 }, { w: 1280, h: 800 }]);

  const axe = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
  const serious = axe.violations.filter((row) => row.impact === 'serious' || row.impact === 'critical');
  expect(serious, JSON.stringify(serious.map((row) => row.id))).toEqual([]);
});
