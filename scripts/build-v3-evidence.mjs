import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'artifacts/evidence/phase-experiencia-v3');
const V3 = path.join(OUT, 'shots');
const V21 = path.join(ROOT, 'artifacts/evidence/phase-experiencia-v21', 'shots');

function rel(filePath) {
  return path.relative(OUT, filePath).split(path.sep).join('/');
}

function imgTag(absPath, alt) {
  if (!existsSync(absPath)) {
    return `<div class="missing">Falta ${path.basename(absPath)}</div>`;
  }
  return `<img src="${rel(absPath)}" alt="${alt}" />`;
}

function compareSlide(title, subtitle, v21File, v3File, wide = false) {
  const cls = wide ? 'compareGrid compareWide' : 'compareGrid';
  return `
  <section class="slide">
    <header class="slideHead">
      <span class="tag">Comparativa V2.1 frente a V3</span>
      <h2>${title}</h2>
      <p>${subtitle}</p>
    </header>
    <div class="${cls}">
      <figure class="shotBox">
        <figcaption class="badgeOld">V2.1 anterior</figcaption>
        <div class="imgFrame">${imgTag(path.join(V21, v21File), `V2.1 ${title}`)}</div>
      </figure>
      <figure class="shotBox shotBoxNew">
        <figcaption class="badgeNew">V3 actual</figcaption>
        <div class="imgFrame">${imgTag(path.join(V3, v3File), `V3 ${title}`)}</div>
      </figure>
    </div>
  </section>`;
}

function gallerySlide(tag, title, subtitle, items, cols = 4) {
  const cards = items
    .map(
      ([file, label]) => `
      <figure class="shotBox">
        <div class="imgFrame">${imgTag(path.join(V3, file), label)}</div>
        <figcaption class="cap">${label}</figcaption>
      </figure>`,
    )
    .join('');
  return `
  <section class="slide">
    <header class="slideHead">
      <span class="tag">${tag}</span>
      <h2>${title}</h2>
      <p>${subtitle}</p>
    </header>
    <div class="gallery" style="--cols: ${cols}">
      ${cards}
    </div>
  </section>`;
}

function heroDesktopSlide(tag, title, subtitle, file, label) {
  return `
  <section class="slide">
    <header class="slideHead">
      <span class="tag">${tag}</span>
      <h2>${title}</h2>
      <p>${subtitle}</p>
    </header>
    <figure class="shotBox shotBoxDesktop">
      <div class="imgFrame">${imgTag(path.join(V3, file), label)}</div>
      <figcaption class="cap">${label}</figcaption>
    </figure>
  </section>`;
}

const slides = [
  `
  <section class="slide cover">
    <div class="coverInner">
      <div class="coverBrand">
        <img src="../apps/web/public/brand/mk-shield.png" alt="" width="44" height="47" />
        <span>MAXIMUS KRATOS</span>
      </div>
      <p class="tag">Entrega visual V3 · Prototipo aislado en /prototipos/experiencia</p>
      <h1>Premium Product Experience</h1>
      <p class="coverLead">
        Evolución visual, editorial e interactiva sobre los contratos de V2.1 en la rama <code>life/foundation-progression</code>.
        Sin integración en <code>/fundacion</code>, sin escrituras reales a Life y pendiente de aceptación humana.
      </p>
      <div class="coverStats">
        <div><strong>41 / 41</strong><span>Pruebas Vitest en verde</span></div>
        <div><strong>Chromium + WebKit</strong><span>Recorrido completo y accesibilidad</span></div>
        <div><strong>9 anchos</strong><span>320 a 1920 px sin desborde</span></div>
        <div><strong>0 escrituras</strong><span>Prototipo 100% aislado</span></div>
      </div>
    </div>
  </section>`,

  // Comparativas V2.1 vs V3
  compareSlide(
    'Bienvenida (390 px)',
    'Escudo real de MK, semana ilustrativa de 168 h con colores semánticos y jerarquía editorial frente a los siete rectángulos vacíos de V2.1.',
    '01-bienvenida-390.png',
    '01-bienvenida-390-viewport.png',
  ),
  compareSlide(
    'Descanso (390 px)',
    'Identidad de descanso integrada con marco de 168 h y tarjetas de selección refinadas frente a la cabecera fragmentada de V2.1.',
    '03-descanso-390.png',
    '02-descanso-modalidad-390.png',
  ),
  compareSlide(
    'Inicio en lunes (390 px)',
    'Cifra protagonista de 115 h, timeline diario con intervalos claros (00:00/07:00, 09:00/18:00) y eliminación del encabezado técnico «DE 168 H».',
    '17-inicio-lunes-390.png',
    '16-inicio-lunes-390.png',
  ),
  compareSlide(
    'Editor contextual de sesión (390 px)',
    'Hoja ajustada al contenido, accesos rápidos de hora en rejilla 3×2, día activo con contraste pleno y deltas destacados en color.',
    '20-editor-gimnasio-390.png',
    '17-editor-sesion-gimnasio-390.png',
  ),
  compareSlide(
    'Semana en escritorio (1440 px)',
    'Cuadrícula proporcional de 7 días con etiquetas alineadas arriba, navegación temporal en cabecera, anillo circular de 115 h y panel Por organizar.',
    'semana-desktop-1440.png',
    '21-semana-desktop-1440.png',
    true,
  ),

  // Lámina de Fundación (3 páginas de 4 escenas cada una)
  gallerySlide(
    'Lámina de Fundación · Parte 1',
    'Bienvenida y configuración de descanso',
    'Escenas reales a 390 px: apertura editorial, modalidad de descanso, intervalo visual de 24 h con cruce de medianoche y segundo patrón vacío «Sin configurar».',
    [
      ['01-bienvenida-390.png', '01 · Bienvenida completa'],
      ['02-descanso-modalidad-390.png', '02 · Modalidad de descanso'],
      ['03-descanso-horario-390.png', '03 · Horario habitual + 24 h'],
      ['04-descanso-patron-vacio-390.png', '04 · Segundo patrón vacío'],
    ],
    4,
  ),
  gallerySlide(
    'Lámina de Fundación · Parte 2',
    'Selección y configuración inteligente de actividades',
    'Controles adaptados a cada actividad: rejilla estable con búsqueda y personalizadas, Trabajo con horario, Gimnasio con contador y píldoras, Comidas y Traslados con calculadora.',
    [
      ['05-seleccion-actividades-390.png', '05 · Selección + personalizada'],
      ['07-trabajo-horario-390.png', '07 · Trabajo (45 h/sem)'],
      ['08-gimnasio-390.png', '08 · Gimnasio + widget vivo'],
      ['10-traslados-390.png', '10 · Traslados + calculadora'],
    ],
    4,
  ),
  gallerySlide(
    'Lámina de Fundación · Parte 3',
    'Mapa semanal, análisis de las 168 h, revisión y finalización',
    'Separación estricta de bloques con horario y flexibles, donut protagonista con 4 pestañas, revisión editable y cierre sobrio «Tu semana es el comienzo».',
    [
      ['11-mapa-semanal-390.png', '11 · Mapa semanal'],
      ['12-analisis-168h-390.png', '12 · Análisis 168 h'],
      ['13-revision-390.png', '13 · Revisión editable'],
      ['14-finalizacion-390.png', '14 · Finalización'],
    ],
    4,
  ),

  // Lámina de Inicio
  gallerySlide(
    'Lámina de Inicio',
    'Estados reales de Inicio en móvil (390 px)',
    'Día civil verificado: domingo sin trabajo, lunes con trabajo antes de preparar y lunes cotidiano con tarjeta Próxima actividad (Gimnasio 19:00 a 20:00).',
    [
      ['15-inicio-domingo-390.png', 'Domingo sin preparar (sin Trabajo)'],
      ['16-inicio-lunes-390.png', 'Lunes sin preparar (con Trabajo)'],
      ['19-inicio-cotidiano-lunes-390.png', 'Lunes preparado (Próxima actividad)'],
    ],
    3,
  ),
  heroDesktopSlide(
    'Lámina de Inicio · Escritorio',
    'Dashboard cotidiano en 1440 px',
    'Composición asimétrica deliberada con navegación lateral de miembros, Próxima actividad, Mi día y columna contextual (métricas del día, Por organizar, Esta semana).',
    '20-inicio-desktop-1440.png',
    'Inicio cotidiano preparado · 1440 × 900 px',
  ),

  // Lámina de Semana y Editores
  gallerySlide(
    'Lámina de Semana y Editores',
    'Agenda móvil modificada y editor contextual de sesión',
    'Gimnasio asignado de 19:00 a 20:00 mueve 1 h de flexible a horario (101 h → 102 h, 14 h → 13 h, 53 h sin describir) sin alterar la rutina habitual.',
    [
      ['17-editor-sesion-gimnasio-390.png', 'Editor móvil contextual (390 px)'],
      ['18-semana-movil-modificada-390.png', 'Semana móvil modificada (390 px)'],
      ['22-editor-desktop-1440.png', 'Diálogo en escritorio con aviso de solape (1440 px)'],
    ],
    3,
  ),
  heroDesktopSlide(
    'Lámina de Fundación · Escritorio',
    'Configuración de actividad con panel contextual persistente (1440 px)',
    'Rail izquierdo de recorrido, configuración protagonista al centro y panel derecho persistente con presupuesto vivo «Tu semana va tomando forma» y mapa semanal.',
    '08-gimnasio-1440.png',
    'Fundación en escritorio · Gimnasio + panel en tiempo real · 1440 × 900 px',
  ),

  // Lámina Móvil (4 anchos)
  gallerySlide(
    'Lámina Móvil',
    'Verificación responsive en 320, 360, 390 y 430 px',
    'Cero desborde horizontal medido en Chromium y WebKit, primer viewport intencional y objetivos táctiles ≥ 44 px.',
    [
      ['width-inicio-320.png', 'Inicio · 320 px'],
      ['width-inicio-360.png', 'Inicio · 360 px'],
      ['width-inicio-390.png', 'Inicio · 390 px'],
      ['width-inicio-430.png', 'Inicio · 430 px'],
    ],
    4,
  ),

  // Lámina Escritorio (4 anchos clave)
  gallerySlide(
    'Lámina Escritorio y Tablet',
    'Adaptación en 768, 1024, 1280 y 1920 px',
    'Composiciones proporcionales sin estirar la vista móvil ni dejar grandes vacíos accidentales.',
    [
      ['width-inicio-768.png', 'Inicio · 768 px'],
      ['width-semana-1024.png', 'Semana · 1024 px'],
      ['width-semana-1280.png', 'Semana · 1280 px'],
      ['width-semana-1920.png', 'Semana · 1920 px'],
    ],
    2,
  ),
];

const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Maximus Kratos V3 — Evidencia visual</title>
<style>
  @page {
    size: A4 landscape;
    margin: 0;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #0c0d10;
    color: #f3f1ed;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .slide {
    width: 297mm;
    height: 210mm;
    padding: 12mm 14mm 11mm;
    display: flex;
    flex-direction: column;
    gap: 6mm;
    background:
      radial-gradient(ellipse 70% 35% at 50% -10%, rgba(221, 184, 120, 0.08), transparent 65%),
      #0c0d10;
    overflow: hidden;
    break-after: page;
    page-break-after: always;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .slide:last-child {
    break-after: auto;
    page-break-after: auto;
  }
  .slideHead {
    flex: 0 0 auto;
    display: grid;
    gap: 1.8mm;
  }
  .tag {
    color: #ddb878;
    font-size: 9pt;
    font-weight: 600;
    letter-spacing: 0.11em;
    text-transform: uppercase;
  }
  .slideHead h2 {
    margin: 0;
    font-size: 18pt;
    font-weight: 650;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }
  .slideHead p {
    margin: 0;
    color: #a6a9b2;
    font-size: 10pt;
    line-height: 1.38;
    max-width: 245mm;
  }
  .compareGrid {
    flex: 1 1 0;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8mm;
  }
  .gallery {
    flex: 1 1 0;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr));
    grid-auto-rows: minmax(0, 1fr);
    gap: 5mm;
  }
  .shotBox {
    margin: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 3mm;
    padding: 3.5mm;
    border-radius: 12px;
    background: #14161a;
    border: 1px solid rgba(255, 255, 255, 0.08);
    overflow: hidden;
  }
  .shotBoxNew {
    border-color: rgba(221, 184, 120, 0.42);
  }
  .shotBoxDesktop {
    flex: 1 1 0;
  }
  .imgFrame {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    border-radius: 8px;
    background: #090a0d;
  }
  .imgFrame img {
    max-width: 100%;
    max-height: 100%;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
  }
  .badgeOld, .badgeNew {
    flex: 0 0 auto;
    align-self: flex-start;
    padding: 1.2mm 3mm;
    border-radius: 999px;
    font-size: 8.5pt;
    font-weight: 600;
  }
  .badgeOld {
    background: rgba(255, 255, 255, 0.08);
    color: #a6a9b2;
  }
  .badgeNew {
    background: rgba(221, 184, 120, 0.16);
    color: #ddb878;
  }
  .cap {
    flex: 0 0 auto;
    font-size: 8.8pt;
    color: #c7c9d1;
    text-align: center;
    font-weight: 500;
  }
  .cover {
    justify-content: center;
    padding: 18mm 22mm;
  }
  .coverInner {
    display: grid;
    gap: 6mm;
    max-width: 230mm;
  }
  .coverBrand {
    display: inline-flex;
    align-items: center;
    gap: 4mm;
    font-size: 11pt;
    font-weight: 650;
    letter-spacing: 0.18em;
  }
  .cover h1 {
    margin: 0;
    font-size: 36pt;
    line-height: 1.04;
    letter-spacing: -0.03em;
  }
  .coverLead {
    margin: 0;
    color: #a6a9b2;
    font-size: 12pt;
    line-height: 1.5;
  }
  .coverLead code {
    color: #ddb878;
    font-family: ui-monospace, SFMono-Regular, monospace;
    font-size: 10.5pt;
  }
  .coverStats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 5mm;
    margin-top: 4mm;
  }
  .coverStats > div {
    display: grid;
    gap: 1.5mm;
    padding: 4.5mm;
    border-radius: 12px;
    background: #14161a;
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .coverStats strong {
    font-size: 16pt;
    color: #f3f1ed;
  }
  .coverStats span {
    font-size: 8.5pt;
    color: #a6a9b2;
  }
  .missing {
    color: #e87979;
    font-size: 10pt;
  }
</style>
</head>
<body>
${slides.join('\n')}
</body>
</html>`;

mkdirSync(OUT, { recursive: true });
const htmlPath = path.join(OUT, 'laminas.html');
writeFileSync(htmlPath, html);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1122, height: 794 } });
await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });
await page.evaluate(async () => {
  await Promise.all(
    Array.from(document.images).map((img) =>
      img.complete ? Promise.resolve() : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; }),
    ),
  );
});

const pdfPath = path.join(OUT, 'MK_V3_VISUAL.pdf');
await page.pdf({
  path: pdfPath,
  format: 'A4',
  landscape: true,
  printBackground: true,
  margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
  preferCSSPageSize: true,
});

// Capture preview PNGs of slides 1, 2, 6, 8, 14 for visual verification of pagination & layout
const previewDir = path.join(OUT, 'pdf-verify');
mkdirSync(previewDir, { recursive: true });
const slideCount = await page.locator('.slide').count();
for (const idx of [0, 1, 5, 7, 13]) {
  if (idx < slideCount) {
    await page.locator('.slide').nth(idx).screenshot({ path: path.join(previewDir, `slide-${idx + 1}.png`) });
  }
}

await browser.close();
console.log(`Generated ${pdfPath} with ${slideCount} slides.`);
