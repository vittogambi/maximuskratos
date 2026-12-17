import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const DIR = 'artifacts/evidence/phase-experiencia-v21/shots';
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];

test.describe.configure({ timeout: 180_000 });

async function shot(page: Page, name: string) {
  mkdirSync(DIR, { recursive: true });
  await page.screenshot({ path: `${DIR}/${name}.png`, animations: 'disabled' });
}

async function overflow(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const nodes = Array.from(document.querySelectorAll('body *'))
      .filter((node) => {
        const el = node as HTMLElement;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
      })
      .slice(0, 6)
      .map((node) => {
        const el = node as HTMLElement;
        return `${el.tagName}.${String(el.className).slice(0, 60)} ${el.scrollWidth}>${el.clientWidth}`;
      });
    return { gap: root.scrollWidth - root.clientWidth, nodes };
  });
}

test('domingo no muestra el trabajo y el gimnasio pasa de flexible a horario', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-13`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Tu semana empieza aquí.' })).toBeVisible();
  await expect(page.locator('[data-today="2026-12-13"]')).toBeVisible();
  await expect(page.locator('[data-activity="Trabajar"]')).toHaveCount(0);
  await expect(page.locator('[data-activity="Dormir"]').first()).toBeVisible();
  await expect(page.locator('[data-activity="Clase de piano"]')).toBeVisible();
  const home = await overflow(page);
  expect(home.gap, home.nodes.join(' | ')).toBeLessThanOrEqual(1);
  await shot(page, '17-inicio-domingo-390');

  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await expect(page.locator('[data-phase="prepared"]')).toBeVisible();
  await page.getByRole('link', { name: 'Semana' }).click();
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await page.getByRole('button', { name: 'Elegir hora' }).click();
  await expect(page.getByText('102 h', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('13 h', { exact: true }).first()).toBeVisible();
  await shot(page, '20-editor-gimnasio-390');
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(page.locator('[data-phase="modified"]')).toBeVisible();
  await expect(page.locator('[data-minutes="6120"]').first()).toBeVisible();
  await shot(page, '19-semana-lunes-390');
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, 'semana-desktop-1440');
});

test('lunes muestra el trabajo y el fin de semana no', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-07`, { waitUntil: 'load' });
  await expect(page.locator('[data-activity="Trabajar"]')).toBeVisible();
  await shot(page, '17-inicio-lunes-390');
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-12`, { waitUntil: 'load' });
  await expect(page.locator('[data-activity="Trabajar"]')).toHaveCount(0);
  await shot(page, '17-inicio-sabado-390');
});

test('bienvenida, descanso y anchos sin desborde horizontal', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
  await expect(page.getByText('Tu punto de partida')).toBeVisible();
  const welcome = await overflow(page);
  expect(welcome.gap, welcome.nodes.join(' | ')).toBeLessThanOrEqual(1);
  await shot(page, '01-bienvenida-390');
  await page.getByRole('button', { name: 'Construir mi semana' }).click();
  await expect(page.getByRole('heading', { name: /Cómo sueles dormir/ })).toBeVisible();
  await expect(page.getByText('Tu semana tiene 168 horas.')).toBeVisible();
  await shot(page, '03-descanso-390');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Añadir otro horario de descanso' }).click();
  await expect(page.getByText('Sin configurar')).toBeVisible();
  await shot(page, '06-sueno-vacio-390');

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
    await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-13`, { waitUntil: 'load' });
    const measured = await overflow(page);
    expect(measured.gap, `${width} ${measured.nodes.join(' | ')}`).toBeLessThanOrEqual(1);
    await shot(page, `inicio-${width}`);
    if (width === 1440) await shot(page, 'inicio-desktop-1440');
  }
});

test('arma el pdf visual con las capturas de esta corrida', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'El PDF se imprime en Chromium');
  const pages = [
    ['01-bienvenida-390', 'Bienvenida'],
    ['03-descanso-390', 'Descanso'],
    ['06-sueno-vacio-390', 'Segundo patrón vacío'],
    ['17-inicio-domingo-390', 'Inicio en domingo'],
    ['17-inicio-lunes-390', 'Inicio en lunes'],
    ['20-editor-gimnasio-390', 'Editor de sesión'],
    ['19-semana-lunes-390', 'Semana después de asignar'],
    ['inicio-1440', 'Inicio en escritorio'],
  ];
  const body = pages
    .map(([file, title]) => `<section><h2>${title}</h2><img src="shots/${file}.png" alt="${title}" /></section>`)
    .join('');
  mkdirSync('artifacts/evidence/phase-experiencia-v21', { recursive: true });
  writeFileSync(
    'artifacts/evidence/phase-experiencia-v21/laminas.html',
    `<!doctype html><meta charset="utf-8"><title>MK V2.1</title><style>body{margin:0;background:#0c0d10;color:#f3f1ed;font:16px sans-serif}section{break-after:page;padding:24px}img{width:100%;height:auto}h1,h2{font-weight:560}</style><h1>Experiencia V2.1</h1><p>Mismos datos de la rutina V2. No es aceptación humana ni integración.</p>${body}`,
  );
  await page.goto(`file://${process.cwd()}/phase-experiencia-v21/laminas.html`);
  await page.pdf({ path: 'artifacts/evidence/phase-experiencia-v21/MK_V21_VISUAL.pdf', format: 'A4', printBackground: true });
});
