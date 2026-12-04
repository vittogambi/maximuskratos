import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = 'tmp/mk-phase5.2';
mkdirSync(`${OUT}/shots`, { recursive: true });

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(90_000);

test('closed plan, memory and week expose the remaining states', async ({ page }) => {
  const life = JSON.parse(readFileSync(`${OUT}/plan-lifecycle.json`, 'utf8')) as { email: string; planId: string };
  const report: Record<string, unknown> = {};
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async (email) => {
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password: 'Phase52Audit2026' }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`login ${res.status}: ${text}`);
    const data = JSON.parse(text) as { accessToken: string };
    localStorage.setItem('mk_access_token', data.accessToken);
    sessionStorage.setItem('mk_access_token', data.accessToken);
  }, life.email);

  await page.goto(`/planes/${life.planId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Cerrado', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar resultado' })).toHaveCount(0);
  await expect(page.getByText('El bloque de la mañana queda hecho tres veces.')).toBeVisible();
  await page.screenshot({ path: `${OUT}/shots/plan-cerrado-390.png`, fullPage: true });
  const planAxe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  report.planAxe = planAxe.violations.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }));

  await page.getByRole('link', { name: 'Ver historial' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/memoria/);
  await expect(page.getByText('Tercera dirección, la que sigue vigente.')).toBeVisible();
  await expect(page.getByText('15 de septiembre de 2026')).toBeVisible();
  await expect(page.getByText('15 de octubre de 2026')).toBeVisible();
  await expect(page.getByText('Lo cerraste', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${OUT}/shots/memoria-390.png`, fullPage: true });
  const memoryAxe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  report.memoryAxe = memoryAxe.violations.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${OUT}/shots/memoria-1280.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/panel', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Marcar como hecha' })).toHaveCount(0);
  report.closedPlanLeavesNoOccasion = true;

  await page.goto('/semana', { waitUntil: 'domcontentloaded' });
  report.organizationEntry = await page.getByRole('link', { name: /organización/i }).count();
  report.organizationReviewVisible = await page.getByRole('link', { name: /Revisar organización/ }).count();

  writeFileSync(`${OUT}/states.json`, JSON.stringify(report, null, 2));
});
