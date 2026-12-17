import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const DIR = 'artifacts/evidence/phase-experiencia-reset/v2';

test.use({ video: 'on', viewport: { width: 390, height: 844 } });
test.describe.configure({ timeout: 420_000 });

async function shot(page: Page, name: string) {
  mkdirSync(DIR, { recursive: true });
  await page.screenshot({ path: `${DIR}/${name}.png`, animations: 'disabled' });
  await page.waitForTimeout(700);
}

test('v2 scenes, modality defaults and responsive widths', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
  await shot(page, '01-bienvenida-390');

  await page.getByRole('button', { name: 'Construir mi semana' }).click();
  await shot(page, '02-168-390');
  await page.getByRole('button', { name: 'Empezar con mi descanso' }).click();
  await shot(page, '03-descanso-modalidad-390');

  await page.getByRole('button', { name: /Mi horario cambia/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: /Cuánto tiempo sueles dormir/ })).toBeVisible();
  await shot(page, '05-sueno-flexible-390');
  await page.getByRole('button', { name: 'Atrás' }).click();

  await page.getByRole('button', { name: /horario parecido/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: /A qué hora sueles dormir/ })).toBeVisible();
  await shot(page, '04-sueno-fijo-390');
  await page.getByRole('button', { name: 'Añadir otro horario de descanso' }).click();
  await shot(page, '06-sueno-patrones-390');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click({ force: true, timeout: 10_000 });

  await shot(page, '07-seleccion-sin-elegir-390');
  await page.getByRole('button', { name: 'Trabajar' }).click();
  await shot(page, '07-seleccion-trabajo-elegido-390');
  await page.getByLabel('Buscar o crear otra actividad').fill('Clase de piano');
  await page.getByLabel('Buscar o crear otra actividad').press('Enter');
  await shot(page, '08-busqueda-personalizada-390');
  for (const name of ['Gimnasio', 'Alimentarme', 'Trasladarme']) {
    await page.getByRole('button', { name }).click();
  }
  await page.getByRole('button', { name: /Continuar con/ }).click();

  await expect(page.getByRole('heading', { name: /horario de trabajo/ })).toBeVisible();
  await shot(page, '09-trabajo-modalidad-390');
  const flexible = page.getByRole('button', { name: /completamente flexible/ });
  await flexible.click();
  await expect(page.getByLabel('Horas en toda la semana')).toHaveValue('');
  await page.getByRole('button', { name: 'Cambiar la forma de indicarlo' }).click();
  await page.getByRole('button', { name: /días y horarios habituales/ }).click();
  await expect(page.getByLabel('Empiezo a las')).toHaveValue('');
  await shot(page, '09-trabajo-horario-vacio-390');
  await page.getByRole('button', { name: 'Lunes' }).click();
  await page.getByRole('button', { name: 'Martes' }).click();
  await page.getByRole('button', { name: 'Miércoles' }).click();
  await page.getByRole('button', { name: 'Jueves' }).click();
  await page.getByRole('button', { name: 'Viernes' }).click();
  await page.getByLabel('Empiezo a las').selectOption('09:00');
  await page.getByLabel('Termino a las').selectOption('18:00');
  await shot(page, '09-trabajo-horario-390');
  await expect(page.getByText('45 h por semana')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click({ force: true, timeout: 10_000 });

  await page.getByRole('button', { name: '5 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click({ force: true, timeout: 10_000 });

  await expect(page.getByRole('heading', { name: /gimnasio/ })).toBeVisible();
  await shot(page, '11-gimnasio-390');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click({ force: true, timeout: 10_000 });

  await expect(page.getByRole('heading', { name: /comidas/ })).toBeVisible();
  await page.getByRole('button', { name: '1 h', exact: true }).click();
  await page.getByRole('button', { name: 'Lunes' }).click();
  await shot(page, '10-comidas-390');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click({ force: true, timeout: 10_000 });

  await expect(page.getByRole('heading', { name: /traslados/ })).toBeVisible();
  await page.getByRole('button', { name: /completamente flexible/ }).click();
  await expect(page.getByLabel('Horas en toda la semana')).toHaveValue('');
  await shot(page, '12-traslados-vacio-390');
  await page.getByLabel('Horas en toda la semana').fill('5');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click({ force: true, timeout: 10_000 });

  await expect(page.getByRole('heading', { name: /organiza tu semana|rutina es variable/ })).toBeVisible();
  await shot(page, '13-mapa-390');
  await page.getByRole('button', { name: 'Descubrir cómo utilizo mi tiempo' }).click();
  await shot(page, '14-analisis-390');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina.' })).toBeVisible();
  await shot(page, '15-revision-390');
  await page.getByRole('button', { name: 'Confirmar esta rutina' }).click();
  await shot(page, '16-final-390');
  await page.getByRole('button', { name: 'Empezar a utilizar MK' }).click();
  await shot(page, '17-inicio-sin-preparar-390');
  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await shot(page, '18-inicio-preparado-390');
  await page.getByRole('button', { name: 'Semana' }).click();
  await shot(page, '19-semana-390');
  await page.getByRole('button', { name: /Gimnasio/ }).click();
  await shot(page, '20-editor-390');

  for (const width of [320, 360, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
    await shot(page, `semana-${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Inicio' }).click();
  await shot(page, 'inicio-1440');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await shot(page, 'bienvenida-retorno-390');
});
