import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'artifacts/evidence/phase-experiencia-v31');
const V31 = path.join(OUT, 'shots');
const V3 = path.join(ROOT, 'artifacts/evidence/phase-experiencia-v3', 'shots');

function rel(filePath) {
  return path.relative(OUT, filePath).split(path.sep).join('/');
}

function imgTag(absPath, alt) {
  if (!existsSync(absPath)) {
    return `<div class="missing">Falta ${path.basename(absPath)}</div>`;
  }
  return `<img src="${rel(absPath)}" alt="${alt}" />`;
}

function compareSlide(title, subtitle, v3File, v31File, note = '') {
  return `
  <section class="slide">
    <header class="slideHead">
      <span class="tag">Comparativa V3 frente a V3.1</span>
      <h2>${title}</h2>
      <p>${subtitle}</p>
    </header>
    <div class="compareGrid">
      <figure class="shotBox">
        <figcaption class="badgeOld">V3 anterior</figcaption>
        <div class="imgFrame">${imgTag(path.join(V3, v3File), `V3 ${title}`)}</div>
      </figure>
      <figure class="shotBox shotBoxNew">
        <figcaption class="badgeNew">V3.1 refinado${note ? ` · ${note}` : ''}</figcaption>
        <div class="imgFrame">${imgTag(path.join(V31, v31File), `V3.1 ${title}`)}</div>
      </figure>
    </div>
  </section>`;
}

function gallerySlide(tag, title, subtitle, items, cols = 4) {
  const cards = items
    .map(
      ([file, label]) => `
      <figure class="shotBox">
        <div class="imgFrame">${imgTag(path.join(V31, file), label)}</div>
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

const slides = [
  `
  <section class="slide cover">
    <div class="coverInner">
      <div class="coverBrand">
        <img src="../apps/web/public/brand/mk-shield.png" alt="" width="44" height="47" />
        <span>MAXIMUS KRATOS</span>
      </div>
      <p class="tag">Entrega visual V3.1 · Experience Refinement & Methodological Excellence</p>
      <h1>Refinamiento de interacción sobre Human Mastery</h1>
      <p class="coverLead">
        Comparativas directas V3 frente a V3.1 con datos idénticos sobre <code>life/foundation-progression</code>.
        Capturas reales de primer viewport y página completa, sin integración en <code>/fundacion</code> y pendiente de aceptación humana.
      </p>
      <div class="coverStats">
        <div><strong>−20% a −36%</strong><span>Altura en escenas móviles clave</span></div>
        <div><strong>100% visible</strong><span>CTA Bienvenida en 390 × 844 px</span></div>
        <div><strong>78 / 78 Vitest</strong><span>12 suites incl. rutas compartidas</span></div>
        <div><strong>Chromium + WebKit</strong><span>9 anchos + 0 escrituras a Life</span></div>
      </div>
    </div>
  </section>`,

  // Comparativas V3 vs V3.1 (datos idénticos)
  compareSlide(
    'Bienvenida móvil — Primer viewport (390 × 844 px)',
    'V3 dejaba el CTA cortado bajo el pliegue. V3.1 presenta narrativa, CTA principal y visualización de 168 h completos dentro del primer viewport.',
    '01-bienvenida-390-viewport.png',
    '01-bienvenida-390-viewport.png',
    'CTA 100% visible',
  ),
  compareSlide(
    'Bienvenida escritorio (1440 × 900 px)',
    'Eliminación de marca duplicada y del rail prematuro: composición editorial de 2 columnas con narrativa a la izquierda y 168 h a la derecha.',
    '01-bienvenida-1440.png',
    '01-bienvenida-1440.png',
    '2 columnas editoriales',
  ),
  compareSlide(
    'Múltiples patrones de descanso (390 px)',
    'Reducción de 1.800 px a 1.150 px (−36%): patrón principal colapsado en resumen, un único editor activo, reloj unificado y presupuesto integrado.',
    '04-descanso-patron-vacio-390.png',
    '04-descanso-patron-vacio-390.png',
    '−650 px',
  ),
  compareSlide(
    'Configuración inteligente — Gimnasio (390 px)',
    'Propuesta inline, total semanal unificado en WeeklyTimeBudget sin doble tarjeta e índice escalable accesible desde el progreso superior.',
    '08-gimnasio-390.png',
    '08-gimnasio-390.png',
    '−258 px',
  ),
  compareSlide(
    'Análisis de las 168 horas en escritorio (1440 × 900 px)',
    'Rail alineado a 5 etapas, eliminación del widget lateral duplicado, 2 columnas equilibradas y observaciones descriptivas derivadas del dominio.',
    '12-analisis-168h-1440.png',
    '12-analisis-168h-1440.png',
    '2 columnas + observaciones',
  ),
  compareSlide(
    'Revisión final (390 px)',
    'Un único resumen semántico por actividad: desaparecen las concatenaciones repetidas (09:00 a 18:00 dos veces, «cualquier día», etc.).',
    '13-revision-390.png',
    '13-revision-390.png',
    'Cero repeticiones',
  ),
  compareSlide(
    'Inicio cotidiano preparado — Primer viewport (390 × 844 px)',
    'Tarjeta Próxima actividad más compacta y franja inmediata «Por organizar» visible arriba, sin obligar a recorrer todo el timeline.',
    '19-inicio-cotidiano-lunes-390.png',
    '19-inicio-cotidiano-lunes-390.png',
    'Acciones en 1er viewport',
  ),
  compareSlide(
    'Semana móvil modificada — Primer viewport (390 × 844 px)',
    'Cabecera reducida de ~380 px a ~215 px: toda la jornada del lunes (00:00 a 24:00) más «Sin hora fija» queda visible al abrir Semana.',
    '18-semana-movil-modificada-390.png',
    '18-semana-movil-modificada-390.png',
    '+165 px de agenda',
  ),
  compareSlide(
    'Semana en escritorio (1440 × 900 px)',
    'Eventos con nombre e intervalo horario, franja «Sin hora» interactiva en la cuadrícula y sesiones pendientes agrupadas en «Por organizar».',
    '21-semana-desktop-1440.png',
    '21-semana-desktop-1440.png',
    'Nombre+hora y agrupación',
  ),

  // Vistas de primer viewport en Fundación (evidencia real de qué ve la persona)
  gallerySlide(
    'Primer viewport móvil (390 × 844 px) · Fundación',
    'Qué ve la persona sin hacer scroll en decisiones clave',
    'Comprobación explícita de primer viewport en Descanso, Selección (descubrimiento por categorías), Trabajo y Gimnasio.',
    [
      ['03-descanso-horario-390-viewport.png', 'Descanso horario · viewport'],
      ['05-seleccion-actividades-390-viewport.png', 'Selección + categorías · viewport'],
      ['07-trabajo-horario-390-viewport.png', 'Trabajo (45 h) · viewport'],
      ['08-gimnasio-390-viewport.png', 'Gimnasio · viewport'],
    ],
    4,
  ),

  // Escalabilidad y casos especiales
  gallerySlide(
    'Escalabilidad, flexibilidad y edición contextual',
    'Índice para 20 actividades, rutina 100% flexible y SessionEditor refinado',
    'Hoja contextual de estado (Activa / Pendientes / Configuradas), mapa sin bloques fijos con acordeones abiertos y editor móvil/escritorio.',
    [
      ['23-indice-20-actividades-390.png', 'Índice de 20 actividades'],
      ['24-mapa-rutina-flexible-390.png', 'Mapa rutina 100% flexible'],
      ['17-editor-sesion-gimnasio-390.png', 'SessionEditor móvil (390 px)'],
      ['22-editor-desktop-1440.png', 'SessionEditor escritorio (1440 px)'],
    ],
    4,
  ),

  // Responsive móvil y escritorio
  gallerySlide(
    'Matriz responsive · Móvil (320, 360, 390, 430 px)',
    'Cero desborde horizontal en Chromium y WebKit',
    'Primer viewport estable en los cuatro anchos móviles verificados.',
    [
      ['width-inicio-320.png', 'Inicio · 320 px'],
      ['width-inicio-360.png', 'Inicio · 360 px'],
      ['width-inicio-390.png', 'Inicio · 390 px'],
      ['width-inicio-430.png', 'Inicio · 430 px'],
    ],
    4,
  ),
  gallerySlide(
    'Matriz responsive · Tablet y Escritorio (768 a 1920 px)',
    'Composiciones deliberadas para pantallas anchas',
    'Adaptación verificada en 768, 1024, 1280 y 1920 px con cero desborde.',
    [
      ['width-semana-768.png', 'Semana · 768 px'],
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
<title>Maximus Kratos V3.1 — Evidencia visual y comparativas V3/V3.1</title>
<style>
  @page { size: A4 landscape; margin: 0; }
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
    padding: 11mm 14mm 10mm;
    display: flex;
    flex-direction: column;
    gap: 5.5mm;
    background:
      radial-gradient(ellipse 70% 35% at 50% -10%, rgba(221, 184, 120, 0.08), transparent 65%),
      #0c0d10;
    overflow: hidden;
    break-after: page;
    page-break-after: always;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .slide:last-child { break-after: auto; page-break-after: auto; }
  .slideHead { flex: 0 0 auto; display: grid; gap: 1.5mm; }
  .tag {
    color: #ddb878;
    font-size: 8.8pt;
    font-weight: 600;
    letter-spacing: 0.11em;
    text-transform: uppercase;
  }
  .slideHead h2 { margin: 0; font-size: 17.5pt; font-weight: 650; letter-spacing: -0.02em; line-height: 1.1; }
  .slideHead p { margin: 0; color: #a6a9b2; font-size: 9.8pt; line-height: 1.36; max-width: 250mm; }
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
    gap: 2.8mm;
    padding: 3.2mm;
    border-radius: 12px;
    background: #14161a;
    border: 1px solid rgba(255, 255, 255, 0.08);
    overflow: hidden;
  }
  .shotBoxNew { border-color: rgba(221, 184, 120, 0.45); }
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
    padding: 1.1mm 3mm;
    border-radius: 999px;
    font-size: 8.4pt;
    font-weight: 600;
  }
  .badgeOld { background: rgba(255, 255, 255, 0.08); color: #a6a9b2; }
  .badgeNew { background: rgba(221, 184, 120, 0.16); color: #ddb878; }
  .cap { flex: 0 0 auto; font-size: 8.6pt; color: #c7c9d1; text-align: center; font-weight: 500; }
  .cover { justify-content: center; padding: 18mm 22mm; }
  .coverInner { display: grid; gap: 6mm; max-width: 235mm; }
  .coverBrand { display: inline-flex; align-items: center; gap: 4mm; font-size: 11pt; font-weight: 650; letter-spacing: 0.18em; }
  .cover h1 { margin: 0; font-size: 32pt; line-height: 1.06; letter-spacing: -0.03em; }
  .coverLead { margin: 0; color: #a6a9b2; font-size: 11.5pt; line-height: 1.5; }
  .coverLead code { color: #ddb878; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 10pt; }
  .coverStats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5mm; margin-top: 3mm; }
  .coverStats > div {
    display: grid;
    gap: 1.5mm;
    padding: 4.5mm;
    border-radius: 12px;
    background: #14161a;
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .coverStats strong { font-size: 15.5pt; color: #f3f1ed; }
  .coverStats span { font-size: 8.4pt; color: #a6a9b2; }
  .missing { color: #e87979; font-size: 10pt; }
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

const pdfPath = path.join(OUT, 'MK_V31_VISUAL.pdf');
await page.pdf({
  path: pdfPath,
  format: 'A4',
  landscape: true,
  printBackground: true,
  margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
  preferCSSPageSize: true,
});

const previewDir = path.join(OUT, 'pdf-verify');
mkdirSync(previewDir, { recursive: true });
const slideCount = await page.locator('.slide').count();
for (const idx of [1, 2, 3, 7, 8, 9]) {
  if (idx < slideCount) {
    await page.locator('.slide').nth(idx).screenshot({ path: path.join(previewDir, `slide-${idx + 1}.png`) });
  }
}

await browser.close();
console.log(`Generated ${pdfPath} with ${slideCount} slides.`);
