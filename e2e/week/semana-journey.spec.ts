import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const API = 'http://127.0.0.1:4010/api/v1';
const EVIDENCE = 'docs/ui/evidence/fase-1a';

test.describe.configure({ timeout: 180_000 });

async function typeField(page: Page, selector: string, value: string) {
  const field = page.locator(selector);
  await field.click();
  await field.pressSequentially(value, { delay: 8 });
  await expect(field).toHaveValue(value);
}

async function shot(page: Page, name: string) {
  if (test.info().project.name !== 'chromium') return;
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage: false });
}

async function shown(locator: Locator) {
  return locator.isVisible({ timeout: 1500 }).catch(() => false);
}

async function chooseClock(page: Page, label: string, hour: string, minute: string) {
  await page.getByRole('button', { name: `${label}, hora` }).click();
  await page.getByRole('option', { name: hour, exact: true }).click();
  await page.getByRole('button', { name: `${label}, minutos` }).click();
  await page.getByRole('option', { name: minute, exact: true }).click();
}

async function login(page: Page) {
  const probe = await page.request.get(`${API}/health/build`);
  expect(probe.ok()).toBeTruthy();
  const build = await probe.json();
  expect(build.auditStack).toBe(true);
  expect(build.lifeEnabled).toBe(true);

  const email = `semana.viaje.${Date.now()}@fixtures.mk.invalid`;
  const password = `Viaje${Date.now()}Aa`;
  const registered = await page.request.post(`${API}/auth/register`, { data: { email, password } });
  expect(registered.ok()).toBeTruthy();
  await page.context().clearCookies();

  await page.goto('/login');
  await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
  const loginResponse = page.waitForResponse(
    (response) => response.url().includes('/auth/login') && response.request().method() === 'POST',
  );
  await typeField(page, 'input[type="email"]', email);
  await typeField(page, 'input[type="password"]', password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const login = await loginResponse;
  expect(login.status()).toBe(201);
  expect(login.request().postData() ?? '').toContain(email);
  expect(login.request().postData() ?? '').not.toContain('"password":""');
  await page.waitForURL(/\/fundacion/, { timeout: 45_000 });
}

async function commitSave(page: Page, title: string) {
  const save = page.getByRole('button', { name: 'Guardar y continuar' });
  await expect(page.locator('#foundation-activity-missing')).toHaveCount(0);
  await expect(save).toBeEnabled();
  await save.evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.locator('main h1')).not.toHaveText(title);
}

async function configureActivity(page: Page) {
  const heading = page.locator('main h1');
  const title = (await heading.innerText()).replace(/\s+/g, ' ').trim();
  if (/comid/i.test(title)) {
    const save = page.getByRole('button', { name: 'Guardar y continuar' });
    await expect(page.locator('#foundation-activity-missing')).toBeVisible();
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Cambiar la forma de indicarlo' }).click();
    await page.getByRole('button', { name: 'Tengo un horario habitual' }).click();
    await page.getByRole('button', { name: 'Lunes a viernes' }).click();
    await chooseClock(page, 'Empiezo', '13', '00');
    await chooseClock(page, 'Termino', '14', '00');
    await expect(page.getByRole('button', { name: 'Empiezo, hora' })).toHaveText('13');
    await expect(page.getByRole('button', { name: 'Termino, hora' })).toHaveText('14');
    await page.getByRole('button', { name: 'Como mientras trabajo' }).click();
    const clockTitle = (await heading.innerText()).replace(/\s+/g, ' ').trim();
    await commitSave(page, clockTitle);
    return;
  }
  if (/trabajo/i.test(title)) {
    const mode = page.getByRole('button', { name: 'Tengo un horario habitual' });
    if (await shown(mode)) await mode.click();
    await expect(page.getByRole('button', { name: 'Empiezo, hora' })).toHaveText('09');
    await expect(page.getByRole('button', { name: 'Termino, hora' })).toHaveText('17');
    const clockTitle = (await heading.innerText()).replace(/\s+/g, ' ').trim();
    await commitSave(page, clockTitle);
    return;
  }
  if (/organizar esta actividad/i.test(title)) {
    await page.getByRole('button', { name: 'Prefiero indicar el tiempo total de la semana' }).click();
    await page.getByRole('button', { name: '2 h', exact: true }).click();
    const weeklyTitle = (await heading.innerText()).replace(/\s+/g, ' ').trim();
    await commitSave(page, weeklyTitle);
    return;
  }
  await commitSave(page, title);
}

async function pickCatalog(page: Page, name: string) {
  const field = page.getByLabel('Buscar o crear otra actividad');
  await field.click();
  await field.press('ControlOrMeta+A');
  await field.press('Backspace');
  await field.pressSequentially(name, { delay: 12 });
  await expect(field).toHaveValue(name);
  const row = page.getByRole('button', { name, exact: true });
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
}

async function confirmFoundation(page: Page) {
  await page.getByRole('button', { name: 'Construir mi semana' }).click();
  await page.getByRole('button', { name: 'Suelo dormir en un horario parecido' }).click();
  await expect(page.getByText('23:00').first()).toBeVisible();
  await expect(page.getByText('07:00').first()).toBeVisible();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  await page.getByRole('button', { name: 'Trabajo', exact: true }).click();
  await page.getByRole('button', { name: 'Comidas', exact: true }).click();
  await pickCatalog(page, 'Caminar');
  await pickCatalog(page, 'Leer');
  await page.getByRole('button', { name: /Continuar con/ }).click();
  await expect(page.getByText('3 de 5. Tus tiempos')).toBeVisible();

  for (let step = 0; step < 6; step += 1) {
    if (await shown(page.getByText('4 de 5'))) break;
    await configureActivity(page);
  }

  await page.getByRole('button', { name: 'Ver mi tiempo en perspectiva' }).click();
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  const confirm = page.getByRole('button', { name: 'Confirmar esta rutina' });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByText('Tu rutina está lista para empezar.')).toBeVisible();
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.waitForURL(/\/semana/);
}

async function routineSignature(page: Page) {
  const token = await page.evaluate(() => window.localStorage.getItem('mk_access_token'));
  const response = await page.request.get(`${API}/life/template`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  return (body.activities ?? []).map((activity: { catalogKey?: string | null; policy?: { schedule?: unknown } }) => ({
    catalogKey: activity.catalogKey ?? null,
    schedule: activity.policy?.schedule ?? null,
  }));
}

test('foundation confirm opens Semana and a date edit stays out of the routine', async ({ page }) => {
  page.setDefaultTimeout(20_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await confirmFoundation(page);

  await expect(page.getByText('Estás viendo tu rutina habitual')).toBeVisible();
  await shot(page, 'm-390-semana-preview');
  const before = await routineSignature(page);
  await page.getByRole('button', { name: 'Aplicar rutina' }).click();
  await expect(page.getByText('Estás viendo tu rutina habitual')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Trabajo, 09:00/ })).toBeVisible();
  await shot(page, 'm-390-semana-aplicada');

  await page.getByRole('tab', { name: 'Día', exact: true }).click();
  await shot(page, 'm-390-dia');
  await page.getByRole('tab', { name: 'Agenda', exact: true }).click();
  await shot(page, 'm-390-agenda');
  await page.getByRole('tab', { name: 'Semana', exact: true }).click();

  await page.getByRole('button', { name: /Mostrar/ }).click();
  const mostrar = page.getByRole('dialog');
  await expect(mostrar.getByRole('heading', { name: 'Qué mostrar' })).toBeVisible();
  await expect(mostrar.getByText('Actividades')).toBeInViewport();
  await shot(page, 'm-390-mostrar');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Mostrar/ })).toBeFocused();

  await expect(page.getByText('Los días anteriores al inicio de tu rutina no tienen planificación guardada.')).toBeVisible();

  await page.getByRole('button', { name: /Mostrar/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tres días' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await shot(page, 'm-390-tres-dias');
  await page.getByRole('tab', { name: 'Semana', exact: true }).click();
  await page.getByRole('button', { name: /Viernes 25 de diciembre, ver detalle/ }).click();

  await page.getByRole('region', { name: 'Viernes' }).getByRole('button', { name: /Trabajo, 09:00/ }).click();
  const conflict = page.getByRole('dialog');
  await expect(conflict.getByText('La rutina habitual sigue igual.')).toBeVisible();
  await conflict.getByRole('button', { name: '18:00', exact: true }).click();
  await expect(conflict.getByText('Coincide con Descanso de 23:00 a 02:00.')).toBeVisible();
  await shot(page, 'm-390-editor-coincidencia');
  await conflict.getByRole('button', { name: 'Cancelar' }).click();
  await expect(conflict).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Viernes' }).getByRole('button', { name: /Trabajo, 09:00/ })).toBeVisible();

  await page.getByRole('tab', { name: 'Rutina habitual' }).click();
  await expect(page.getByRole('heading', { name: 'Rutina habitual' })).toBeVisible();
  await expect(page.getByText('Lo que se repite cada semana.')).toBeVisible();
  await expect(page.getByText('con horario fijo', { exact: true })).toBeVisible();
  await shot(page, 'm-390-rutina-habitual');
  await page.getByRole('tab', { name: 'Calendario' }).click();

  await page.getByRole('button', { name: 'Añadir', exact: true }).click();
  const add = page.getByRole('dialog');
  await expect(add.getByRole('button', { name: 'Programar una sesión' })).toBeInViewport();
  await expect(add.getByRole('button', { name: 'Añadir a mi rutina' })).toBeInViewport();
  await shot(page, 'm-390-anadir');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: /Caminar/ }).first().click();
  const choices = page.getByRole('dialog');
  await choices.getByRole('button', { name: /Sesión 1/ }).click();
  const session = page.getByRole('dialog');
  await session.getByRole('button', { name: 'Elegir hora' }).click();
  await session.getByRole('button', { name: '07:00', exact: true }).click();
  await expect(session.getByText('Sin coincidencias registradas')).toBeVisible();
  await shot(page, 'm-390-editor');
  await shot(page, 'm-390-programar-sesion');
  await session.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(session).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Caminar, 07:00/ })).toBeVisible();
  await shot(page, 'm-390-semana-editada');

  await page.reload();
  await page.getByRole('button', { name: /Viernes 25 de diciembre, ver detalle/ }).click();
  await expect(page.getByRole('button', { name: /Caminar, 07:00/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Trabajo, 09:00/ })).toBeVisible();
  const afterEdit = await routineSignature(page);
  expect(afterEdit).toEqual(before);

  await page.getByRole('button', { name: 'Semana siguiente' }).first().click();
  await expect(page.getByRole('button', { name: /Caminar, 07:00/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Trabajo, 09:00/ }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Semana anterior' }).first().click();
  await page.getByRole('button', { name: /Viernes 25 de diciembre, ver detalle/ }).click();
  await expect(page.getByRole('button', { name: /Caminar, 07:00/ })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 700 });
  await shot(page, 'm-320-semana');
  await page.setViewportSize({ width: 1280, height: 800 });
  await shot(page, 'd-1280-semana');
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, 'd-1440-semana');
});
