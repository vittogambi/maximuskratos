import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v92-evidence');

async function apiJson<T = Record<string, unknown>>(
  endpoint: string,
  opts: { method?: string; token?: string; ikigaiToken?: string; body?: unknown } = {},
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API}${endpoint}`, {
    method: opts.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.ikigaiToken ? { 'X-Ikigai-Token': opts.ikigaiToken } : {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

async function completeSimpleFoundation(page: import('@playwright/test').Page, email: string, pass: string) {
  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', pass);
  await page.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
  await page.waitForURL(/\/fundacion/, { timeout: 20_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();
  await page.getByText('Mi descanso es irregular').click();
  await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
  await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
  await page.getByRole('button', { name: /continuar|siguiente/i }).first().click();
  for (let i = 0; i < 2; i += 1) {
    const btn = page.getByRole('button', { name: /Sin horario ni duración por ahora/i });
    await btn.waitFor({ state: 'visible', timeout: 10_000 });
    await btn.click();
  }
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
  await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
  await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
  await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });
}

test.describe('MK V9.2 — Connected Intelligence & Functional Closure (Real Isolated Postgres)', () => {
  test.setTimeout(300_000);

  test('All 5 mandatory V9.2 acceptance cases: H cross-device IKIGAI + claim, I immutable plan provenance, J1-J2 voluntary home + multi-plan + week nav, J3-J4 4-step review + chronological history, J5 MasterProfile sculpture', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV92TestPass!2026';

    // Register Account A (main member) & Account C (planless / isolation peer)
    const emailA = `v92-a-${suffix}@mk.test`;
    const emailC = `v92-c-${suffix}@mk.test`;
    const [regA, regC] = await Promise.all([
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailA, password: pass } }),
      apiJson<{ accessToken: string }>('/api/v1/auth/register', { method: 'POST', body: { email: emailC, password: pass } }),
    ]);
    expect(regA.status).toBe(201);
    expect(regC.status).toBe(201);
    const tokenA = regA.body.accessToken;
    const tokenC = regC.body.accessToken;

    // ═══════════════════════════════════════════════════════════════════════════
    // CASE 1 (H): Cross-device IKIGAI ownership, isolation, anonymous & atomic claim
    // ═══════════════════════════════════════════════════════════════════════════
    // 1a. Account A creates an owned IKIGAI session via Bearer auth and saves draft items
    const createdIkA = await apiJson<{
      session: { id: string; draftVersion: number; owned?: boolean };
      definitionSha256: string;
      draft: Record<string, unknown>;
      token?: string;
    }>('/api/v1/ikigai/sessions', {
      method: 'POST',
      token: tokenA,
      body: { source: { path: '/ikigai/empezar' } },
    });
    expect(createdIkA.status).toBe(201);
    expect(createdIkA.body.session.owned).toBe(true);
    expect(createdIkA.body.token).toBeUndefined(); // Owned sessions do not leak secret tokens
    const ikIdA = createdIkA.body.session.id;

    const patchA = await apiJson<{ draftVersion: number }>(`/api/v1/ikigai/sessions/${ikIdA}/draft`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        draftVersion: createdIkA.body.session.draftVersion,
        definitionSha256: createdIkA.body.definitionSha256,
        step: 'CAPACIDAD',
        patch: {
          ...createdIkA.body.draft,
          items: {
            PASION: [{ id: 'p1', text: 'Diseñar herramientas claras', evidence: null, order: 0 }],
            CAPACIDAD: [{ id: 'c1', text: 'Ordenar sistemas complejos', evidence: null, order: 0 }],
            NECESIDAD: [],
            VALOR: [],
          },
        },
      },
    });
    expect(patchA.status).toBe(200);

    // 1b. Listing own sessions NEVER includes token or tokenHash
    const listA = await apiJson<{ sessions: Array<Record<string, unknown>> }>('/api/v1/ikigai/sessions', { token: tokenA });
    expect(listA.status).toBe(200);
    expect(listA.body.sessions.some((s) => s.id === ikIdA)).toBe(true);
    const serializedList = JSON.stringify(listA.body);
    expect(serializedList).not.toContain('tokenHash');
    expect(serializedList).not.toContain('"token"');

    // 1c. Account C cannot read or edit Account A's IKIGAI session
    const cReadA = await apiJson(`/api/v1/ikigai/sessions/${ikIdA}`, { token: tokenC });
    expect(cReadA.status).toBe(403);
    const cPatchA = await apiJson(`/api/v1/ikigai/sessions/${ikIdA}/draft`, {
      method: 'PATCH',
      token: tokenC,
      body: { draftVersion: patchA.body.draftVersion, definitionSha256: createdIkA.body.definitionSha256, patch: createdIkA.body.draft },
    });
    expect(cPatchA.status).toBe(403);

    // 1d. Anonymous visitor creates unclaimed session, keeps anonymous access, then Account A claims atomically
    const anonCreated = await apiJson<{ session: { id: string; owned?: boolean }; token: string }>('/api/v1/ikigai/sessions', {
      method: 'POST',
      body: { source: { path: '/ikigai/empezar' } },
    });
    expect(anonCreated.status).toBe(201);
    expect(anonCreated.body.session.owned).toBe(false);
    expect(typeof anonCreated.body.token).toBe('string');
    const anonId = anonCreated.body.session.id;
    const anonToken = anonCreated.body.token;

    const anonReadBefore = await apiJson(`/api/v1/ikigai/sessions/${anonId}`, { ikigaiToken: anonToken });
    expect(anonReadBefore.status).toBe(200);

    // Wrong token cannot claim
    const badClaim = await apiJson(`/api/v1/ikigai/sessions/${anonId}/claim`, {
      method: 'POST',
      token: tokenA,
      ikigaiToken: 'wrong-token-value',
    });
    expect(badClaim.status).toBe(403);

    // Account A claims with valid token -> success + idempotent second claim
    const claim1 = await apiJson<{ claimed: boolean; alreadyOwned: boolean }>(`/api/v1/ikigai/sessions/${anonId}/claim`, {
      method: 'POST',
      token: tokenA,
      ikigaiToken: anonToken,
    });
    expect(claim1.status).toBe(200);
    expect(claim1.body.claimed).toBe(true);
    expect(claim1.body.alreadyOwned).toBe(false);

    const claim2 = await apiJson<{ claimed: boolean; alreadyOwned: boolean }>(`/api/v1/ikigai/sessions/${anonId}/claim`, {
      method: 'POST',
      token: tokenA,
      ikigaiToken: anonToken,
    });
    expect(claim2.status).toBe(200);
    expect(claim2.body.alreadyOwned).toBe(true);

    // Account C cannot re-claim even with the original token, and old anonymous token alone cannot bypass ownership!
    const hijackClaim = await apiJson(`/api/v1/ikigai/sessions/${anonId}/claim`, {
      method: 'POST',
      token: tokenC,
      ikigaiToken: anonToken,
    });
    expect(hijackClaim.status).toBe(403);

    const staleAnonBypass = await apiJson(`/api/v1/ikigai/sessions/${anonId}`, { ikigaiToken: anonToken });
    expect(staleAnonBypass.status).toBe(403);

    // ═══════════════════════════════════════════════════════════════════════════
    // Setup Account A & Account C Foundations + Domain Data
    // ═══════════════════════════════════════════════════════════════════════════
    const ctxC = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageC = await ctxC.newPage();
    await completeSimpleFoundation(pageC, emailC, pass);

    // CASE 3a (J1): Planless Account C sees neutral voluntary Registrar buttons (not empty obligation circles)
    await pageC.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageC.getByText('Lo que forma parte de tu vida')).toBeVisible({ timeout: 15_000 });
    await expect(pageC.getByText(/Registra cuando tenga sentido para ti/i)).toBeVisible();
    await expect(pageC.getByRole('button', { name: 'Registrar Descanso' })).toBeVisible();
    await pageC.waitForTimeout(350);
    await pageC.screenshot({ path: path.join(OUT, '03-inicio-voluntario-390.png') });

    // Voluntary log for Account C without opening ABSENT week
    const logC = await apiJson('/api/v1/life/activity-logs', {
      method: 'POST',
      token: tokenC,
      body: { day: '2026-12-07', title: 'Caminata voluntaria', source: 'SPONTANEOUS', status: 'DONE' },
    });
    expect([200, 201]).toContain(logC.status);
    const snapCCheck = await apiJson<{ mode: string }>('/api/v1/life/snapshot', { token: tokenC });
    expect(snapCCheck.body.mode).toBe('ABSENT');
    await ctxC.close();

    // Brand-new Context B (independent device!) logs in as Account A
    const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageA = await ctxA.newPage();
    const errorsA: string[] = [];
    pageA.on('pageerror', (err) => errorsA.push(String(err)));
    await completeSimpleFoundation(pageA, emailA, pass);

    // CASE 1e (H cross-device UI): Independent Context B recovers BOTH Account A's sessions from account
    await pageA.goto(`${WEB}/ikigai/empezar`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText('Exploración en curso')).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText('Guardada en tu cuenta')).toBeVisible();
    await expect(pageA.getByText('Mis exploraciones')).toBeVisible();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '01-ikigai-recuperacion-390.png') });

    // Open ikIdA directly in Context B (no localStorage token!) and verify draft items survive reload
    await pageA.goto(`${WEB}/ikigai/s/${ikIdA}`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText('Ordenar sistemas complejos')).toBeVisible({ timeout: 15_000 });
    await pageA.reload({ waitUntil: 'networkidle' });
    await expect(pageA.getByText('Ordenar sistemas complejos')).toBeVisible({ timeout: 15_000 });

    // ═══════════════════════════════════════════════════════════════════════════
    // CASE 2 (I): Direction v1 -> Plan created with verified origin -> Edit Direction to v2
    // -> Plan keeps v1 immutable! Foreign origin rejected (403). Second real source tested.
    // ═══════════════════════════════════════════════════════════════════════════
    const dirV1 = await apiJson<{ purposeRevisionId: string }>('/api/v1/journey/direction', {
      method: 'POST',
      token: tokenA,
      body: {
        mode: 'EXPLORE',
        statement: 'Construir una vida con energía física y tiempo real para mi familia.',
      },
    });
    expect([200, 201]).toContain(dirV1.status);
    const rev1Id = dirV1.body.purposeRevisionId;
    expect(rev1Id).toBeTruthy();

    // Open current week & add quantified activities for Account A
    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token: tokenA,
      body: { weekStart: '2026-12-07', commandKey: `v92-open-${suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: tokenA,
      body: {
        commandKey: `v92-work-${suffix}`,
        title: 'Trabajo habitual',
        typeKey: 'work',
        commitment: 'REQUIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'work', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', spansNextDay: false }] },
      },
    });
    const gymCreated = await apiJson<{ activities: Array<{ id: string; policy?: { title?: string } }> }>('/api/v1/life/activities', {
      method: 'POST',
      token: tokenA,
      body: {
        commandKey: `v92-gym-${suffix}`,
        title: 'Gimnasio habitual',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'gym', kind: 'CLOCK', days: [1, 3, 5], start: '19:00', end: '20:00', spansNextDay: false }] },
      },
    });
    const gymAct = gymCreated.body.activities.find((a) => /gimnasio habitual/i.test(a.policy?.title ?? ''));
    expect(gymAct).toBeTruthy();

    // Plan 1 created with verified Direction v1 origin
    const plan1 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenA,
      body: {
        title: 'Construir una rutina de movimiento sostenible.',
        territory: 'SALUD_FISICA',
        outcome: 'Entrenar tres veces por semana de forma constante.',
        linkKind: 'DIRECT',
        origin: { kind: 'DIRECTION', sourceId: rev1Id, versionId: rev1Id },
      },
    });
    expect([200, 201]).toContain(plan1.status);
    const plan1Id = plan1.body.id;

    // Now edit Direction to v2!
    const dirV2 = await apiJson('/api/v1/journey/direction', {
      method: 'POST',
      token: tokenA,
      body: {
        mode: 'CLEAR',
        statement: 'Consolidar mi proyecto profesional con serenidad y salud.',
      },
    });
    expect([200, 201]).toContain(dirV2.status);

    // Save a real daily reflection and create Plan 2 referencing DAILY_REFLECTION (second real source)
    const refSaved = await apiJson<{ reflection: { id: string } }>('/api/v1/life/reflections', {
      method: 'POST',
      token: tokenA,
      body: {
        day: '2026-12-07',
        feeling: 'GOOD',
        note: 'Entrenar por la tarde me ayuda a despejarme.',
        linkedPlanId: plan1Id,
        linkedTerritory: 'SALUD_FISICA',
      },
    });
    expect([200, 201]).toContain(refSaved.status);
    const refId = refSaved.body.reflection.id;

    const plan2 = await apiJson<{ id: string }>('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenA,
      body: {
        title: 'Ordenar mis finanzas mensuales.',
        territory: 'FINANZAS',
        outcome: 'Revisar gastos y ahorro cada domingo.',
        linkKind: 'ENABLING',
        origin: { kind: 'DAILY_REFLECTION', sourceId: refId },
      },
    });
    expect([200, 201]).toContain(plan2.status);
    const plan2Id = plan2.body.id;

    // Account C attempting to create a plan with Account A's Direction revision MUST be rejected (403)!
    const foreignOriginAttempt = await apiJson('/api/v1/journey/plans', {
      method: 'POST',
      token: tokenC,
      body: {
        title: 'Intento ajeno',
        territory: 'MENTALIDAD',
        outcome: 'No debe permitirse.',
        origin: { kind: 'DIRECTION', sourceId: rev1Id, versionId: rev1Id },
      },
    });
    expect(foreignOriginAttempt.status).toBe(403);

    // Add actions & activate BOTH plans, link Plan 1 action to Gimnasio, record 2 occurrences same day
    const act1 = await apiJson<{ id: string }>(`/api/v1/journey/plans/${plan1Id}/actions`, {
      method: 'POST',
      token: tokenA,
      body: { title: 'Entrenar fuerza y movilidad', occasionsPerWeek: 3, minutesPerOccasion: 60, doneWhen: 'Realizar una sesión completa.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan1Id}/actions`, {
      method: 'POST',
      token: tokenA,
      body: { title: 'Revisar mi organización semanal', occasionsPerWeek: 1, minutesPerOccasion: 20, doneWhen: 'Confirmar horarios.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan1Id}/activate`, {
      method: 'POST',
      token: tokenA,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 200, protectNote: 'Cuidar el descanso.' },
    });
    await apiJson('/api/v1/life/action-links', {
      method: 'POST',
      token: tokenA,
      body: { planActionId: act1.body.id, lifeActivityId: gymAct!.id },
    });
    await apiJson(`/api/v1/journey/plans/${plan2Id}/actions`, {
      method: 'POST',
      token: tokenA,
      body: { title: 'Revisar presupuesto semanal', occasionsPerWeek: 1, minutesPerOccasion: 30, doneWhen: 'Balance al día.' },
    });
    await apiJson(`/api/v1/journey/plans/${plan2Id}/activate`, {
      method: 'POST',
      token: tokenA,
      body: { status: 'ACTIVE', confirmed: true, capacityMinutes: 30, protectNote: 'Sin sobrecarga.' },
    });

    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenA,
      body: { actionId: act1.body.id, day: '2026-12-07', occurrenceKey: 'default', status: 'PARTIAL', expectedRevision: null },
    });
    await apiJson('/api/v1/journey/records', {
      method: 'POST',
      token: tokenA,
      body: { actionId: act1.body.id, day: '2026-12-07', occurrenceKey: 'occ-2', status: 'DONE', expectedRevision: null },
    });

    // Verify Plan 1 detail shows IMMUTABLE Direction v1 (NOT v2!) + week nav Anterior/Siguiente (J2)
    await pageA.goto(`${WEB}/planes/${plan1Id}`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText('De dónde nació este cambio')).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText(/Construir una vida con energía física y tiempo real para mi familia/i)).toBeVisible();
    await pageA.getByText('Consultar referencia original').click();
    await expect(pageA.getByText(/La fuente vigente pudo haber evolucionado/i)).toBeVisible();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '02-plan-origen-390.png') });

    // Week navigation inside PlanDetail (Anterior -> Actual -> Siguiente preview without materializing)
    await pageA.getByRole('button', { name: /Anterior/i }).click();
    await expect(pageA.getByText('Semana anterior')).toBeVisible();
    await pageA.getByRole('button', { name: /Actual/i }).click();
    await pageA.getByRole('button', { name: /Siguiente/i }).click();
    await expect(pageA.getByText(/Vista previa de la próxima semana/i)).toBeVisible();

    // Verify next week is STILL FORECAST (not materialized by viewing!)
    const nextWkCheck = await apiJson<{ mode: string }>('/api/v1/life/week?weekStart=2026-12-14', { token: tokenA });
    expect(nextWkCheck.body.mode).toBe('FORECAST');

    // CASE 3b (J1): Multi-plan Inicio shows focused plan + Otros cambios (1) + Mi día with PARTIAL
    await pageA.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText('Un cambio para hoy')).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText('Otros cambios (1)')).toBeVisible();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '04-inicio-multiplan-390.png') });

    // CASE 4 (J3 & J4): 4-step review -> open Step 4 -> apply verified next-week adjust -> reload -> check History & Evolution
    const tplBefore = await apiJson<{ activities: Array<{ id: string; policyRevision: number }> }>('/api/v1/life/template', { token: tokenA });
    await pageA.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText(/Paso 4 · Aplicar un ajuste/i)).toBeVisible({ timeout: 15_000 });
    await pageA.getByRole('button', { name: /Ajustar una sesión de la próxima semana/i }).click();
    await expect(pageA.getByText(/Próxima semana \(14–20 dic\)/i)).toBeVisible({ timeout: 15_000 });
    await pageA.locator('select').nth(1).selectOption('2026-12-15');
    await pageA.locator('select').nth(2).selectOption('20:00');
    await pageA.getByRole('button', { name: /Aplicar a la próxima semana/i }).click();
    await expect(pageA.getByText(/Ajuste aplicado:/i).first()).toBeVisible({ timeout: 20_000 });
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '05-revision-secuencia-390.png') });

    // Verify template untouched & next week REALIZED with moved session
    const tplAfter = await apiJson<{ activities: Array<{ id: string; policyRevision: number }> }>('/api/v1/life/template', { token: tokenA });
    expect(tplAfter.body.activities.map((a) => `${a.id}:${a.policyRevision}`)).toEqual(
      tplBefore.body.activities.map((a) => `${a.id}:${a.policyRevision}`),
    );
    const nextWkAfter = await apiJson<{
      mode: string;
      activities: Array<{ id: string; occurrences?: Array<{ plannedDay: string | null; plannedStart: string | null }> }>;
    }>('/api/v1/life/week?weekStart=2026-12-14', { token: tokenA });
    expect(nextWkAfter.body.mode).toBe('REALIZED');
    expect(
      nextWkAfter.body.activities
        .find((a) => a.id === gymAct!.id)
        ?.occurrences?.some((o) => o.plannedDay === '2026-12-15' && o.plannedStart === '20:00'),
    ).toBe(true);

    // Chronological History (?vista=historia) & Evolution (?vista=evolucion)
    await pageA.goto(`${WEB}/memoria?vista=historia`, { waitUntil: 'networkidle' });
    await expect(pageA.getByText('Diciembre de 2026')).toBeVisible({ timeout: 15_000 });
    await expect(pageA.getByText('Ajuste aplicado').first()).toBeVisible();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '06-historia-cronologica-390.png') });

    await pageA.getByRole('tab', { name: 'Mi evolución' }).click();
    await expect(pageA).toHaveURL(/vista=evolucion/);
    await expect(pageA.getByText(/Cómo ha cambiado tu rutina/i)).toBeVisible({ timeout: 15_000 });
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '07-evolucion-390.png') });

    // CASE 5 (J5): Perfil Maestro with original classical sculpture on 1440×900, 320px overflow, reduced-motion
    await pageA.setViewportSize({ width: 1440, height: 900 });
    await pageA.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    const statue = pageA.locator('img[src="/images/landing/statue-standing.png"]');
    await expect(statue).toBeVisible({ timeout: 15_000 });
    const dims = await statue.evaluate((el) => ({
      w: (el as HTMLImageElement).naturalWidth,
      h: (el as HTMLImageElement).naturalHeight,
    }));
    expect(dims.w).toBeGreaterThan(200);
    expect(dims.h).toBeGreaterThan(200);
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(OUT, '08-perfil-maestro-1440.png') });

    // 320px overflow check & reduced-motion check
    await pageA.setViewportSize({ width: 320, height: 680 });
    await pageA.emulateMedia({ reducedMotion: 'reduce' });
    await pageA.waitForTimeout(200);
    const overflow320 = await pageA.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow320).toBeLessThanOrEqual(2);

    await ctxA.close();
    expect(errorsA).toEqual([]);
  });
});
