import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const DIR = 'artifacts/evidence/phase-experiencia-reset/shots';

test.use({ video: 'on', viewport: { width: 390, height: 844 } });
test.describe.configure({ timeout: 180_000 });

test('prototype walks welcome through home and week', async ({ page }) => {
  mkdirSync(DIR, { recursive: true });
  const pause = () => page.waitForTimeout(900);
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await pause();
  await expect(page.getByRole('heading', { name: 'Gobierna tu vida. Construye con propósito.' })).toBeVisible();
  await page.screenshot({ path: `${DIR}/01-welcome-390.png` });
  await page.getByRole('button', { name: 'Construir mi semana' }).click();
  await pause();
  await page.screenshot({ path: `${DIR}/02-168-390.png` });
  await page.getByRole('button', { name: 'Empezar con mi descanso' }).click();
  await pause();
  await page.screenshot({ path: `${DIR}/03-sleep-mode-390.png` });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: '¿A qué hora sueles dormir?' })).toBeVisible();
  await page.screenshot({ path: `${DIR}/04-sleep-clock-390.png` });
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await pause();
  await page.getByRole('button', { name: 'Trabajar' }).click();
  await page.getByRole('button', { name: 'Gimnasio' }).click();
  await page.screenshot({ path: `${DIR}/05-pick-390.png` });
  const tiles = await page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((node) => /Trabajar|Estudios|Gimnasio/.test(node.textContent ?? ''))
      .map((node) => {
        const style = getComputedStyle(node);
        return {
          text: (node.textContent ?? '').replace(/\s+/g, ' ').trim(),
          pressed: node.getAttribute('aria-pressed'),
          radius: style.borderRadius,
          height: style.height,
          display: style.display,
          columns: style.gridTemplateColumns,
        };
      }),
  );
  writeFileSync(`${DIR}/tiles.json`, JSON.stringify(tiles, null, 2));
  await page.getByRole('button', { name: /Continuar con 2 actividades/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.screenshot({ path: `${DIR}/06-work-390.png` });
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await expect(page.getByRole('heading', { name: /gimnasio/i })).toBeVisible();
  await page.screenshot({ path: `${DIR}/07-gym-390.png` });
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await expect(page.getByRole('heading', { name: /semana|variable/ })).toBeVisible();
  await page.screenshot({ path: `${DIR}/08-map-390.png` });
  await page.getByRole('button', { name: 'Descubrir cómo utilizo mi tiempo' }).click();
  await page.screenshot({ path: `${DIR}/09-insight-390.png` });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.screenshot({ path: `${DIR}/10-done-390.png` });
  await page.getByRole('button', { name: 'Empezar a utilizar MK' }).click();
  await page.screenshot({ path: `${DIR}/11-home-390.png` });
  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await page.getByRole('button', { name: 'Semana' }).click();
  await page.screenshot({ path: `${DIR}/12-agenda-390.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Inicio' }).click();
  await page.screenshot({ path: `${DIR}/13-home-1280.png` });
});
