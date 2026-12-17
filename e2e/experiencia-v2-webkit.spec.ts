import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';

test.use({ browserName: 'webkit', viewport: { width: 390, height: 844 } });

test('webkit renders the prototype welcome and sleep choice', async ({ page }) => {
  mkdirSync('artifacts/evidence/phase-experiencia-reset/v2', { recursive: true });
  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
  await page.screenshot({ path: 'artifacts/evidence/phase-experiencia-reset/v2/webkit-bienvenida-390.png' });
  await page.getByRole('button', { name: 'Construir mi semana' }).click();
  await page.getByRole('button', { name: 'Empezar con mi descanso' }).click();
  await expect(page.getByRole('button', { name: /horario parecido/ })).toBeVisible();
  await page.screenshot({ path: 'artifacts/evidence/phase-experiencia-reset/v2/webkit-descanso-390.png' });
});
