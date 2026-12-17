import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'tmp/mk-phase5.2';
mkdirSync(`${OUT}/shots`, { recursive: true });

type Opt = { id: string; order: number; textEs: string; value: string };
type Capture = { kind: string; min?: number; max?: number; fields?: { key: string; label: string; min?: number; max?: number }[]; ambits?: { label: string; options: string[] }[]; others?: string[] };
type Question = {
  id: string;
  type: string;
  textEs: string;
  sourceRef?: string | null;
  maxSelections: number | null;
  reasonThreshold: number | null;
  options: Opt[];
  capture?: Capture | null;
  allowedExceptions?: string[];
  savedAnswer?: { freeText: string | null; exceptionKind: string | null; selectedOptionIds: string[] } | null;
};
type State = {
  sessionState: { showWelcomeScreen?: boolean };
  nextStep: { type: string; data: Question & { moduleSlug?: string } };
};

const UI = new Set([
  'formulario-v1:E-AUD-001!R6',
  'formulario-v1:E-AUD-001!R37',
  'formulario-v1:F-RAD-001!R6',
  'formulario-v1:F-RAD-001!R7',
  'formulario-v1:F-RAD-001!R8',
  'formulario-v1:F-RAD-001!R12',
  'formulario-v1:F-RAD-001!R18',
  'formulario-v1:F-RAD-001!R24',
  'formulario-v1:F-RAD-001!R61',
  'formulario-v1:F-RAD-002!R6',
  'formulario-v1:E-PER-000!R9',
  'formulario-v1:E-PER-000!R10',
  'formulario-v1:E-PER-000!R40',
  'formulario-v1:E-PER-000!R51',
  'formulario-v1:E-PER-000!R220',
]);

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(600_000);

test('active catalog variants through the player', async ({ page, request }) => {
  const rows: Record<string, unknown>[] = [];
  const seenCaptures = new Set<string>();
  let reasonSeen = false;
  try {
    const email = `phase52.${Date.now()}@fixtures.mk.invalid`;
    const password = 'Phase52Audit2026';
    const registered = await send(request, '/api/v1/auth/register', { method: 'POST', data: { email, password } });
    expect(registered.ok(), await registered.text()).toBeTruthy();
    const { accessToken } = await registered.json() as { accessToken: string };
    const auth = { Authorization: `Bearer ${accessToken}` };

    let state = await json<State>(request, '/api/v1/diagnostic/start', { method: 'POST', headers: auth, data: { scope: 'general' } });
    if (state.sessionState.showWelcomeScreen) {
      await send(request, '/api/v1/diagnostic/welcome-seen', { method: 'POST', headers: auth });
      state = await json<State>(request, '/api/v1/diagnostic/state', { headers: auth });
    }
    await page.addInitScript((token) => {
      localStorage.setItem('mk_access_token', token);
      sessionStorage.setItem('mk_access_token', token);
    }, accessToken);

    for (let step = 0; step < 420; step += 1) {
      state = await drain(request, auth, state);
      if (state.nextStep.type !== 'question') {
        rows.push({ id: 'walk-end', type: state.nextStep.type, step });
        break;
      }
      const question = state.nextStep.data;
      const ref = question.sourceRef ?? '';
      if (question.capture?.kind) seenCaptures.add(question.capture.kind);
      if (question.reasonThreshold != null) reasonSeen = true;
      if (UI.has(ref)) {
        await openPlayer(page);
        await answerUi(page, question, rows);
        state = await json<State>(request, '/api/v1/diagnostic/state', { headers: auth });
        if (state.nextStep.type === 'question' && state.nextStep.data.id === question.id) {
          const saved = await send(request, '/api/v1/diagnostic/response', {
            method: 'POST',
            headers: { ...auth, 'Content-Type': 'application/json' },
            data: { questionId: question.id, ...skipBody(question) },
          });
          if (!saved.ok()) {
            rows.push({ id: ref, status: 'SKIP_FAILED', detail: await saved.text() });
            break;
          }
          state = await saved.json() as State;
        }
        continue;
      }
      if (!UI.has(ref)) {
        const body = skipBody(question);
        await new Promise((resolve) => setTimeout(resolve, 700));
        const saved = await send(request, '/api/v1/diagnostic/response', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, data: { questionId: question.id, ...body } });
        if (!saved.ok()) {
          rows.push({ id: ref || question.id, status: 'SKIP_FAILED', detail: await saved.text() });
          break;
        }
        state = await saved.json() as State;
      }
    }

    for (const kind of ['measures', 'lines', 'ikigai']) {
      rows.push({
        id: `capture:${kind}`,
        status: seenCaptures.has(kind) ? 'SEEN' : 'NOT_IN_ACTIVE_CATALOG',
        browser: seenCaptures.has(kind),
      });
    }
    rows.push({
      id: 'reasonThreshold',
      status: reasonSeen ? 'SEEN' : 'NOT_IN_ACTIVE_CATALOG',
      browser: reasonSeen,
    });
    rows.push({
      id: 'ArchetypeChoices',
      status: 'NOT_IN_ACTIVE_CATALOG',
      note: 'El catálogo activo usa el selector de origen (E-PER-000!R9), no opciones cuyo texto es El Rey, El Guerrero, El Mago o El Amante.',
    });
  } finally {
    writeFileSync(`${OUT}/question-matrix.json`, JSON.stringify({ rows, seenCaptures: [...seenCaptures], reasonSeen }, null, 2));
  }
  const failed = rows.filter((row) => row.status === 'FAIL' || row.status === 'SKIP_FAILED');
  expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
  expect(rows.some((row) => row.id === 'formulario-v1:E-AUD-001!R6' && row.status === 'PASS')).toBeTruthy();
  expect(rows.some((row) => row.id === 'formulario-v1:E-PER-000!R220' && row.status === 'PASS')).toBeTruthy();
});

async function send(request: APIRequestContext, url: string, init: Parameters<APIRequestContext['fetch']>[1]) {
  let res = await request.fetch(url, init);
  for (let attempt = 0; attempt < 5 && res.status() === 429; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20_000));
    res = await request.fetch(url, init);
  }
  return res;
}

async function json<T>(request: APIRequestContext, url: string, init: Parameters<APIRequestContext['fetch']>[1]): Promise<T> {
  const res = await send(request, url, init);
  expect(res.ok(), `${url} ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json() as Promise<T>;
}

async function drain(request: APIRequestContext, auth: { Authorization: string }, state: State): Promise<State> {
  let current = state;
  for (let i = 0; i < 40 && current.nextStep.type === 'module_outro'; i += 1) {
    const slug = current.nextStep.data.moduleSlug;
    const seen = await send(request, `/api/v1/diagnostic/outro-seen/${slug}`, { method: 'POST', headers: auth });
    expect(seen.ok(), await seen.text()).toBeTruthy();
    current = await json<State>(request, '/api/v1/diagnostic/state', { headers: auth });
  }
  return current;
}

function skipBody(question: Question): Record<string, unknown> {
  const capture = question.capture;
  if (question.sourceRef === 'mk:f-rad-002-pareja-puerta') {
    const keep = question.options.find((opt) => opt.value.startsWith('Tengo pareja')) ?? question.options[0];
    return { selectedOptionIds: [keep.id] };
  }
  if (question.sourceRef === 'formulario-v1:E-PER-000!R40') {
    return { selectedOptionIds: question.options.slice(0, 4).map((opt) => opt.id) };
  }
  if (question.sourceRef === 'formulario-v1:E-PER-000!R51') {
    const count = Math.min(3, question.options.length);
    return { selectedOptionIds: question.options.slice(0, count).map((opt) => opt.id) };
  }
  if (capture?.kind === 'birthdate') return { freeText: '1990-06-15' };
  if (capture?.kind === 'number' || capture?.kind === 'hours') {
    const mid = Math.round(((capture.min ?? 0) + (capture.max ?? 10)) / 2);
    return { freeText: String(mid) };
  }
  if (capture?.kind === 'activity') {
    const ambit = capture.ambits?.[0];
    return { freeText: JSON.stringify({ ambit: ambit?.label ?? '', option: ambit?.options[0] ?? '', answer: 'Preparar un ejemplo concreto para seguir.' }) };
  }
  if (capture?.kind === 'archetype') return { freeText: 'rey' };
  if (capture?.kind === 'ikigai') return { freeText: JSON.stringify({ activity: 'enseñar', also: [capture.others?.[0]].filter(Boolean) }) };
  if (capture?.kind === 'measures') {
    const data: Record<string, string> = {};
    for (const field of capture.fields ?? []) data[field.key] = String(field.min ?? 1);
    return { freeText: JSON.stringify(data) };
  }
  if (capture?.kind === 'lines') {
    const data: Record<string, string> = {};
    for (const field of capture.fields ?? []) data[field.key] = 'Línea de preparación.';
    return { freeText: JSON.stringify(data) };
  }
  if (question.type === 'FREE_TEXT') return { freeText: 'Texto de preparación para avanzar.' };
  if (question.type === 'SCALE_1_5' || question.type === 'SINGLE_CHOICE') {
    const opt = question.options[0];
    if (!opt) throw new Error(`sin opciones ${question.sourceRef}`);
    return { selectedOptionIds: [opt.id] };
  }
  if (question.type === 'MULTI_CHOICE') {
    return { selectedOptionIds: [question.options[0].id] };
  }
  if (question.allowedExceptions?.includes('UNKNOWN')) return { exceptionKind: 'UNKNOWN' };
  throw new Error(`no sé saltar ${question.sourceRef} ${question.type}`);
}

async function openPlayer(page: Page) {
  await page.goto('/diagnostico/modulo/actual/pregunta', { waitUntil: 'networkidle' });
  const title = page.locator('#dk-question-title');
  const begin = page.getByRole('button', { name: 'Comenzar' });
  await Promise.race([
    title.waitFor({ state: 'visible', timeout: 20_000 }),
    begin.waitFor({ state: 'visible', timeout: 20_000 }),
  ]);
  if (await begin.isVisible().catch(() => false)) await begin.click();
  await title.waitFor({ state: 'visible', timeout: 20_000 });
}

async function cont(page: Page) {
  const title = page.locator('#dk-question-title');
  const count = page.locator('.dk-read__count');
  const before = `${await title.innerText()}|${await count.innerText().catch(() => '')}`;
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect.poll(async () => {
    if (await page.getByRole('button', { name: 'Comenzar' }).isVisible().catch(() => false)) return 'intro';
    if (!(await title.isVisible().catch(() => false))) return 'pending';
    const now = `${await title.innerText()}|${await count.innerText().catch(() => '')}`;
    return now === before ? 'same' : 'next';
  }, { timeout: 20_000 }).not.toBe('same');
}

async function axeOf(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }));
}

async function answerUi(page: Page, question: Question, rows: Record<string, unknown>[]) {
  const ref = question.sourceRef ?? question.id;
  try {
    if (ref === 'formulario-v1:E-AUD-001!R6') {
      await scaleAndExceptions(page);
      rows.push({ id: ref, status: 'PASS', axe: await axeOf(page), reloaded: true });
      return;
    }
    if (ref === 'formulario-v1:E-AUD-001!R37' || ref === 'formulario-v1:F-RAD-002!R6' || ref === 'formulario-v1:E-PER-000!R10') await pickScale(page, ref);
    else if (ref === 'formulario-v1:F-RAD-001!R6') {
      await page.locator('input[type="date"]').fill('1990-06-15');
      await page.screenshot({ path: `${OUT}/shots/q-birthdate-390.png` });
    } else if (ref === 'formulario-v1:F-RAD-001!R7') {
      await page.getByRole('radio', { name: 'Hombre' }).click();
    } else if (ref === 'formulario-v1:F-RAD-001!R8') {
      await page.locator('input[type="number"]').fill('178');
    } else if (ref === 'formulario-v1:F-RAD-001!R12') {
      await page.setViewportSize({ width: 320, height: 640 });
      const area = page.locator('textarea').first();
      await area.fill('Un texto largo de prueba. '.repeat(30));
      await page.screenshot({ path: `${OUT}/shots/q-freetext-320.png` });
      await page.setViewportSize({ width: 390, height: 844 });
    } else if (ref === 'formulario-v1:F-RAD-001!R18') {
      await conditionalBranch(page, rows);
      return;
    } else if (ref === 'formulario-v1:F-RAD-001!R24') {
      await page.getByRole('option', { name: 'Espalda' }).click();
      await page.getByRole('option', { name: 'Cuello' }).click();
      await expect(page.locator('.dk-multi-counter')).toHaveText('2 de 6');
    } else if (ref === 'formulario-v1:F-RAD-001!R61') {
      const range = page.locator('input[type="range"]');
      if (await range.count()) await range.fill('7');
      else await page.locator('input[type="number"]').fill('7');
    } else if (ref === 'formulario-v1:E-PER-000!R9') {
      await page.getByRole('radio', { name: /El Mago/ }).click();
      await page.screenshot({ path: `${OUT}/shots/q-archetype-390.png` });
    } else if (ref === 'formulario-v1:E-PER-000!R40') {
      for (const name of ['Autodominio', 'Claridad mental', 'Coherencia', 'Disciplina']) {
        await page.getByRole('option', { name }).click();
      }
    } else if (ref === 'formulario-v1:E-PER-000!R51') {
      for (const name of ['Autodominio', 'Claridad mental', 'Coherencia']) {
        await page.getByRole('option', { name }).click();
      }
    } else if (ref === 'formulario-v1:E-PER-000!R220') {
      const ambit = page.getByRole('listbox', { name: 'Ámbito' }).getByRole('option').first();
      await ambit.click();
      await page.getByRole('listbox', { name: 'Desarrollo de idea' }).getByRole('option').first().click();
      await page.locator('textarea').first().fill('Enseñar con un ejemplo corto y concreto.');
      await page.screenshot({ path: `${OUT}/shots/q-activity-390.png` });
    }
    const violations = await axeOf(page);
    await cont(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    const back = page.getByRole('button', { name: 'Anterior' });
    if (await back.isVisible().catch(() => false)) await back.click();
    await page.locator('#dk-question-title').waitFor();
    rows.push({ id: ref, status: 'PASS', axe: violations, reloaded: true });
  } catch (error) {
    await page.screenshot({ path: `${OUT}/shots/q-fail-${ref.split('!').pop()}.png` }).catch(() => undefined);
    rows.push({ id: ref, status: 'FAIL', detail: error instanceof Error ? error.message : String(error) });
  }
}

async function scaleAndExceptions(page: Page) {
  await page.getByRole('radio', { name: /^1\b/ }).click();
  await expect(page.getByRole('radio', { name: /^1\b/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: /^5\b/ }).click();
  await page.locator('summary', { hasText: 'No puedo responder ahora' }).click();
  await page.getByRole('button', { name: 'No lo sé', exact: true }).click();
  await expect(page.getByText('Elegiste:')).toHaveCount(0);
  await expect(page.getByText('No lo sé', { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: `${OUT}/shots/q-exception-unknown-390.png` });
  await page.getByRole('button', { name: 'Responder con un dato' }).click();
  await page.locator('summary', { hasText: 'No puedo responder ahora' }).click();
  await page.getByRole('button', { name: 'No aplica', exact: true }).click();
  await cont(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(page.getByText('No aplica', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Responder con un dato' }).click();
  await page.locator('summary', { hasText: 'No puedo responder ahora' }).click();
  await page.getByRole('button', { name: 'Prefiero no responder', exact: true }).click();
  await cont(page);
  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(page.getByText('Prefiero no responder', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Responder con un dato' }).click();
  await page.getByRole('radio', { name: /^3\b/ }).click();
  await cont(page);
}

async function pickScale(page: Page, ref: string) {
  const radios = page.getByRole('radio');
  await radios.nth(3).click();
  await expect(radios.nth(3)).toHaveAttribute('aria-checked', 'true');
  if (ref === 'formulario-v1:F-RAD-002!R6') {
    await expect(page.getByText('Nunca ocurre')).toBeVisible();
    await page.screenshot({ path: `${OUT}/shots/q-scale-labeled-390.png` });
  }
  if (ref === 'formulario-v1:E-AUD-001!R37') {
    await page.screenshot({ path: `${OUT}/shots/q-scale-finance-390.png` });
  }
}

async function conditionalBranch(page: Page, rows: Record<string, unknown>[]) {
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await cont(page);
  const hiddenTitle = await page.locator('#dk-question-title').innerText();
  const hidden = !/otra no indicada/i.test(hiddenTitle);
  await page.getByRole('button', { name: 'Anterior' }).click();
  await page.getByRole('radio', { name: 'Otras', exact: true }).click();
  await cont(page);
  await expect(page.locator('#dk-question-title')).toContainText(/otra no indicada/i);
  await page.locator('textarea').first().fill('Una condición que no está en la lista.');
  await cont(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(page.locator('textarea').first()).toHaveValue('Una condición que no está en la lista.');
  rows.push({ id: 'formulario-v1:F-RAD-001!R18', status: hidden ? 'PASS' : 'FAIL', branchHidden: hidden, branchShown: true, axe: await axeOf(page) });
  await cont(page);
}
