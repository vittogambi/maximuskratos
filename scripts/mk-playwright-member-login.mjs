/**
 * Sesión de miembro vía UI (mismo contrato que e2e: Entrar + formulario real).
 * Dispara setAccessToken en la app; no inyecta tokens.
 */
import { chromium } from 'playwright';

const DEFAULT_PASS = 'SimMentalidad2026';

/**
 * @param {import('playwright').Page} page
 * @param {{ email: string, password?: string, baseUrl: string }} opts
 */
export async function loginMemberViaUi(page, { email, password = DEFAULT_PASS, baseUrl }) {
  await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  const loginPath = await page.evaluate(() => location.pathname);
  const title = await page.title();
  const form = page.locator('form.auth-form');
  await form.waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForTimeout(800);
  const emailInput = page.locator('input[type="email"]');
  const passwordInput = page.locator('input[autocomplete="current-password"]');
  if (!(await emailInput.isVisible())) {
    const bodyText = await page.locator('body').innerText().catch(() => '');
    throw new Error(
      `login UI not ready path=${loginPath} title=${title} snippet=${bodyText.slice(0, 200)}`,
    );
  }
  await emailInput.fill(email);
  await passwordInput.fill(password);
  await form.evaluate((node) => {
    if (node instanceof HTMLFormElement) node.requestSubmit();
  });
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 60_000, waitUntil: 'commit' });
  const pathAfter = await page.evaluate(() => location.pathname);
  if (pathAfter.startsWith('/login')) {
    const stillOnForm = await form.isVisible();
    const bodyText = await page.locator('body').innerText().catch(() => '');
    throw new Error(`login failed path=${pathAfter} formVisible=${stillOnForm} snippet=${bodyText.slice(0, 240)}`);
  }
}

/**
 * @param {import('playwright').Browser} browser
 */
export async function newMemberCaptureContext(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  return { context, page };
}
