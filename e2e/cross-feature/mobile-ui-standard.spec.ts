import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Member UI on mobile: Inicio, Semana and Diseñar.
 * Runs on the audit stack: `MK_BROWSER_WEB=http://127.0.0.1:3010 npx playwright test e2e/mobile-ui-standard.spec.ts`.
 * Inicio and Semana use the seeded account from PRODUCTO_VIABLE.md §13. Diseñar registers a fresh account
 * through the API (data preparation only) and creates the draft through the UI.
 */
const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const audit = /@?(127\.0\.0\.1|localhost):(3010|3020|3030|3040|3050|3060|3099)/.test(BASE);
test.skip(!audit, 'Set MK_BROWSER_WEB to the audit web (127.0.0.1:3010) or an isolated production artifact (127.0.0.1:3020 or 3030).');

const PASSWORD = 'Recorrido2026';
const MOBILE = [320, 390] as const;

const FOUNDATION_PAYLOAD = {
  step: 5,
  view: 'week',
  focusDay: 1,
  skippedGroups: ['relations'],
  overloadAccepted: false,
  activities: [
    { id: 'sleep', catalogKey: 'sleep', name: 'Dormir', typeKey: 'sleep', reviewGroup: 'rest', placement: 'fixed', role: 'rest', commitment: 'NON_NEGOTIABLE', tracking: 'NONE', incorporation: 'INCORPORATED', exclusive: true, compatibleWith: [], territory: null, configured: true, existingActivityId: null, schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 480 } },
    { id: 'work', catalogKey: 'work', name: 'Trabajo', typeKey: 'work', reviewGroup: 'work', placement: 'fixed', role: 'life', commitment: 'REQUIRED', tracking: 'NONE', incorporation: 'INCORPORATED', exclusive: true, compatibleWith: [], territory: null, configured: true, existingActivityId: null, schedule: { kind: 'clock', ranges: [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }] } },
    { id: 'personal', catalogKey: null, name: 'Proyecto personal', typeKey: 'work', reviewGroup: 'transit_other', placement: 'flex', role: 'life', commitment: 'DESIRED', tracking: 'NONE', incorporation: 'INCORPORATED', exclusive: true, compatibleWith: [], territory: null, configured: true, existingActivityId: null, schedule: { kind: 'weekly_hours', minutes: 120 } },
  ],
  metrics: [],
};

async function confirmFoundation(page: Page) {
  const result = await page.evaluate(async (payload) => {
    const token = localStorage.getItem('mk_access_token') ?? sessionStorage.getItem('mk_access_token');
    if (!token) return 'sin token';
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const access = await fetch('/api/v1/life/foundation/access', { headers });
    if (access.ok) {
      const body = await access.json() as { allowed?: boolean };
      if (body.allowed) return 'ok';
    }
    const draft = await fetch('/api/v1/life/foundation/draft', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ expectedRevision: 0, payload }),
    });
    if (!draft.ok) return `borrador ${draft.status}: ${await draft.text()}`;
    const saved = await draft.json() as { revision?: number };
    const confirm = await fetch('/api/v1/life/foundation/confirm', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        commandKey: `mobile-ui-${Date.now()}`,
        expectedRevision: saved.revision ?? 1,
      }),
    });
    if (!confirm.ok) return `confirmar ${confirm.status}: ${await confirm.text()}`;
    return 'ok';
  }, FOUNDATION_PAYLOAD);
  expect(result, 'la cuenta queda con Fundación confirmada').toBe('ok');
}

async function loginUi(page: Page, email: string, password = PASSWORD) {
  await page.context().clearCookies();
  await page.evaluate(() => {
    localStorage.removeItem('mk_access_token');
    sessionStorage.removeItem('mk_access_token');
  });
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 30_000 });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/panel/, { timeout: 60_000, waitUntil: 'commit' });
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => {});
}

async function registerFresh(page: Page, email = `mobile.ui.${Date.now()}.${Math.round(Math.random() * 1e6)}@fixtures.mk.invalid`) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.evaluate(async ({ email: e, password }) => {
    const res = await fetch('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: e, password }),
    });
    if (!res.ok) throw new Error(`register ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { accessToken: string };
    localStorage.setItem('mk_access_token', data.accessToken);
    sessionStorage.setItem('mk_access_token', data.accessToken);
  }, { email, password: PASSWORD });
  await confirmFoundation(page);
  return email;
}

async function memberWithFoundation(page: Page) {
  const email = await registerFresh(page);
  const prepared = await page.evaluate(async (account) => {
    const token = localStorage.getItem('mk_access_token') ?? sessionStorage.getItem('mk_access_token');
    if (!token) return 'sin token';
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Santiago', weekday: 'short' }).format(new Date());
    const day = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[weekday] ?? 1;
    const direction = await fetch('/api/v1/journey/direction', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode: 'CLEAR', statement: 'Quiero escribir con más claridad.', commandKey: `mobile-dir-${account}` }),
    });
    if (!direction.ok) return `dirección ${direction.status}: ${await direction.text()}`;
    const plan = await fetch('/api/v1/journey/plans', {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Claridad de la semana', outcome: 'Quedó una frase escrita.', territory: 'MENTALIDAD', linkKind: 'EXPLORATORY' }),
    });
    if (!plan.ok) return `plan ${plan.status}: ${await plan.text()}`;
    const planBody = await plan.json() as { id: string };
    const action = await fetch(`/api/v1/journey/plans/${planBody.id}/actions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Escribir una frase', doneWhen: 'Quedó escrita.', weekday: day }),
    });
    if (!action.ok) return `acción ${action.status}: ${await action.text()}`;
    const activated = await fetch(`/api/v1/journey/plans/${planBody.id}/activate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        status: 'ACTIVE',
        confirmed: true,
        capacityMinutes: 120,
        protectNote: 'Nada que proteger por ahora.',
        commandKey: `mobile-plan-${account}`,
      }),
    });
    if (!activated.ok) return `activar ${activated.status}: ${await activated.text()}`;
    return 'ok';
  }, email);
  expect(prepared, 'el miembro de prueba no quedó listo').toBe('ok');
  return email;
}

async function expectNoHorizontalOverflow(page: Page, where: string) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const culprits = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1 && r.right > doc.clientWidth + 1;
      })
      .slice(0, 3)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
    return { scroll: doc.scrollWidth, inner: window.innerWidth, culprits };
  });
  expect(overflow.scroll, `${where}: horizontal overflow from ${overflow.culprits.join(', ')}`).toBeLessThanOrEqual(overflow.inner);
}

async function expectTouchTarget(locator: Locator, label: string) {
  const box = await locator.boundingBox();
  expect(box, `${label} has no box`).not.toBeNull();
  expect(box!.width, `${label} width`).toBeGreaterThanOrEqual(44);
  expect(box!.height, `${label} height`).toBeGreaterThanOrEqual(44);
}

/** Waits for the enter transition, then checks the whole box is on screen. */
async function expectInsideViewport(page: Page, locator: Locator, label: string) {
  await expect.poll(async () => {
    const a = await locator.boundingBox();
    await page.waitForTimeout(80);
    const b = await locator.boundingBox();
    return Boolean(a && b && a.y === b.y && a.height === b.height);
  }, { message: `${label} keeps moving` }).toBe(true);
  const box = await locator.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box, `${label} has no box`).not.toBeNull();
  expect(box!.x, `${label} left`).toBeGreaterThanOrEqual(0);
  expect(box!.y, `${label} top`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${label} right`).toBeLessThanOrEqual(viewport.width);
  expect(box!.y + box!.height, `${label} bottom`).toBeLessThanOrEqual(viewport.height);
}

/** The control is the topmost element at its own center, so no fixed bar or footer covers it. */
async function expectNotCovered(locator: Locator, label: string) {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
  const hit = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { ok: Boolean(top && (top === el || el.contains(top))), top: top ? `${top.tagName}.${String(top.className).slice(0, 60)}` : 'none' };
  });
  expect(hit.ok, `${label} is covered by ${hit.top}`).toBe(true);
}

async function expectReadableInputs(page: Page, where: string) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), textarea, select')]
      .filter((el) => el.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => `${el.tagName}#${el.id} ${getComputedStyle(el).fontSize}`),
  );
  expect(small, `${where}: inputs under 16px trigger zoom on iOS`).toEqual([]);
}

test('Inicio y Semana: la tarea de hoy se ve, el día elegido se distingue y nada queda tapado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = await memberWithFoundation(page);
  await loginUi(page, email);

  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 700 });
    if (!new URL(page.url()).pathname.startsWith('/panel')) {
      await page.goto(`${BASE}/panel`, { waitUntil: 'domcontentloaded' });
    }
    await expect(page).not.toHaveURL(/\/fundacion/);
    const home = page.locator('section[aria-label="Tu día"]');
    await expect(home).toBeVisible({ timeout: 20_000 });
    const firstAction = home.locator('a, button').first();
    await expect(firstAction).toBeVisible();
    await expectTouchTarget(firstAction, `Inicio ${width} primera acción`);
    await expect(page.getByText('Tu dirección', { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page, `/panel ${width}`);
    const tabs = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: 'Semana' }) }).last();
    for (const name of ['Inicio', 'Semana', 'Planes']) {
      await expectTouchTarget(tabs.getByRole('link', { name }), `Pestaña ${name} ${width}`);
    }
    await expectNotCovered(page.getByRole('link', { name: 'Revisar mi dirección' }), `Inicio ${width} último control`);

    await page.goto(`${BASE}/semana`, { waitUntil: 'domcontentloaded' });
    await expect(page).not.toHaveURL(/\/fundacion/);
    await page.getByRole('tab', { name: 'Día' }).click();
    const days = page.getByRole('group', { name: 'Días de la semana' });
    await expect(days).toBeVisible();
    const today = days.getByRole('button', { name: /, Hoy/ });
    await expect(today).toHaveAttribute('aria-pressed', 'true');
    await expect(today).toHaveAttribute('aria-current', 'date');
    await expectNoHorizontalOverflow(page, `/semana ${width}`);

    const other = days.getByRole('button', { name: /Fecha (pasada|futura)/ }).first();
    await other.click();
    await expect(other).toHaveAttribute('aria-pressed', 'true');
    await expect(today).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Hoy', exact: true }).click();
    await expect(today).toHaveAttribute('aria-pressed', 'true');

    const markDone = page.getByRole('button', { name: 'Marcar como hecha' });
    if (await markDone.count()) {
      await expectTouchTarget(markDone.first(), `Semana ${width} marcar`);
      await expectNotCovered(markDone.first(), `Semana ${width} marcar`);
    } else {
      await expect(days).toBeVisible();
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  for (const path of ['/panel', '/semana']) {
    await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();
    await expectNoHorizontalOverflow(page, `${path} 1280`);
  }
});

test('Diseñar: crear, pasos 1 y 2, retomar y opciones del borrador sin recortes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerFresh(page);

  await page.goto(`${BASE}/disenar`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Diseña tu plan' })).toBeVisible();
  const pickerContinue = page.getByRole('button', { name: 'Continuar' });
  await expect(pickerContinue).toBeDisabled();
  await expect(page.getByText('Selecciona el ámbito en el que quieres trabajar.')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(4);

  const mentalidad = page.getByRole('radio', { name: /Mentalidad/ });
  await mentalidad.focus();
  await page.keyboard.press('Space');
  await expect(mentalidad).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: /Finanzas/ })).toHaveAttribute('aria-checked', 'true');
  await mentalidad.click();
  await expect(mentalidad).toHaveAttribute('aria-checked', 'true');
  await expectNoHorizontalOverflow(page, '/disenar selector');
  await pickerContinue.click();
  await page.waitForURL(/territorio=MENTALIDAD/);

  const stepOneContinue = page.getByRole('button', { name: 'Continuar' });
  await expect(stepOneContinue).toBeDisabled();
  await expect(page.getByText('Describe el cambio que quieres lograr para continuar.')).toBeVisible();
  const change = page.getByLabel('El cambio que buscas');
  const longChange = 'Dejar de revisar el correo del trabajo durante la cena familiar de los días de semana';
  await change.fill(longChange);
  await expectReadableInputs(page, 'paso 1');
  await expectTouchTarget(page.getByRole('button', { name: 'Guardar y salir' }), 'Guardar y salir');
  await expectNotCovered(stepOneContinue, 'Continuar paso 1');
  await stepOneContinue.click();
  await page.waitForURL(/\/disenar\/[^/?]+\?paso=2/);
  const draftUrl = new URL(page.url());

  const result = page.getByRole('radio', { name: /Quiero lograr algo concreto/ });
  const explore = page.getByRole('radio', { name: /Quiero probar algo y aprender/ });
  await expect(page.getByText('Elige cómo quieres avanzar.')).toBeVisible();
  await result.click();
  await expect(page.getByLabel('¿Qué sería distinto al terminar?')).toBeVisible();
  await explore.click();
  await expect(explore).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('¿Qué quieres explorar?')).toBeVisible();
  await expect(page.getByLabel('¿Qué sería distinto al terminar?')).toHaveCount(0);
  await result.click();
  await expectReadableInputs(page, 'paso 2');
  await expectNoHorizontalOverflow(page, '/disenar paso 2');
  const back = page.getByRole('button', { name: 'Volver' });
  await expectTouchTarget(back, 'Volver');
  await back.click();
  const leave = page.getByRole('button', { name: 'Salir sin guardar' });
  if (await leave.isVisible().catch(() => false)) await leave.click();
  await expect(page).toHaveURL(/paso=1/);
  await expect(page.getByLabel('El cambio que buscas')).toHaveValue(longChange);

  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(`${BASE}/disenar?elegir=1`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Tu borrador' })).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(3);
    await expect(page.getByRole('radio', { name: /Mentalidad/ })).toHaveCount(0);
    await expectNoHorizontalOverflow(page, `/disenar con borrador ${width}`);
    await expectNotCovered(page.getByRole('button', { name: 'Continuar' }), `Continuar del selector ${width}`);

    const resume = page.getByRole('link', { name: /^Continuar diseño, .*Mentalidad$/ });
    const trigger = page.getByRole('button', { name: /^Opciones del borrador / });
    await expect(resume).toBeVisible();
    await expectTouchTarget(trigger, `Opciones ${width}`);
    const resumeBox = (await resume.boundingBox())!;
    const triggerBox = (await trigger.boundingBox())!;
    expect(resumeBox.x + resumeBox.width, 'retomar y opciones no se solapan').toBeLessThanOrEqual(triggerBox.x + 1);

    await trigger.click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expectInsideViewport(page, menu, `menú ${width}`);
    await expectNotCovered(page.getByRole('menuitem', { name: 'Eliminar borrador' }), `ítem del menú ${width}`);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await page.getByRole('menuitem', { name: 'Eliminar borrador' }).click();
    const sheet = page.getByRole('dialog', { name: /¿Eliminar el borrador/ });
    await expect(sheet).toBeVisible();
    await expectInsideViewport(page, sheet, `hoja ${width}`);
    await expectTouchTarget(sheet.getByRole('button', { name: 'Cancelar' }), 'Cancelar');
    await sheet.getByRole('button', { name: 'Cancelar' }).click();
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(resume).toBeVisible();
  }

  await page.getByRole('link', { name: /^Continuar diseño, / }).click();
  await page.waitForURL((url) => url.pathname === draftUrl.pathname && /paso=\d/.test(url.search));
  await page.goto(`${BASE}${draftUrl.pathname}?paso=1&territorio=MENTALIDAD`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByLabel('El cambio que buscas')).toHaveValue(longChange);
});

test('Diseñar: menú y hoja con estilo de MK', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Las referencias visuales son de Chromium.');
  await page.setViewportSize({ width: 390, height: 844 });
  await registerFresh(page);
  await page.goto(`${BASE}/disenar?territorio=FINANZAS`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill('Apartar antes de gastar');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=2/);
  await page.goto(`${BASE}/disenar?elegir=1`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Tu borrador' })).toBeVisible();
  await page.getByRole('button', { name: /^Opciones del borrador / }).click();
  await expect(page.getByRole('menu')).toHaveScreenshot('draft-menu.png', { animations: 'disabled' });
  await page.getByRole('menuitem', { name: 'Eliminar borrador' }).click();
  await expect(page.getByRole('dialog')).toHaveScreenshot('draft-delete-sheet.png', { animations: 'disabled' });
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
});

/*
 * Route sweep. Every public, questionnaire, IKIGAI and member screen at 320 and 390 px:
 * no horizontal overflow, targets of 44 px, inputs of 16 px and no fixed bar over the last control.
 * Exceptions follow WCAG 2.5.8 and DESIGN.md: a link inside a sentence, and the seven Semana days at 320 px
 * (equal width, 44 px tall, narrower than 44 px by design). The compact week map uses the same limit under 375 px:
 * seven columns plus the hour rail cannot reach 44 px inside the page gutter without overflowing or overlapping.
 */
type Issue = string;

async function auditScreen(page: Page, label: string): Promise<Issue[]> {
  await page.waitForLoadState('networkidle', { timeout: 4_000 }).catch(() => {});
  await page.waitForTimeout(350);
  return page.evaluate((where) => {
    const issues: string[] = [];
    const doc = document.documentElement;
    const name = (el: Element) => {
      const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return `${el.tagName.toLowerCase()} «${text}»`;
    };
    if (doc.scrollWidth > window.innerWidth) {
      const culprit = [...document.querySelectorAll<HTMLElement>('body *')].find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.right > doc.clientWidth + 1;
      });
      issues.push(`${where}: overflow ${doc.scrollWidth}>${window.innerWidth} by ${culprit ? `${culprit.tagName}.${String(culprit.className).slice(0, 50)}` : '?'}`);
    }
    const visible = (el: Element) => {
      const closedDetails = el.closest('details:not([open])');
      if (closedDetails && !el.closest('summary')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      if (el.closest('[aria-hidden="true"], [inert], [hidden]')) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0;
    };
    const fixedAncestor = (el: Element) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        const pos = getComputedStyle(node).position;
        if (pos === 'fixed' || pos === 'sticky') return true;
      }
      return false;
    };
    const controls = [...document.querySelectorAll<HTMLElement>(
      'button, a[href], [role="button"], [role="radio"], [role="checkbox"], [role="tab"], [role="menuitem"], [role="switch"], summary, select, textarea, input:not([type="hidden"])',
    )].filter(visible);
    for (const el of controls) {
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') {
        const block = el.parentElement?.closest('p, li, dd, small, figcaption, span');
        if (block && (block.textContent ?? '').trim().length > (el.textContent ?? '').trim().length + 2) continue;
      }
      const narrowDayStrip = el.closest('[role="group"][aria-label="Días de la semana"]') && window.innerWidth < 360;
      const narrowWeekMap = el.closest('[data-testid="mobile-week-map"]') && window.innerWidth < 375;
      if (narrowDayStrip || narrowWeekMap) {
        if (el.getBoundingClientRect().height < 44) issues.push(`${where}: day ${name(el)} height ${Math.round(el.getBoundingClientRect().height)}`);
        continue;
      }
      if (el.matches('input, textarea, select') && parseFloat(getComputedStyle(el).fontSize) < 16) {
        issues.push(`${where}: input ${name(el)}#${el.id} font ${getComputedStyle(el).fontSize}`);
      }
      if ((el as HTMLInputElement).type === 'radio' || (el as HTMLInputElement).type === 'checkbox') continue;
      const r = el.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) issues.push(`${where}: target ${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    const flow = controls.filter((el) => !fixedAncestor(el));
    const last = flow[flow.length - 1];
    if (last) {
      last.scrollIntoView({ block: 'end', behavior: 'instant' });
      const r = last.getBoundingClientRect();
      const top = document.elementFromPoint(Math.min(r.left + r.width / 2, window.innerWidth - 1), Math.min(r.top + r.height / 2, window.innerHeight - 1));
      if (!top || !(top === last || last.contains(top) || top.contains(last))) {
        issues.push(`${where}: last control ${name(last)} covered by ${top ? `${top.tagName}.${String(top.className).slice(0, 50)}` : 'nothing'}`);
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    return issues;
  }, label);
}

async function sweep(page: Page, paths: string[], prefix: string) {
  const found: Issue[] = [];
  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 720 });
    for (const path of paths) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' }).catch(async () => {
        await page.waitForTimeout(300);
        await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
      });
      await page.locator('main, .dk-shell, .ik-app, .auth-shell').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
      found.push(...(await auditScreen(page, `${prefix} ${width} ${path}`)));
    }
  }
  return found;
}

const PUBLIC_ROUTES = ['/', '/sistema', '/manifiesto', '/marco-central', '/precios', '/eventos', '/contacto', '/ikigai', '/privacidad', '/terminos', '/login', '/register', '/forgot-password', '/reset-password'];

test('Barrido público y acceso', async ({ page }) => {
  const issues = await sweep(page, PUBLIC_ROUTES, 'public');
  expect(issues, issues.join('\n')).toEqual([]);
});

test('Barrido de miembros', async ({ page }) => {
  test.setTimeout(360_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const email = await memberWithFoundation(page);
  await loginUi(page, email);
  const planId = await page.evaluate(async () => {
    const token = localStorage.getItem('mk_access_token') ?? sessionStorage.getItem('mk_access_token');
    const res = await fetch('/api/v1/journey/plans', { headers: { Authorization: `Bearer ${token}` } });
    const rows = (await res.json()) as Array<{ id: string; stage?: string; status?: string }>;
    return rows.find((row) => row.stage === 'ACTIVE' || row.status === 'ACTIVE')?.id ?? rows[0]?.id ?? '';
  });
  expect(planId, 'tracking fixture has a plan').not.toBe('');
  const routes = [
    '/panel', '/semana', '/semana/organizar', '/semana/organizacion', '/semana/ajustar', '/semana/revision',
    '/disenar', '/planes', `/planes/${planId}`, `/planes/${planId}/logro`, `/planes/${planId}/mantener`, `/planes/${planId}/preparar`,
    '/proposito', '/proposito/respuestas', '/memoria', '/cuenta', '/ambito/MENTALIDAD',
  ];
  const issues = await sweep(page, routes, 'member');
  expect(issues, issues.join('\n')).toEqual([]);
});

test('Barrido de cuestionario e IKIGAI', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerFresh(page);
  const issues: Issue[] = [];
  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`${BASE}/diagnostico/bienvenida`, { waitUntil: 'domcontentloaded' });
    issues.push(...(await auditScreen(page, `diagnostico ${width} bienvenida`)));
  }
  await page.getByRole('button', { name: /Comenzar|Empezar|Continuar/ }).first().click();
  await page.waitForURL(/\/diagnostico\/modulo\/.+\/pregunta/, { timeout: 30_000 });
  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 720 });
    issues.push(...(await auditScreen(page, `diagnostico ${width} pregunta`)));
  }
  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`${BASE}/ikigai/empezar`, { waitUntil: 'domcontentloaded' });
    issues.push(...(await auditScreen(page, `ikigai ${width} empezar`)));
  }
  await page.getByRole('button', { name: /^(Empezar|Empezar de nuevo)$/ }).last().click();
  await page.waitForURL(/\/ikigai\/s\/[0-9a-f-]+/i, { timeout: 30_000 });
  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 720 });
    issues.push(...(await auditScreen(page, `ikigai ${width} sesión`)));
  }
  expect(issues, issues.join('\n')).toEqual([]);
});

/*
 * «Marcar como hecha» on a day with a pending action. Needs a clock stack on the audit database:
 *   DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_browser_audit MK_CLOCK_DAY=2026-11-23 PORT=4011 node apps/api/dist-audit/main.js
 *   cd apps/web && NEXT_DIST_DIR=../../tmp/mk-clock-next NEXT_PUBLIC_API_URL=http://127.0.0.1:4011 npx next dev -p 3011 -H 127.0.0.1
 * Reseed afterwards (PRODUCTO_VIABLE.md §13): the test leaves the occasion marked as done.
 */
const CLOCK_WEB = process.env.MK_CLOCK_WEB ?? 'http://127.0.0.1:3011';

test('Semana con reloj: marcar como hecha una acción pendiente', async ({ page, request }, testInfo) => {
  const up = await request.get(`${CLOCK_WEB}/login`).then((res) => res.ok()).catch(() => false);
  test.skip(!up, `Start the clock stack at ${CLOCK_WEB} (see the comment above this test).`);
  const email = `clock.${testInfo.project.name}.${Date.now()}.${Math.round(Math.random() * 1e6)}@fixtures.mk.invalid`;
  const password = 'Recorrido2026';
  await page.goto(`${CLOCK_WEB}/login`, { waitUntil: 'domcontentloaded' });
  const prepared = await page.evaluate(async ({ email: account, password: secret }) => {
    const register = await fetch('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: account, password: secret }),
    });
    if (!register.ok) return `register ${register.status}: ${await register.text()}`;
    const { accessToken } = await register.json() as { accessToken: string };
    const auth = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
    const plan = await fetch('/api/v1/journey/plans', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ title: 'Marca de reloj', outcome: 'Quedó registrada.', territory: 'MENTALIDAD' }),
    });
    if (!plan.ok) return `plan ${plan.status}: ${await plan.text()}`;
    const planBody = await plan.json() as { id: string };
    const action = await fetch(`/api/v1/journey/plans/${planBody.id}/actions`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ title: 'Marca de reloj', doneWhen: 'Quedó registrada.', weekday: 1 }),
    });
    if (!action.ok) return `action ${action.status}: ${await action.text()}`;
    const activated = await fetch(`/api/v1/journey/plans/${planBody.id}/activate`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        status: 'ACTIVE',
        confirmed: true,
        capacityMinutes: 120,
        protectNote: 'Nada que proteger por ahora.',
        commandKey: `clock-${account}`,
      }),
    });
    if (!activated.ok) return `activate ${activated.status}: ${await activated.text()}`;
    return 'ok';
  }, { email, password });
  expect(prepared, 'la cuenta de este motor no quedó con una ocasión propia').toBe('ok');
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${CLOCK_WEB}/login`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 30_000 });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/panel/, { timeout: 60_000, waitUntil: 'commit' });
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => {});

  for (const width of MOBILE) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(`${CLOCK_WEB}/semana`, { waitUntil: 'networkidle' });
    const mark = page.getByRole('button', { name: 'Marcar como hecha' }).first();
    await expect(mark).toBeVisible();
    await expectTouchTarget(mark, `Marcar ${width}`);
    await expectNotCovered(mark, `Marcar ${width}`);
    await expectNoHorizontalOverflow(page, `/semana con reloj ${width}`);
  }

  const firstPending = page.locator('article').filter({ has: page.getByRole('button', { name: 'Marcar como hecha' }) }).first();
  const actionHeading = (await firstPending.locator('h2, h3, strong').first().textContent())?.trim() ?? '';
  await firstPending.getByRole('button', { name: 'Marcar como hecha' }).click();
  const updatedRow = actionHeading ? page.locator('article').filter({ hasText: actionHeading }).first() : page.locator('article').first();
  await expect(updatedRow.getByText('Hecha', { exact: true })).toBeVisible();
  await expect(updatedRow.getByRole('button', { name: 'Marcar como hecha' })).toHaveCount(0);
});
