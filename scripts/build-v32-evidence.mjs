import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const HISTORY = resolve(ROOT, 'docs/historial/evidencias/phase-experiencia-v32');
const OUT = resolve(ROOT, 'artifacts/evidence/phase-experiencia-v32');
const SHOTS = resolve(OUT, 'shots');
const HISTORY_SHOTS = resolve(HISTORY, 'shots');
const V31_SHOTS = resolve(ROOT, 'artifacts/evidence/phase-experiencia-v31/shots');

function shot(name) {
  const fresh = resolve(SHOTS, name);
  if (existsSync(fresh)) return fresh;
  return resolve(HISTORY_SHOTS, name);
}

mkdirSync(OUT, { recursive: true });

function dataUri(path) {
  if (!existsSync(path)) return null;
  const buf = readFileSync(path);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function imgTag(path, caption, maxH = '130mm') {
  const uri = dataUri(path);
  if (!uri) return `<div class="missing">Falta captura: ${caption}</div>`;
  return `
    <figure class="shot">
      <div class="shot-frame"><img src="${uri}" alt="${caption}" style="max-height:${maxH};" /></div>
      <figcaption>${caption}</figcaption>
    </figure>`;
}

const slides = [
  {
    num: '01',
    kicker: 'BLOQUE A · BIENVENIDA V3.1 VS V3.2',
    title: 'Propósito específico y CTA visible sobre el pliegue',
    summary:
      'V3.2 sustituye el mensaje genérico por la explicación concreta de por qué MK comienza por las 168 horas habituales, conserva el escudo, las tres claves y la visualización semanal, y mantiene el CTA completo dentro de 390 x 844 px (bottom = 427 px).',
    body: `<div class="grid-3">
      ${imgTag(resolve(V31_SHOTS, '01-bienvenida-390.png'), 'Referencia V3.1 (390 px)', '126mm')}
      ${imgTag(shot('01-bienvenida-390-viewport.png'), 'V3.2 móvil viewport (390 x 844)', '126mm')}
      ${imgTag(shot('01-bienvenida-1440.png'), 'V3.2 escritorio equilibrado (1440 px)', '126mm')}
    </div>`,
  },
  {
    num: '02',
    kicker: 'BLOQUE A · ACCIÓN PERSISTENTE EN EDITORES LARGOS',
    title: 'CTA accesible sin recortar contenido y adaptado a teclado',
    summary:
      'Los editores de Fundación fijan su acción principal en un dock inferior con safe-area y espacio inferior reservado. A 390 x 460 (teclado virtual), el dock pasa a flujo estático para liberar altura de lectura.',
    body: `<div class="grid-4">
      ${imgTag(shot('02-descanso-cta-persistente-390-viewport.png'), 'Descanso horario (CTA visible a 832 px)', '126mm')}
      ${imgTag(shot('05-seleccion-cta-persistente-390-viewport.png'), 'Selección de actividades (CTA visible)', '126mm')}
      ${imgTag(shot('06-gimnasio-cta-persistente-390-viewport.png'), 'Editor de Gimnasio (CTA visible)', '126mm')}
      ${imgTag(shot('02-descanso-teclado-390x460.png'), 'Viewport teclado virtual (390 x 460)', '126mm')}
    </div>`,
  },
  {
    num: '03',
    kicker: 'BLOQUE A · RELOJES 24 H Y PATRONES DE DESCANSO REVERSIBLES',
    title: 'Cero AM/PM, vista previa de reasignación y cancelación sin pérdida',
    summary:
      'Los controles nativos con AM/PM se reemplazaron por selectores unificados de 24 h (verificados en Chromium y WebKit). Reasignar noches muestra el desplazamiento antes de aplicar; cancelar conserva intactos los patrones previos.',
    body: `<div class="grid-3">
      ${imgTag(shot('02-descanso-cta-persistente-390-viewport.png'), 'Reloj unificado 24 h sin AM/PM', '126mm')}
      ${imgTag(shot('03-descanso-reasignacion-aviso-390.png'), 'Aviso explícito antes de mover noches', '126mm')}
      ${imgTag(shot('04-descanso-cancelado-sin-perdida-390.png'), 'Tras cancelar: patrones previos intactos', '126mm')}
    </div>`,
  },
  {
    num: '04',
    kicker: 'BLOQUE A · ESCALABILIDAD Y MAPA ADAPTATIVO',
    title: 'Veinte actividades navegables y rutina 100 % flexible sin cuadrícula vacía',
    summary:
      'El índice en hoja inferior escala a 20 actividades sin saturar la cabecera. Cuando no hay bloques de reloj, el mapa semanal prioriza el resumen flexible agregado y ofrece la cuadrícula horaria como consulta opcional.',
    body: `<div class="grid-3">
      ${imgTag(shot('14-veinte-actividades-indice-390.png'), 'Índice escalable con 20 actividades', '126mm')}
      ${imgTag(shot('09-mapa-flexible-adaptativo-390.png'), 'Mapa flexible principal (0 h reloj)', '126mm')}
      ${imgTag(shot('09-mapa-flexible-cuadricula-opcional-390.png'), 'Cuadrícula opcional desplegada bajo demanda', '126mm')}
    </div>`,
  },
  {
    num: '05',
    kicker: 'BLOQUE A · ANÁLISIS DE LAS 168 HORAS',
    title: 'Observaciones relacionales y comparación diaria respaldada por datos',
    summary:
      'Mantiene las cuatro vistas (Actividades, Planificación, Tipos y Compromiso), añade la relación conjunta descanso + trabajo protegida frente a solapamientos y visualiza la diferencia entre días laborales (17 h) y fin de semana (8 h).',
    body: `<div class="grid-2-wide">
      ${imgTag(shot('07-analisis-168h-1440.png'), 'Análisis 168 h escritorio (2 columnas, 1440 px)', '128mm')}
      ${imgTag(shot('08-analisis-168h-390.png'), 'Análisis 168 h móvil (390 px)', '128mm')}
    </div>`,
  },
  {
    num: '06',
    kicker: 'BLOQUE A · INICIO SIN DUPLICIDAD Y AGENDA CONTEXTUAL',
    title: 'Tres preguntas claras, cero tarjetas repetidas y colapso sin marcar realizadas',
    summary:
      'Se eliminó el bloque duplicado de Por organizar en móvil. Los bloques anteriores a la hora actual se colapsan como «2 actividades anteriores, 16 h planificadas» (expandibles, nunca marcadas como realizadas) con reloj determinista compartido.',
    body: `<div class="grid-3">
      ${imgTag(resolve(V31_SHOTS, '19-inicio-cotidiano-lunes-390-full.png'), 'Referencia V3.1 (duplicaba Por organizar)', '128mm')}
      ${imgTag(shot('10-inicio-sin-duplicidad-390-viewport.png'), 'V3.2 primer viewport (390 x 844)', '128mm')}
      ${imgTag(shot('10-inicio-sin-duplicidad-390-full.png'), 'V3.2 página completa sin duplicación', '128mm')}
    </div>`,
  },
  {
    num: '07',
    kicker: 'BLOQUE A · SEMANA RESPONSIVE A 1024 PX',
    title: 'Fin del truncado «Do... / Tra... / Gi...» a 1024 px',
    summary:
      'En V3.1 el panel lateral y el panel contextual comprimían las 7 columnas a 1024 px. V3.2 entrega el ancho completo a la cuadrícula entre 768 y 1339 px, apilando los paneles secundarios en dos columnas debajo.',
    body: `<div class="grid-2">
      ${imgTag(resolve(V31_SHOTS, 'width-semana-1024.png'), 'Antes V3.1 a 1024 px (eventos truncados a 2 letras)', '122mm')}
      ${imgTag(shot('11-semana-1024-legible.png'), 'Después V3.2 a 1024 px (Descanso, Trabajo, Gimnasio y horas legibles)', '122mm')}
    </div>`,
  },
  {
    num: '08',
    kicker: 'BLOQUE A · SESSION EDITOR SIN RECORTE',
    title: 'Advertencia completa de solapamiento con actividad real antes del CTA',
    summary:
      'En V3.1 el pie del diálogo ocultaba parte del aviso a 1440 px. V3.2 ubica la tarjeta de alerta inmediatamente bajo el rango horario, con el nombre real de la actividad coincidente y siempre antes de la previsualización y el CTA.',
    body: `<div class="grid-3">
      ${imgTag(resolve(V31_SHOTS, '22-editor-desktop-1440.png'), 'Antes V3.1 (aviso cortado en pie)', '124mm')}
      ${imgTag(shot('13-session-editor-solape-movil-390.png'), 'V3.2 móvil (aviso e impacto completos)', '124mm')}
      ${imgTag(shot('13-session-editor-solape-desktop-1440.png'), 'V3.2 escritorio 1440 px (aviso completo sobre CTA)', '124mm')}
    </div>`,
  },
  {
    num: '09',
    kicker: 'BLOQUE A · ESCENARIOS COMPLEJOS DE CALENDARIO',
    title: 'Cruce de año, turnos, bloques de 30 min, solape permitido y nombre largo',
    summary:
      'Validado más allá del fixture de 115 h: semana del 28 de diciembre al 3 de enero, turnos diurnos de descanso en viernes y sábado, bloques cortos consecutivos y actividad simultánea permitida lado a lado.',
    body: `<div class="grid-1">
      ${imgTag(shot('12-semana-compleja-cruce-ano-1440.png'), 'Fixture complejo a 1440 px (Semana del 28 al 3, cruce de año, turnos y solape simultáneo)', '128mm')}
    </div>`,
  },
  {
    num: '10',
    kicker: 'BLOQUE B · PRUEBAS REALES CONTRA POSTGRES AISLADO',
    title: 'Rutas reales /fundacion, /semana y /panel verificadas en vivo',
    summary:
      'Ejecutado contra Postgres 16 local aislado (127.0.0.1:5433/mk_life_phase3): 74/74 pruebas API DB + DST y 2/2 E2E reales (gate 403, autosave, conflicto 409 en 2 pestañas, 503 + reintento, preparación, place/quitar hora/quitar día/omitir, cambio de semana y corrección visual de LifeHome en /panel).',
    body: `<div class="grid-3">
      ${imgTag(shot('pg-01-semana-habitual-real.png'), 'Real /semana · Rutina habitual (Postgres)', '126mm')}
      ${imgTag(shot('pg-02-semana-preparada-real.png'), 'Real /semana · Semana preparada + flechas < >', '126mm')}
      ${imgTag(shot('pg-03-panel-real.png'), 'Real /panel · LifeHome corregido sin colisión', '126mm')}
    </div>`,
  },
  {
    num: '11',
    kicker: 'BLOQUE B · DIAGNÓSTICO Y CORRECCIÓN DE RENDIMIENTO',
    title: 'GET /life/snapshot: de 21,1 segundos a 14 milisegundos (1.503x)',
    summary:
      'La instrumentación empírica identificó ~299.520 llamadas a new Intl.DateTimeFormat() por petición dentro de un bucle de 1.440 minutos en apps/api/src/journey/life/time.ts. La resolución O(1) con caché mantuvo equivalencia exacta en los 4.320 minutos probados (normal + DST Chile).',
    body: `
      <table class="data-table">
        <thead>
          <tr><th>Operación / Métrica (Postgres local aislado, 6 act., 22 ocurr., 22.5 KB)</th><th>Antes (6a546de)</th><th>Después (4a3cf52)</th><th>Mejora</th></tr>
        </thead>
        <tbody>
          <tr><td>POST /api/v1/life/weeks/open</td><td>20.054,00 ms</td><td class="good">59,30 ms</td><td class="good">338x</td></tr>
          <tr><td>GET /api/v1/life/snapshot (primera carga fría)</td><td>21.083,44 ms</td><td class="good">14,03 ms</td><td class="good">1.503x</td></tr>
          <tr><td>GET /api/v1/life/snapshot (caliente p50, n=5)</td><td>20.665,04 ms</td><td class="good">13,84 ms</td><td class="good">1.493x</td></tr>
          <tr><td>GET /api/v1/life/snapshot (caliente p95, n=5)</td><td>23.333,27 ms</td><td class="good">16,53 ms</td><td class="good">1.412x</td></tr>
          <tr><td>GET /api/v1/life/template (fría)</td><td>1.576,16 ms</td><td class="good">12,33 ms</td><td class="good">128x</td></tr>
          <tr><td>Paralelo GET /template + GET /snapshot (muro)</td><td>21.564,85 ms</td><td class="good">26,69 ms</td><td class="good">808x</td></tr>
          <tr><td>Suite completa API Postgres + DST (74 pruebas)</td><td>60.340,00 ms</td><td class="good">3.470,00 ms</td><td class="good">17,4x</td></tr>
        </tbody>
      </table>
      <p class="footnote">Hallazgos secundarios documentados sin cambios especulativos: consulta duplicada de fundación entre FoundationAccessGuard y LifeService.assertFoundation (~4 ms) y serialización por pg_advisory_xact_lock en lecturas paralelas (~12 ms).</p>
    `,
  },
  {
    num: '12',
    kicker: 'CIERRE · MATRIZ DE INTEGRACIÓN Y PREPARACIÓN HUMANA',
    title: 'Estado verificable de cada tramo antes de la aceptación humana',
    summary:
      'Commits independientes sobre life/foundation-progression desde recovery/v3.1-baseline (7f516d7), sin merge, push, deploy ni activación en producción.',
    body: `
      <table class="data-table">
        <thead>
          <tr><th>Tramo</th><th>Estado</th><th>Evidencia verificable</th></tr>
        </thead>
        <tbody>
          <tr><td>Bloque A (Producto, UX, responsive, 24 h, Inicio, Semana 1024 px, SessionEditor)</td><td class="good">Verificado visualmente y por prueba</td><td>Commit ec32993 · 81 Vitest web · Playwright Chromium + WebKit (9 anchos + 390x460) · Vídeo 18,4 s</td></tr>
          <tr><td>Adaptador desacoplado de Fundación (foundation-adapter.ts)</td><td class="good">Implementado y probado</td><td>Commit 6a546de · 3/3 pruebas roundtrip, conflictos 409, deseos e indicadores</td></tr>
          <tr><td>Rendimiento GET /life/snapshot (O(1) time.ts + DST)</td><td class="good">Verificado con mediciones</td><td>Commit 4a3cf52 · 21.083 ms -> 14,03 ms · 4.320 minutos normal/DST probados</td></tr>
          <tr><td>Rutas reales /fundacion, /semana, /panel en Postgres aislado</td><td class="good">Verificado visualmente y por prueba</td><td>Commits dc21a17 y cb223ab · 74/74 API DB + 2/2 E2E real + LifeHome y onShiftWeek corregidos</td></tr>
          <tr><td>Activación de UI V3.2 en /fundacion real + aceptación humana</td><td class="warn">Pendiente de decisión humana</td><td>Guion listo en GUION_ACEPTACION_HUMANA.md · Sin declarar aceptación ni puntajes</td></tr>
          <tr><td>Dispositivos físicos iOS/Android y lector de pantalla físico</td><td class="muted">No verificable en el entorno</td><td>Documentado explícitamente en LIMITACIONES.md</td></tr>
        </tbody>
      </table>
    `,
  },
];

const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Maximus Kratos — Evidencia Visual V3.2</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #0d0e11;
    color: #f3f1ed;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .slide {
    width: 297mm;
    height: 210mm;
    padding: 12mm 14mm;
    display: flex;
    flex-direction: column;
    gap: 6mm;
    background: #0d0e11;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }
  .slide:last-child { page-break-after: auto; break-after: auto; }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10mm;
    border-bottom: 1px solid rgba(255,255,255,0.09);
    padding-bottom: 4mm;
  }
  .kicker {
    font-size: 8.5pt;
    letter-spacing: 0.1em;
    color: #d7b26d;
    font-weight: 700;
    margin: 0 0 1.5mm;
  }
  h1 {
    margin: 0;
    font-size: 18pt;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: #f3f1ed;
  }
  .summary {
    margin: 2mm 0 0;
    font-size: 9.5pt;
    line-height: 1.4;
    color: #a6a9b2;
    max-width: 245mm;
  }
  .badge {
    font-size: 10pt;
    font-weight: 700;
    color: #d7b26d;
    border: 1px solid rgba(215,178,109,0.35);
    background: rgba(215,178,109,0.08);
    padding: 2mm 4mm;
    border-radius: 99px;
    white-space: nowrap;
  }
  .content {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .grid-1 { display: grid; grid-template-columns: 1fr; gap: 5mm; align-items: start; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; align-items: start; }
  .grid-2-wide { display: grid; grid-template-columns: 1.85fr 1fr; gap: 5mm; align-items: start; }
  .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5mm; align-items: start; }
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4mm; align-items: start; }
  .shot {
    margin: 0;
    background: #14161a;
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 3mm;
    padding: 2.5mm;
    display: flex;
    flex-direction: column;
    gap: 2mm;
  }
  .shot-frame {
    display: flex;
    justify-content: center;
    align-items: center;
    background: #0b0c0f;
    border-radius: 2mm;
    padding: 1.5mm;
    overflow: hidden;
  }
  .shot img {
    max-width: 100%;
    height: auto;
    object-fit: contain;
    display: block;
    border-radius: 1.5mm;
  }
  figcaption {
    font-size: 8.5pt;
    color: #c8ccd6;
    text-align: center;
    line-height: 1.25;
  }
  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.5pt;
    background: #14161a;
    border: 1px solid rgba(255,255,255,0.09);
    border-radius: 3mm;
    overflow: hidden;
  }
  .data-table th {
    text-align: left;
    padding: 3.2mm 4mm;
    background: #1b1e25;
    color: #d7b26d;
    font-size: 8.5pt;
    letter-spacing: 0.04em;
    border-bottom: 1px solid rgba(255,255,255,0.09);
  }
  .data-table td {
    padding: 3.2mm 4mm;
    border-bottom: 1px solid rgba(255,255,255,0.06);
    color: #e4e6ec;
    vertical-align: top;
  }
  .good { color: #7ac99c; font-weight: 700; }
  .warn { color: #d7b26d; font-weight: 700; }
  .muted { color: #9ea3af; }
  .footnote {
    margin: 4mm 0 0;
    font-size: 8.5pt;
    color: #9ea3af;
    line-height: 1.4;
  }
  .missing {
    padding: 10mm;
    border: 1px dashed #c4252e;
    color: #f08a90;
    font-size: 9pt;
    text-align: center;
  }
</style>
</head>
<body>
${slides
  .map(
    (s) => `
  <section class="slide" data-slide="${s.num}">
    <header class="head">
      <div>
        <p class="kicker">${s.kicker}</p>
        <h1>${s.title}</h1>
        <p class="summary">${s.summary}</p>
      </div>
      <span class="badge">MK V3.2 · ${s.num} / ${String(slides.length).padStart(2, '0')}</span>
    </header>
    <div class="content">${s.body}</div>
  </section>`,
  )
  .join('\n')}
</body>
</html>`;

const htmlPath = resolve(OUT, 'laminas.html');
const pdfPath = resolve(OUT, 'MK_V32_VISUAL.pdf');
writeFileSync(htmlPath, html, 'utf8');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 990 } });
  await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    landscape: true,
    printBackground: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
  // Also snapshot key slides (01, 07, 10, 11) so we can visually inspect the rendered PDF layout!
  const verifyDir = resolve(OUT, 'pdf-preview');
  mkdirSync(verifyDir, { recursive: true });
  for (const num of ['01', '07', '10', '11']) {
    const loc = page.locator(`[data-slide="${num}"]`);
    await loc.screenshot({ path: resolve(verifyDir, `slide-${num}.png`) });
  }
  console.log(`Built ${htmlPath} and ${pdfPath} (${slides.length} slides)`);
} finally {
  await browser.close();
}
