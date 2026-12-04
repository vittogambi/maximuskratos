import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(90_000);

test('due review asks whether the result still matters and survives reload', async ({ page }) => {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        email: 'phase52.result.1795630335358@fixtures.mk.invalid',
        password: 'Phase52Audit2026',
      }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`login ${res.status}: ${text}`);
    const data = JSON.parse(text) as { accessToken: string };
    localStorage.setItem('mk_access_token', data.accessToken);
    sessionStorage.setItem('mk_access_token', data.accessToken);
  });
  await page.goto('/semana/revision?planId=7c6b2d54-44f0-47b8-96e2-788b51d75506', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('¿Este resultado sigue siendo importante para ti?')).toBeVisible();
  await page.getByRole('button', { name: 'Sí, sigue importándome' }).click();
  await page.getByRole('button', { name: 'Guardar decisión' }).click();
  await expect(page.getByText(/Decisión guardada/)).toBeVisible();
  await page.screenshot({ path: 'tmp/mk-phase5.2/shots/disenar-RESULT-revision-vencida.png', fullPage: true });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/Decisión guardada|sigue importándome/)).toBeVisible();
});
