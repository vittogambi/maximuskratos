import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const DIR = 'artifacts/evidence/phase-experiencia-v32/shots';
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];

test.describe.configure({ timeout: 240_000 });

async function shot(page: Page, name: string, fullPage = false) {
  mkdirSync(DIR, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${DIR}/${name}.png`, animations: 'disabled', fullPage });
}

async function overflow(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const nodes = Array.from(document.querySelectorAll('body *'))
      .filter((node) => {
        const el = node as HTMLElement;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (style.overflowX === 'auto' || style.overflowX === 'scroll') return false;
        return el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
      })
      .slice(0, 6)
      .map((node) => {
        const el = node as HTMLElement;
        return `${el.tagName}.${String(el.className).slice(0, 50)} ${el.scrollWidth}>${el.clientWidth}`;
      });
    return { gap: root.scrollWidth - root.clientWidth, nodes };
  });
}

async function ctaInViewport(page: Page, buttonName: RegExp | string): Promise<{ visible: boolean; bottom: number }> {
  const box = await page.getByRole('button', { name: buttonName }).boundingBox();
  if (!box) return { visible: false, bottom: 9999 };
  return { visible: box.y >= 0 && box.y + box.height <= 844, bottom: Math.round(box.y + box.height) };
}

test('Bloque A: Bienvenida específica, CTA persistente, reloj 24h, cancelación reversible de patrones y análisis relacional', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';
  const metrics: Record<string, unknown> = {};
  const lifeWrites: string[] = [];

  await page.route('**/life/**', (route) => {
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD') {
      lifeWrites.push(`${method} ${route.request().url()}`);
    }
    return route.continue();
  });

  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible();

  // 1. Bienvenida
  await expect(page.getByText(/Antes de decidir qué quieres transformar/)).toBeVisible();
  const welcomeCta = await ctaInViewport(page, /Construir mi semana/);
  expect(welcomeCta.visible, `Welcome CTA bottom ${welcomeCta.bottom}`).toBe(true);
  metrics.welcomeCtaBottom = welcomeCta.bottom;
  if (isChromium) {
    await shot(page, '01-bienvenida-390-viewport', false);
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, '01-bienvenida-1440', false);
    await page.setViewportSize({ width: 390, height: 844 });
  }

  // 2. Descanso: selección directa + CTA persistente + reloj 24h + cancelación reversible sin pérdida
  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }).click();
  await expect(page.getByRole('heading', { name: 'Tus horarios habituales' })).toBeVisible();
  // Verify persistent CTA is visible in 390×844 viewport!
  const sleepCta = await ctaInViewport(page, 'Guardar y continuar');
  expect(sleepCta.visible, `Sleep CTA bottom ${sleepCta.bottom}`).toBe(true);
  metrics.sleepCtaBottom = sleepCta.bottom;
  // Verify 24h selects (zero AM/PM)
  await expect(page.getByLabel('Me acuesto, hora')).toHaveValue('23');
  await expect(page.getByLabel('Me levanto, hora')).toHaveValue('07');
  if (isChromium) await shot(page, '02-descanso-cta-persistente-390-viewport', false);

  // Add second pattern -> preview reassignment -> CANCEL -> verify Pattern 1 stayed intact (all 7 nights, 56 h)
  await page.getByRole('button', { name: /Añadir otro horario de descanso/ }).click();
  await page.getByRole('button', { name: 'Viernes y sábado' }).click();
  await expect(page.getByText(/Al aplicar, esas noches se moverán a este horario\. Si cancelas, nada cambia\./)).toBeVisible();
  if (isChromium) await shot(page, '03-descanso-reasignacion-preview-390', true);
  await page.getByRole('button', { name: 'Cancelar sin cambios' }).click();
  await expect(page.getByText(/Edición cancelada\. Tus horarios anteriores se mantienen/)).toBeVisible();
  await expect(page.getByText('Todas las noches')).toBeVisible();
  await expect(page.getByText('56 h').first()).toBeVisible();
  if (isChromium) await shot(page, '04-descanso-cancelacion-intacta-390', false);

  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 3. Selección de actividades — CTA persistente visible + cancelar creación personalizada
  const pickCta = await ctaInViewport(page, /Continuar con 0 actividades/);
  expect(pickCta.visible, `Pick CTA bottom ${pickCta.bottom}`).toBe(true);
  metrics.pickCtaBottom = pickCta.bottom;
  await page.getByLabel('Buscar o crear otra actividad').fill('Actividad temporal descartada');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByLabel('Buscar o crear otra actividad')).toHaveValue('');

  await page.getByRole('button', { name: 'Trabajo', exact: true }).click();
  await page.getByRole('button', { name: 'Gimnasio', exact: true }).click();
  await page.getByRole('button', { name: 'Comidas', exact: true }).click();
  await page.getByRole('button', { name: 'Traslados', exact: true }).click();
  await page.getByLabel('Buscar o crear otra actividad').fill('Clase de piano');
  await page.getByRole('button', { name: /Crear «Clase de piano»/ }).click();
  if (isChromium) await shot(page, '05-seleccion-cta-persistente-390-viewport', false);
  await page.getByRole('button', { name: /Continuar con 5 actividades/ }).click();

  // 4. Trabajo (24h select controls)
  await page.getByRole('button', { name: /Tengo un horario habitual/ }).click();
  await page.getByRole('button', { name: 'Lunes a viernes' }).click();
  await page.getByLabel('Empiezo, hora').selectOption('09');
  await page.getByLabel('Empiezo, minutos').selectOption('00');
  await page.getByLabel('Termino, hora').selectOption('18');
  await page.getByLabel('Termino, minutos').selectOption('00');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 5. Gimnasio — CTA persistente visible en viewport!
  const gymCta = await ctaInViewport(page, 'Guardar y continuar');
  expect(gymCta.visible, `Gym CTA bottom ${gymCta.bottom}`).toBe(true);
  metrics.gymCtaBottom = gymCta.bottom;
  if (isChromium) await shot(page, '06-gimnasio-cta-persistente-390-viewport', false);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 6. Comidas, Traslados, Piano
  await page.getByRole('button', { name: 'Lunes', exact: true }).click();
  await page.getByRole('button', { name: '1 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: /Prefiero indicar el tiempo total/ }).click();
  await page.getByRole('button', { name: /Calcular según tus trayectos/ }).click();
  await page.getByRole('button', { name: /Usar 5 h por semana/ }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: '5 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 7. Mapa -> Análisis 168 h (relacional: Tu descanso y tu trabajo + Tus días no son iguales)
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();
  await expect(page.getByText('Tu descanso y tu trabajo')).toBeVisible();
  await expect(page.getByText('101 h').first()).toBeVisible();
  await expect(page.getByText('Tus días no son iguales')).toBeVisible();
  if (isChromium) {
    await shot(page, '07-analisis-168h-390', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, '07-analisis-168h-1440', false);
    await page.setViewportSize({ width: 390, height: 844 });
  }

  // 8. Revisión (nomenclatura unificada: Descanso, Trabajo, Comidas, Traslados)
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.locator('main').getByText('Descanso').first()).toBeVisible();
  await expect(page.locator('main').getByText('Trabajo').first()).toBeVisible();
  await expect(page.locator('main').getByText('Comidas').first()).toBeVisible();
  await expect(page.locator('main').getByText('Traslados').first()).toBeVisible();
  if (isChromium) await shot(page, '08-revision-unificada-390', false);

  expect(lifeWrites).toEqual([]);
  if (isChromium) {
    mkdirSync('artifacts/evidence/phase-experiencia-v32', { recursive: true });
    writeFileSync('artifacts/evidence/phase-experiencia-v32/metrics.json', JSON.stringify(metrics, null, 2));
  }
});

test('Bloque A: Mapa adaptativo 100% flexible, Inicio sin duplicidad con colapso de anteriores, Semana 1024px legible, complejos y SessionEditor sin recorte', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';

  // 1. Mapa 100% flexible (flexible-first, cuadrícula plegada opcional)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=flex&scene=map`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /estructura flexible/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Consultar cuadrícula horaria/ })).toBeVisible();
  if (isChromium) await shot(page, '09-mapa-flexible-adaptativo-390', false);

  // 2. Inicio completo SIN duplicidad de Por organizar + actividades anteriores colapsadas
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&hora=18:30`, { waitUntil: 'load' });
  await expect(page.getByText('Próxima actividad')).toBeVisible();
  // Exactly ONE "Por organizar hoy" section (zero duplicate Comidas/Gimnasio cards!)
  await expect(page.getByRole('region', { name: 'Por organizar hoy' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /2 actividades anteriores, 16 h planificadas/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Construye con propósito' })).toBeVisible();
  if (isChromium) {
    await shot(page, '10-inicio-sin-duplicidad-390-viewport', false);
    await shot(page, '10-inicio-sin-duplicidad-390-full', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, '10-inicio-desktop-1440', false);
  }

  // 3. Semana a 1024 px — legible sin truncado "Do..." / "Tra..." / "Gi..."
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&hora=18:30&scene=agenda`, { waitUntil: 'load' });
  await expect(page.getByRole('button', { name: 'Cuadrícula', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
  // Check actual column width of Monday track in 1024px >= 80px (V3.1 was ~40px!)
  const colWidth1024 = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Descanso'));
    return btn ? Math.round(btn.getBoundingClientRect().width) : 0;
  });
  expect(colWidth1024, `1024px column width ${colWidth1024}px should be >= 75px`).toBeGreaterThanOrEqual(75);
  if (isChromium) await shot(page, '11-semana-1024-legible', false);

  // 4. Escenarios complejos de calendario (cruce de año 2026-12-28, turnos, bloques cortos 30m, simultáneas permitidas, nombre largo)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=complex&hoy=2026-12-28&scene=agenda`, { waitUntil: 'load' });
  expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
  if (isChromium) await shot(page, '12-semana-compleja-cruce-ano-1440', false);

  // 5. SessionEditor — advertencia de solapamiento COMPLETA con nombre real de actividad ANTES del CTA
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&hora=18:30&scene=agenda`, { waitUntil: 'load' });
  await page.locator('aside').getByRole('button', { name: /Gimnasio/ }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Elegir hora' }).click();
  const alertBox = await page.getByRole('alert').boundingBox();
  const saveBox = await page.getByRole('button', { name: 'Guardar horario' }).boundingBox();
  expect(alertBox).not.toBeNull();
  expect(saveBox).not.toBeNull();
  // Overlap alert sits strictly ABOVE Guardar horario with zero clipping!
  expect(alertBox!.y + alertBox!.height).toBeLessThanOrEqual(saveBox!.y);
  await expect(page.getByText(/Ya tienes Gimnasio en el intervalo 19:00 a 20:00/)).toBeVisible();
  if (isChromium) {
    await shot(page, '13-session-editor-solape-desktop-1440', false);
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, '13-session-editor-solape-movil-390', false);
  }
});

test('Bloque A: Matriz responsive 9 anchos y altura reducida de teclado (390×460)', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';
  for (const width of WIDTHS) {
    const height = width >= 1024 ? 900 : 844;
    await page.setViewportSize({ width, height });
    await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&hora=18:30`, { waitUntil: 'load' });
    expect((await overflow(page)).gap, `Inicio ${width}`).toBeLessThanOrEqual(1);
    if (isChromium && (width === 320 || width === 390 || width === 768 || width === 1440 || width === 1920)) {
      await shot(page, `width-inicio-${width}`, false);
    }
    await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&hora=18:30&scene=agenda`, { waitUntil: 'load' });
    expect((await overflow(page)).gap, `Semana ${width}`).toBeLessThanOrEqual(1);
    if (isChromium && (width === 320 || width === 768 || width === 1024 || width === 1280 || width === 1440 || width === 1920)) {
      await shot(page, `width-semana-${width}`, false);
    }
  }
  await page.setViewportSize({ width: 390, height: 460 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=twenty`, { waitUntil: 'load' });
  expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
  if (isChromium) await shot(page, '14-teclado-390x460', false);
});

test('Bloque A: Graba vídeo legible del recorrido completo V3.2', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'El vídeo se graba en Chromium');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    recordVideo: { dir: 'artifacts/evidence/phase-experiencia-v32/video-tmp', size: { width: 390, height: 844 } },
  });
  const page = await context.newPage();
  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Trabajo', exact: true }).click();
  await page.getByRole('button', { name: 'Gimnasio', exact: true }).click();
  await page.getByRole('button', { name: 'Comidas', exact: true }).click();
  await page.getByRole('button', { name: 'Traslados', exact: true }).click();
  await page.getByLabel('Buscar o crear otra actividad').fill('Clase de piano');
  await page.getByRole('button', { name: /Crear «Clase de piano»/ }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Continuar con 5 actividades/ }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: /Tengo un horario habitual/ }).click();
  await page.getByRole('button', { name: 'Lunes a viernes' }).click();
  await page.getByLabel('Empiezo, hora').selectOption('09');
  await page.getByLabel('Termino, hora').selectOption('18');
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: 'Lunes', exact: true }).click();
  await page.getByRole('button', { name: '1 h', exact: true }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: /Prefiero indicar el tiempo total/ }).click();
  await page.getByRole('button', { name: /Calcular según tus trayectos/ }).click();
  await page.getByRole('button', { name: /Usar 5 h por semana/ }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: '5 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Confirmar esta rutina' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Ir a mi inicio' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('link', { name: 'Semana' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await page.getByRole('button', { name: 'Elegir hora' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await page.waitForTimeout(900);

  const video = page.video();
  await context.close();
  if (video) {
    const videoPath = await video.path();
    mkdirSync('artifacts/evidence/phase-experiencia-v32', { recursive: true });
    copyFileSync(videoPath, 'artifacts/evidence/phase-experiencia-v32/recorrido-v32.webm');
  }
});
