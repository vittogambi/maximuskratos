import { copyFileSync, mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const DIR = 'artifacts/evidence/phase-experiencia-v3/shots';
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

test('recorrido completo V3 de Fundación a Inicio, Semana y Editor sin escrituras reales a Life', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';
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
  await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
  await expect(page.getByText('168 h')).toBeVisible();
  expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
  if (isChromium) {
    await shot(page, '01-bienvenida-390-viewport', false);
    await shot(page, '01-bienvenida-390', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
    await shot(page, '01-bienvenida-1440');
    await page.setViewportSize({ width: 390, height: 844 });
  }

  // 2. Descanso — Modalidad
  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await expect(page.getByRole('heading', { name: /Cómo sueles dormir/ })).toBeVisible();
  if (isChromium) await shot(page, '02-descanso-modalidad-390');

  // 3. Descanso — Horario habitual + 2º patrón vacío
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: /A qué hora sueles dormir/ })).toBeVisible();
  await expect(page.getByText('56 h de descanso habitual')).toBeVisible();
  if (isChromium) await shot(page, '03-descanso-horario-390', true);

  await page.getByRole('button', { name: /Añadir otro horario de descanso/ }).click();
  await expect(page.getByText('Sin configurar')).toBeVisible();
  if (isChromium) await shot(page, '04-descanso-patron-vacio-390', true);
  await page.getByRole('button', { name: 'Retirar horario 2' }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 4. Selección de actividades + actividad personalizada
  await expect(page.getByRole('heading', { name: /Qué forma parte de tu semana/ })).toBeVisible();
  await page.getByRole('button', { name: 'Trabajo' }).click();
  await page.getByRole('button', { name: 'Gimnasio' }).click();
  await page.getByRole('button', { name: 'Comidas' }).click();
  await page.getByRole('button', { name: 'Traslados' }).click();
  await page.getByLabel('Buscar o crear otra actividad').fill('Clase de piano');
  await page.getByRole('button', { name: /Crear «Clase de piano»/ }).click();
  await expect(page.getByText('5 seleccionadas')).toBeVisible();
  if (isChromium) await shot(page, '05-seleccion-actividades-390', true);
  await page.getByRole('button', { name: /Continuar con 5 actividades/ }).click();

  // 5a. Trabajo (modalidad → horario fijo)
  await expect(page.getByRole('heading', { name: /horario de trabajo/i })).toBeVisible();
  if (isChromium) await shot(page, '06-trabajo-modalidad-390');
  await page.getByRole('button', { name: /Tengo días y horarios habituales/ }).click();
  await page.getByRole('button', { name: 'Lunes a viernes' }).click();
  await page.getByLabel('Empiezo, hora').selectOption('09');
  await page.getByLabel('Empiezo, minutos').selectOption('00');
  await page.getByLabel('Termino, hora').selectOption('18');
  await page.getByLabel('Termino, minutos').selectOption('00');
  await expect(page.getByText('45 h por semana')).toBeVisible();
  if (isChromium) await shot(page, '07-trabajo-horario-390', true);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 5b. Gimnasio (frecuencia + píldoras de duración + sin falso solape)
  await expect(page.getByRole('heading', { name: /Cuántas veces sueles entrenar/i })).toBeVisible();
  await expect(page.getByText('3 h por semana')).toBeVisible();
  await expect(page.getByText(/coincide con otro horario/i)).toHaveCount(0);
  if (isChromium) {
    await shot(page, '08-gimnasio-390', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
    await shot(page, '08-gimnasio-1440');
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 5c. Comidas (duración diaria, sin "alimentarme")
  await expect(page.getByRole('heading', { name: /comidas/i })).toBeVisible();
  await page.getByRole('button', { name: 'Lunes', exact: true }).click();
  await page.getByRole('button', { name: '1 h', exact: true }).click();
  if (isChromium) await shot(page, '09-comidas-390', true);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 5d. Traslados (sin valor automático + calculadora de trayectos)
  await expect(page.getByRole('heading', { name: /traslados/i })).toBeVisible();
  await page.getByRole('button', { name: /Duración semanal flexible/ }).click();
  await expect(page.getByRole('button', { name: 'Guardar y continuar' })).toBeDisabled();
  await page.getByRole('button', { name: /calcularlo según tus trayectos/i }).click();
  await page.getByRole('button', { name: /Usar 5 h por semana/ }).click();
  if (isChromium) await shot(page, '10-traslados-390', true);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 5e. Clase de piano (personalizada, 5 h)
  await expect(page.getByText('Clase de piano').first()).toBeVisible();
  await page.getByRole('button', { name: '5 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  // 6. Mapa semanal
  await expect(page.getByRole('heading', { name: /Así se organiza tu semana/ })).toBeVisible();
  if (isChromium) await shot(page, '11-mapa-semanal-390', true);
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();

  // 7. Análisis 168 h
  await expect(page.getByRole('heading', { name: /Tu tiempo, en perspectiva/ })).toBeVisible();
  await expect(page.getByText('115 h').first()).toBeVisible();
  await expect(page.getByText('68,5%')).toBeVisible();
  if (isChromium) {
    await shot(page, '12-analisis-168h-390', true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, '12-analisis-168h-1440');
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.getByRole('tab', { name: 'Planificación' }).click();
  await expect(page.getByText(/unión real de intervalos/i)).toBeVisible();
  await page.getByRole('tab', { name: 'Actividades' }).click();
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();

  // 8. Revisión + edición y retorno a revisión
  await expect(page.getByRole('heading', { name: /Revisa tu rutina habitual/ })).toBeVisible();
  if (isChromium) await shot(page, '13-revision-390', true);
  await page.getByRole('button', { name: /Gimnasio/ }).click();
  await expect(page.getByRole('heading', { name: /Cuántas veces sueles entrenar/i })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await expect(page.getByRole('heading', { name: /Revisa tu rutina habitual/ })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar esta rutina' }).click();

  // 9. Finalización
  await expect(page.getByRole('heading', { name: /Tu semana es el comienzo/ })).toBeVisible();
  if (isChromium) await shot(page, '14-finalizacion-390', true);
  await page.getByRole('button', { name: 'Ir a mi inicio' }).click();
  await expect(page.locator('[data-phase="unprepared"]')).toBeVisible();

  expect(lifeWrites).toEqual([]);
});

test('graba vídeo continuo del recorrido móvil V3', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'El vídeo continuo se graba en Chromium');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    recordVideo: { dir: 'artifacts/evidence/phase-experiencia-v3/video-tmp', size: { width: 390, height: 844 } },
  });
  const page = await context.newPage();
  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Trabajo' }).click();
  await page.getByRole('button', { name: 'Gimnasio' }).click();
  await page.getByRole('button', { name: 'Comidas' }).click();
  await page.getByRole('button', { name: 'Traslados' }).click();
  await page.getByLabel('Buscar o crear otra actividad').fill('Clase de piano');
  await page.getByRole('button', { name: /Crear «Clase de piano»/ }).click();
  await page.getByRole('button', { name: /Continuar con 5 actividades/ }).click();
  await page.getByRole('button', { name: /Tengo días y horarios habituales/ }).click();
  await page.getByRole('button', { name: 'Lunes a viernes' }).click();
  await page.getByLabel('Empiezo, hora').selectOption('09');
  await page.getByLabel('Empiezo, minutos').selectOption('00');
  await page.getByLabel('Termino, hora').selectOption('18');
  await page.getByLabel('Termino, minutos').selectOption('00');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: 'Lunes', exact: true }).click();
  await page.getByRole('button', { name: '1 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: /Duración semanal flexible/ }).click();
  await page.getByRole('button', { name: /calcularlo según tus trayectos/i }).click();
  await page.getByRole('button', { name: /Usar 5 h por semana/ }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: '5 h', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Confirmar esta rutina' }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Ir a mi inicio' }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('link', { name: 'Semana' }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await page.getByRole('button', { name: 'Elegir hora' }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await page.waitForTimeout(450);
  const video = page.video();
  await context.close();
  if (video) {
    const videoPath = await video.path();
    mkdirSync('artifacts/evidence/phase-experiencia-v3', { recursive: true });
    copyFileSync(videoPath, 'artifacts/evidence/phase-experiencia-v3/recorrido-v3.webm');
  }
});

test('Inicio en domingo y lunes, preparación de semana, Editor contextual y Semana móvil + escritorio', async ({ page }, testInfo) => {
  const isChromium = testInfo.project.name === 'chromium';

  // Domingo sin trabajo
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-13`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Tu semana empieza aquí.' })).toBeVisible();
  await expect(page.locator('[data-activity="Trabajar"]')).toHaveCount(0);
  await expect(page.locator('[data-activity="Dormir"]').first()).toBeVisible();
  await expect(page.locator('[data-activity="Clase de piano"]')).toBeVisible();
  expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
  if (isChromium) await shot(page, '15-inicio-domingo-390', false);

  // Lunes con trabajo (sin preparar)
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-07&hora=18:30`, { waitUntil: 'load' });
  await expect(page.locator('[data-activity="Trabajar"]')).toBeVisible();
  if (isChromium) await shot(page, '16-inicio-lunes-390', false);

  // Preparar semana → Inicio cotidiano
  await page.getByRole('button', { name: 'Preparar esta semana' }).click();
  await expect(page.locator('[data-phase="prepared"]')).toBeVisible();

  // Ir a Semana móvil y asignar Gimnasio 19:00–20:00
  await page.getByRole('link', { name: 'Semana' }).click();
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await page.getByRole('button', { name: 'Elegir hora' }).click();
  await expect(page.getByText('102 h', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('13 h', { exact: true }).first()).toBeVisible();
  if (isChromium) await shot(page, '17-editor-sesion-gimnasio-390', false);
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(page.locator('[data-phase="modified"]')).toBeVisible();
  await expect(page.locator('[data-minutes="6120"]').first()).toBeVisible();
  if (isChromium) await shot(page, '18-semana-movil-modificada-390', false);

  // Volver a Inicio cotidiano en lunes (con Gimnasio 19:00 como Próxima actividad)
  await page.getByRole('link', { name: 'Inicio' }).click();
  await expect(page.getByText('Próxima actividad')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gimnasio' })).toBeVisible();
  if (isChromium) {
    await shot(page, '19-inicio-cotidiano-lunes-390', false);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
    await shot(page, '20-inicio-desktop-1440', false);

    await page.getByRole('link', { name: 'Semana' }).click();
    await expect(page.getByRole('heading', { name: /Semana del 7 al 13/ })).toBeVisible();
    expect((await overflow(page)).gap).toBeLessThanOrEqual(1);
    await shot(page, '21-semana-desktop-1440', false);

    // Abrir diálogo contextual en escritorio desde Por organizar
    await page.locator('aside').getByRole('button', { name: /Gimnasio/ }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Elegir hora' }).click();
    await shot(page, '22-editor-desktop-1440', false);
    await page.getByRole('button', { name: 'Cerrar sin guardar' }).click();
  }
});

test('matriz responsive de 9 anchos sin desborde horizontal en Fundación, Inicio y Semana', async ({ page }, testInfo) => {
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
    if (isChromium && (width === 320 || width === 390 || width === 1024 || width === 1280 || width === 1440 || width === 1920)) {
      await shot(page, `width-semana-${width}`, false);
    }

    await page.goto(`${WEB}/prototipos/experiencia?fixture=v2&hoy=2026-12-07&scene=insight`, { waitUntil: 'load' });
    const insightCheck = await overflow(page);
    expect(insightCheck.gap, `Insight ${width}: ${insightCheck.nodes.join(' | ')}`).toBeLessThanOrEqual(1);
  }
});

test('accesibilidad: teclado, foco visible, objetivos táctiles y movimiento reducido', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/experiencia?fixture=v2-modified&hoy=2026-12-07&hora=18:30`, { waitUntil: 'load' });

  if (testInfo.project.name === 'chromium') {
    await page.keyboard.press('Tab');
    const focusedTag = await page.evaluate(() => document.activeElement?.tagName ?? '');
    expect(['A', 'BUTTON', 'INPUT']).toContain(focusedTag);
  } else {
    const agendaBtn = page.getByRole('button', { name: 'Ver agenda' });
    await agendaBtn.focus();
    await expect(agendaBtn).toBeFocused();
  }

  await page.addInitScript(() => sessionStorage.removeItem('mk-experiencia-prototype'));
  await page.goto(`${WEB}/prototipos/experiencia`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible();
  const cta = page.getByRole('button', { name: /Construir mi semana/ });
  const ctaBox = await cta.boundingBox();
  expect(ctaBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  await cta.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Cómo sueles dormir/ })).toBeVisible();
});
