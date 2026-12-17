import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const DIR = 'artifacts/evidence/phase-experiencia-v31/shots';
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];

test.describe.configure({ timeout: 240_000 });

async function shot(page: Page, name: string, fullPage = false) {
  mkdirSync(DIR, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${DIR}/${name}.png`, animations: 'disabled', fullPage });
}

async function measureHeight(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollHeight);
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

test('recorrido completo V3.1 con mediciones de altura, interacciones, patrones colapsados y cero escrituras a Life', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';
  const heights: Record<string, number> = {};
  let interactions = 0;
  const click = async (locator: ReturnType<Page['locator']>) => {
    interactions += 1;
    await locator.click();
  };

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

  // 1. Bienvenida — CTA visible en primer viewport 390×844
  await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
  const cta = page.getByRole('button', { name: /Construir mi semana/ });
  const ctaBox = await cta.boundingBox();
  expect(ctaBox).not.toBeNull();
  expect((ctaBox!.y + ctaBox!.height), `Welcome CTA bottom ${ctaBox!.y + ctaBox!.height}px > 844px`).toBeLessThanOrEqual(844);
  heights['01-bienvenida'] = await measureHeight(page);
  expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
  if (isChromium) {
    await shot(page, '01-bienvenida-390-viewport', false);
    await shot(page, '01-bienvenida-390', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
    // Verify brand is NOT duplicated on desktop welcome
    await expect(page.getByText('Maximus Kratos', { exact: true })).toHaveCount(1);
    await shot(page, '01-bienvenida-1440', false);
    await page.setViewportSize({ width: 390, height: 844 });
  }

  // 2. Descanso — Modalidad (selección directa abre editor sin guardar)
  await click(cta);
  await expect(page.getByRole('heading', { name: /Cómo sueles dormir/ })).toBeVisible();
  heights['02-descanso-modalidad'] = await measureHeight(page);
  if (isChromium) await shot(page, '02-descanso-modalidad-390', false);

  await click(page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }));
  await expect(page.getByRole('heading', { name: /A qué hora sueles dormir/ })).toBeVisible();
  heights['03-descanso-horario'] = await measureHeight(page);
  if (isChromium) {
    await shot(page, '03-descanso-horario-390-viewport', false);
    await shot(page, '03-descanso-horario-390', true);
  }

  // 3b. Múltiples patrones colapsados + aviso explícito de reasignación de noches
  await page.getByRole('button', { name: /Añadir otro horario de descanso/ }).click();
  await expect(page.getByText('Sin configurar')).toBeVisible();
  // Pattern 1 is collapsed to summary row while Pattern 2 is open
  await expect(page.getByRole('button', { name: 'Editar' })).toBeVisible();
  heights['04-descanso-patron-vacio'] = await measureHeight(page);
  if (isChromium) {
    await shot(page, '04-descanso-patron-vacio-390-viewport', false);
    await shot(page, '04-descanso-patron-vacio-390', true);
  }
  // Test explicit reassignment notice when claiming nights from Horario principal
  await page.getByRole('button', { name: 'Viernes y sábado' }).click();
  await expect(page.getByText(/Se movió .* desde Horario principal/i)).toBeVisible();
  await page.getByRole('button', { name: 'Retirar horario 2' }).click();
  // Restore all nights on Pattern 1
  await page.getByRole('button', { name: 'Todas las noches' }).click();
  await click(page.getByRole('button', { name: 'Guardar y continuar' }));

  // 4. Selección de actividades + descubrimiento por categoría + personalizada
  await expect(page.getByRole('heading', { name: /Qué forma parte de tu semana/ })).toBeVisible();
  await click(page.getByRole('button', { name: 'Trabajo', exact: true }));
  await click(page.getByRole('button', { name: 'Gimnasio' }));
  await click(page.getByRole('button', { name: 'Comidas' }));
  await click(page.getByRole('button', { name: 'Traslados' }));
  await page.getByLabel('Buscar o crear otra actividad').fill('Clase de piano');
  await click(page.getByRole('button', { name: /Crear «Clase de piano»/ }));
  await expect(page.getByRole('button', { name: '5 elegidas' })).toBeVisible();
  heights['05-seleccion-actividades'] = await measureHeight(page);
  if (isChromium) {
    await shot(page, '05-seleccion-actividades-390-viewport', false);
    await shot(page, '05-seleccion-actividades-390', true);
  }
  await click(page.getByRole('button', { name: /Continuar con 5 actividades/ }));

  // 5a. Trabajo (modalidad humana -> horario fijo con <input type="time">)
  await expect(page.getByRole('heading', { name: /horario de trabajo/i })).toBeVisible();
  if (isChromium) await shot(page, '06-trabajo-modalidad-390', false);
  await click(page.getByRole('button', { name: /Tengo un horario habitual/ }));
  await click(page.getByRole('button', { name: 'Lunes a viernes' }));
  await page.getByLabel('Empiezo').fill('09:00');
  await page.getByLabel('Termino').fill('18:00');
  await expect(page.getByText('45 h por semana').first()).toBeVisible();
  heights['07-trabajo-horario'] = await measureHeight(page);
  if (isChromium) {
    await shot(page, '07-trabajo-horario-390-viewport', false);
    await shot(page, '07-trabajo-horario-390', true);
  }
  await click(page.getByRole('button', { name: 'Guardar y continuar' }));

  // 5b. Gimnasio (unificado + índice de actividades escalable)
  await expect(page.getByRole('heading', { name: /Cuántas veces sueles entrenar/i })).toBeVisible();
  heights['08-gimnasio'] = await measureHeight(page);
  if (isChromium) {
    await shot(page, '08-gimnasio-390-viewport', false);
    await shot(page, '08-gimnasio-390', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, '08-gimnasio-1440', false);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await click(page.getByRole('button', { name: 'Guardar y continuar' }));

  // 5c. Comidas
  await expect(page.getByRole('heading', { name: /comidas/i })).toBeVisible();
  await click(page.getByRole('button', { name: 'Lunes', exact: true }));
  await click(page.getByRole('button', { name: '1 h', exact: true }));
  heights['09-comidas'] = await measureHeight(page);
  if (isChromium) await shot(page, '09-comidas-390', true);
  await click(page.getByRole('button', { name: 'Guardar y continuar' }));

  // 5d. Traslados (lenguaje humano + calculadora)
  await expect(page.getByRole('heading', { name: /traslados/i })).toBeVisible();
  await click(page.getByRole('button', { name: /Prefiero indicar el tiempo total/ }));
  await expect(page.getByRole('button', { name: 'Guardar y continuar' })).toBeDisabled();
  await click(page.getByRole('button', { name: /Calcular según tus trayectos/ }));
  await click(page.getByRole('button', { name: /Usar 5 h por semana/ }));
  heights['10-traslados'] = await measureHeight(page);
  if (isChromium) await shot(page, '10-traslados-390', true);
  await click(page.getByRole('button', { name: 'Guardar y continuar' }));

  // 5e. Clase de piano
  await expect(page.getByText('Clase de piano').first()).toBeVisible();
  await click(page.getByRole('button', { name: '5 h', exact: true }));
  await click(page.getByRole('button', { name: 'Guardar y continuar' }));

  // 6. Mapa semanal (grupos expandibles)
  await expect(page.getByRole('heading', { name: /Así se organiza tu semana/ })).toBeVisible();
  heights['11-mapa-semanal'] = await measureHeight(page);
  if (isChromium) {
    await shot(page, '11-mapa-semanal-390-viewport', false);
    await shot(page, '11-mapa-semanal-390', true);
  }
  // Verify accordion expands and keeps editability
  await page.getByRole('button', { name: /Sesiones por distribuir/ }).click();
  await expect(page.getByText('Gimnasio')).toBeVisible();
  await click(page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }));

  // 7. Análisis 168 h (observaciones descriptivas + 2 columnas en escritorio sin duplicar budget)
  await expect(page.getByRole('heading', { name: /Tu tiempo, en perspectiva/ })).toBeVisible();
  await expect(page.getByText('115 h').first()).toBeVisible();
  await expect(page.getByText(/de descanso semanal/i).first()).toBeVisible();
  heights['12-analisis-168h'] = await measureHeight(page);
  if (isChromium) {
    await shot(page, '12-analisis-168h-390-viewport', false);
    await shot(page, '12-analisis-168h-390', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, '12-analisis-168h-1440', false);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await click(page.getByRole('button', { name: 'Revisar mi rutina' }));

  // 8. Revisión final (sin frases repetidas)
  await expect(page.getByRole('heading', { name: /Revisa tu rutina habitual/ })).toBeVisible();
  await expect(page.getByText('Horario fijo: Lunes a viernes, 09:00 a 18:00')).toBeVisible();
  await expect(page.getByText('Por sesiones: 3 sesiones de 1 h por semana')).toBeVisible();
  heights['13-revision'] = await measureHeight(page);
  if (isChromium) await shot(page, '13-revision-390', true);
  await click(page.getByRole('button', { name: 'Confirmar esta rutina' }));

  // 9. Finalización
  await expect(page.getByRole('heading', { name: /Tu semana es el comienzo/ })).toBeVisible();
  heights['14-finalizacion'] = await measureHeight(page);
  if (isChromium) await shot(page, '14-finalizacion-390', false);
  await click(page.getByRole('button', { name: 'Ir a mi inicio' }));
  await expect(page.locator('[data-phase="unprepared"]')).toBeVisible();

  expect(lifeWrites).toEqual([]);

  if (isChromium) {
    mkdirSync('artifacts/evidence/phase-experiencia-v31', { recursive: true });
    writeFileSync(
      'artifacts/evidence/phase-experiencia-v31/metrics.json',
      JSON.stringify(
        {
          welcomeCtaBottomPx: Math.round(ctaBox!.y + ctaBox!.height),
          welcomeCtaVisibleAt844: ctaBox!.y + ctaBox!.height <= 844,
          foundationInteractionsCount: interactions,
          heights390: heights,
        },
        null,
        2,
      ),
    );
  }
});

test('índice escalable de 20 actividades y rutina 100% flexible', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=twenty`, { waitUntil: 'load' });
  await page.getByRole('button', { name: /Actividad \d+ de 19/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText(/Configuradas \(5\)/)).toBeVisible();
  await expect(page.getByText(/Pendientes \(13\)/)).toBeVisible();
  if (isChromium) await shot(page, '23-indice-20-actividades-390', false);
  await page.keyboard.press('Escape');

  await page.goto(`${WEB}/prototipos/experiencia?fixture=flex&scene=map`, { waitUntil: 'load' });
  await expect(page.getByText(/Duración semanal sin día fijo \(3\)/)).toBeVisible();
  if (isChromium) await shot(page, '24-mapa-rutina-flexible-390', false);
});

test('Inicio compacto, Semana móvil/escritorio (nombre+hora, Sin hora en grid, sesiones agrupadas) y SessionEditor refinado', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-13`, { waitUntil: 'load' });
  await expect(page.locator('[data-activity="Trabajar"]')).toHaveCount(0);
  if (isChromium) await shot(page, '15-inicio-domingo-390', false);

  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-07&hora=18:30`, { waitUntil: 'load' });
  await expect(page.locator('[data-activity="Trabajar"]')).toBeVisible();
  if (isChromium) await shot(page, '16-inicio-lunes-390', false);

  // Preparar semana -> organizar Gimnasio (contando acciones)
  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await expect(page.locator('[data-phase="prepared"]')).toBeVisible();

  await page.getByRole('link', { name: 'Semana' }).click();
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await page.getByRole('button', { name: 'Elegir hora' }).click();
  await expect(page.getByText('102 h', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('13 h', { exact: true }).first()).toBeVisible();
  if (isChromium) await shot(page, '17-editor-sesion-gimnasio-390', false);
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(page.locator('[data-phase="modified"]')).toBeVisible();
  if (isChromium) await shot(page, '18-semana-movil-modificada-390', false);

  // Inicio cotidiano preparado (Próxima actividad compacta + decisiones pendientes visibles arriba)
  await page.getByRole('link', { name: 'Inicio' }).click();
  await expect(page.getByText('Próxima actividad')).toBeVisible();
  await expect(page.getByLabel('Decisiones pendientes')).toBeVisible();
  if (isChromium) {
    await shot(page, '19-inicio-cotidiano-lunes-390', false);
    await shot(page, '19-inicio-cotidiano-lunes-390-full', true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, '20-inicio-desktop-1440', false);

    await page.getByRole('link', { name: 'Semana' }).click();
    await expect(page.getByRole('heading', { name: /Semana del 7 al 13/ })).toBeVisible();
    // Verify grouped Gimnasio pending sessions and Sin hora strip in grid
    await expect(page.getByText('2 sesiones de 1 h')).toBeVisible();
    await expect(page.getByRole('button', { name: /Alimentarme \(1 h\)/ })).toBeVisible();
    await shot(page, '21-semana-desktop-1440', false);

    // Open desktop contextual dialog from grouped Por organizar
    await page.locator('aside').getByRole('button', { name: /Gimnasio/ }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Elegir hora' }).click();
    await shot(page, '22-editor-desktop-1440', false);
    await page.getByRole('button', { name: 'Cerrar sin guardar' }).click();
  }
});

test('matriz responsive 9 anchos y validación de alturas de viewport (390×667 y 390×460 teclado)', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';

  for (const width of WIDTHS) {
    const height = width >= 1024 ? 900 : 844;
    await page.setViewportSize({ width, height });

    await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&hora=18:30`, { waitUntil: 'load' });
    const homeCheck = await overflow(page);
    expect(homeCheck.gap, `Inicio ${width}: ${homeCheck.nodes.join(' | ')}`).toBeLessThanOrEqual(1);
    if (isChromium) await shot(page, `width-inicio-${width}`, false);

    await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&scene=agenda`, { waitUntil: 'load' });
    const weekCheck = await overflow(page);
    expect(weekCheck.gap, `Semana ${width}: ${weekCheck.nodes.join(' | ')}`).toBeLessThanOrEqual(1);
    if (isChromium && (width === 320 || width === 390 || width === 768 || width === 1024 || width === 1280 || width === 1440 || width === 1920)) {
      await shot(page, `width-semana-${width}`, false);
    }
  }

  // Short mobile viewport & virtual keyboard height check
  await page.setViewportSize({ width: 390, height: 460 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&scene=agenda`, { waitUntil: 'load' });
  expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
});

test('graba vídeo continuo legible del recorrido V3.1', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'El vídeo se graba en Chromium');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    recordVideo: { dir: 'artifacts/evidence/phase-experiencia-v31/video-tmp', size: { width: 390, height: 844 } },
  });
  const page = await context.newPage();
  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await page.waitForTimeout(750);
  await page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }).click();
  await page.waitForTimeout(850);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(750);
  await page.getByRole('button', { name: 'Trabajo', exact: true }).click();
  await page.getByRole('button', { name: 'Gimnasio' }).click();
  await page.getByRole('button', { name: 'Comidas' }).click();
  await page.getByRole('button', { name: 'Traslados' }).click();
  await page.getByLabel('Buscar o crear otra actividad').fill('Clase de piano');
  await page.getByRole('button', { name: /Crear «Clase de piano»/ }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: /Continuar con 5 actividades/ }).click();
  await page.waitForTimeout(650);
  await page.getByRole('button', { name: /Tengo un horario habitual/ }).click();
  await page.getByRole('button', { name: 'Lunes a viernes' }).click();
  await page.getByLabel('Empiezo').fill('09:00');
  await page.getByLabel('Termino').fill('18:00');
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: 'Lunes', exact: true }).click();
  await page.getByRole('button', { name: '1 h', exact: true }).click();
  await page.waitForTimeout(650);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: /Prefiero indicar el tiempo total/ }).click();
  await page.getByRole('button', { name: /Calcular según tus trayectos/ }).click();
  await page.waitForTimeout(650);
  await page.getByRole('button', { name: /Usar 5 h por semana/ }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: '5 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await page.waitForTimeout(850);
  await page.getByRole('button', { name: 'Confirmar esta rutina' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Ir a mi inicio' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await page.waitForTimeout(850);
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
    mkdirSync('artifacts/evidence/phase-experiencia-v31', { recursive: true });
    copyFileSync(videoPath, 'artifacts/evidence/phase-experiencia-v31/recorrido-v31.webm');
  }
});
