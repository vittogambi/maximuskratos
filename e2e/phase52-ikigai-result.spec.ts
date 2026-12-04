import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'tmp/mk-phase5.2';
mkdirSync(`${OUT}/shots`, { recursive: true });

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(240_000);

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${OUT}/shots/${name}.png`, fullPage: true });
}

async function startFresh(page: Page) {
  await page.goto('/ikigai/empezar', { waitUntil: 'networkidle' });
  const anew = page.getByRole('button', { name: 'Empezar de nuevo' });
  const start = page.getByRole('button', { name: 'Empezar', exact: true });
  const button = (await anew.isVisible().catch(() => false)) ? anew : start;
  await button.click();
  await page.waitForURL(/\/ikigai\/s\/[0-9a-f-]+/i, { timeout: 20_000 });
}

async function addItem(page: Page, value: string) {
  await page.locator('#ik-piece-in').fill(value);
  await page.getByRole('button', { name: 'Añadir al círculo' }).click();
}

async function nextLens(page: Page) {
  await page.locator('#ik-next').click();
}

test('IKIGAI reaches the result and keeps it after reload', async ({ page }) => {
  const report: Record<string, unknown> = {
    reachedResult: false,
    resultSurvivedReload: false,
    keyboardToggle: false,
    resultPath: null,
    axeViolations: null,
  };
  try {
    await startFresh(page);
    await expect(page.locator('#ik-next')).toBeDisabled();
    await addItem(page, 'enseñar cosas que ya aprendí');
    await addItem(page, 'ordenar sistemas complicados');
    await nextLens(page);
    await addItem(page, 'explicar temas difíciles de forma simple');
    await addItem(page, 'organizar equipos pequeños');
    await nextLens(page);
    await addItem(page, 'personas que están empezando y se sienten perdidas');
    await nextLens(page);
    await addItem(page, 'capacitación');
    await addItem(page, 'consultoría');
    await nextLens(page);

    await expect(page.getByRole('heading', { name: 'Conecta tus ideas' })).toBeVisible();
    const idea = page.getByRole('button', { name: 'enseñar cosas que ya aprendí', exact: true });
    await idea.focus();
    await page.keyboard.press('Enter');
    await expect(idea).toHaveAttribute('aria-pressed', 'true');
    report.keyboardToggle = true;
    for (const name of [
      'explicar temas difíciles de forma simple',
      'personas que están empezando y se sienten perdidas',
      'capacitación',
    ]) {
      await page.getByRole('button', { name, exact: true }).click();
    }
    const shape = page.getByRole('button', { name: 'Darles forma' });
    if (await shape.isVisible().catch(() => false)) await shape.click();
    await page.locator('#hyp-text').fill(
      'Ayudar a personas que están empezando a dominar herramientas complejas mediante formación práctica.',
    );
    await page.getByRole('button', { name: 'Guardar posibilidad', exact: true }).click();
    await page.getByRole('button', { name: 'Explorar esta posibilidad' }).click();
    await expect(page.getByText('La dirección que estás contrastando')).toBeVisible();
    for (let i = 0; i < 6; i += 1) {
      await page.getByRole('radio', { name: 'De acuerdo', exact: true }).click();
      await page.getByRole('button', { name: i === 5 ? 'Guardar mi mapa' : 'Continuar' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Esto es lo que construiste.' })).toBeVisible();
    await expect(page).toHaveURL(/\/resultado$/);
    report.reachedResult = true;
    report.resultPath = new URL(page.url()).pathname;
    await shot(page, 'ikigai-resultado-390');
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    report.axeViolations = axe.violations.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }));
    await page.setViewportSize({ width: 1280, height: 800 });
    await shot(page, 'ikigai-resultado-1280');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Esto es lo que construiste.' })).toBeVisible();
    await expect(page).toHaveURL(/\/resultado$/);
    report.resultSurvivedReload = true;
    await page.goto('/ikigai/empezar');
    await page.getByRole('button', { name: 'Ver mi mapa' }).click();
    await expect(page).toHaveURL(/\/resultado$/);
    await expect(page.getByRole('heading', { name: 'Esto es lo que construiste.' })).toBeVisible();
  } finally {
    writeFileSync(`${OUT}/ikigai-result.json`, JSON.stringify(report, null, 2));
  }
  expect(report.reachedResult).toBe(true);
  expect(report.resultSurvivedReload).toBe(true);
});
