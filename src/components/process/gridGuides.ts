import { stageGrid } from './stageGrid';

/*
 * Guías de la retícula de la historia del proceso (tecla G o ?grid en la URL).
 * No es decoración: muestra las mismas cuentas que usa el layout (stageGrid) y, para cada etapa,
 * por qué cada cosa está donde está. Con H se superpone la sección áurea para comparar (no se usa
 * para ubicar nada: la retícula modular manda).
 */

type Note = { k: string; v: string };

/** Reglas que valen para todas las etapas. */
const GENERAL: Note[] = [
  { k: 'Márgenes', v: '20 px a cada lado, los mismos del hero, el header y toda la home.' },
  { k: 'Módulo', v: '(ancho − 40) / 32: 32 módulos cuadrados entre márgenes, anclados al centro. Es la celda del mat.' },
  { k: 'Columnas', v: 'margen 20 px · texto 8 · medianil 2 · objeto 12 · medianil 2 · derecha 8 · margen 20 px.' },
  { k: 'Proporción', v: '8 : 12 : 8 = 2 : 3. Una sola proporción, repetida en columnas y en el alto del objeto.' },
  { k: 'Filas', v: 'banda superior (títulos) · cuelgue = centro − 4 · base = centro + 4 · franja inferior = base + 1.' },
  { k: 'Objeto', v: 'siempre 8 módulos de alto y centrado: dibujo, plano, bloque, sello y cuero miden lo mismo.' },
];

/** Por qué cada cosa está donde está, etapa por etapa. */
const BY_STEP: Record<string, Note[]> = {
  intro: [
    { k: 'Diagonal', v: 'título abajo a la izquierda ↔ texto arriba a la derecha, cruzando por el dibujo: el ojo recorre la hoja en diagonal y el centro queda libre.' },
    { k: 'Título', v: 'apoyado en la última línea (un módulo libre hasta el borde), 8 módulos de ancho, cuerpo = 1 módulo. Es lo primero que se lee: el más grande y el más aislado.' },
    { k: 'Eje izq.', v: 'col 1 (20 px), el mismo margen de toda la home. La hoja se acomoda para que su línea roja caiga en el medio del margen: se escribe como en un cuaderno y la línea nunca cruza una letra.' },
    { k: 'Texto', v: 'cuelga de la banda superior, la misma línea que el contador de pasos, en la columna derecha; 7 módulos de medida (~40 caracteres). Dice qué hacemos (logo → bronce en relieve), no a quién.' },
    { k: 'Esquinas', v: 'arriba a la izquierda el contador de pasos (01 / 04), el mismo de todas las etapas; abajo a la derecha la invitación a scrollear, un módulo arriba por WhatsApp.' },
    { k: 'Dibujo', v: 'campo central, 8 módulos de alto: nada lo pisa; el título termina en la col 9, antes del campo.' },
  ],
  logo: [
    { k: 'Tarjeta', v: 'columna derecha (8): cambia de lado en cada etapa para que el cambio se note.' },
  ],
  vector: [
    { k: 'Tiempo', v: 'la tarjeta entra con el escaneo a mitad de camino, cuando ya se ve el vector.' },
    { k: 'Tarjeta', v: 'zona izquierda, misma línea de cuelgue y base que el objeto.' },
    { k: 'Datos', v: 'arriba a la derecha, sobre la banda superior, terminan en el margen derecho (col 33).' },
  ],
  blueprint: [
    { k: 'Tiempo', v: 'la tarjeta entra recién cuando el azul cubre toda la pantalla: no se superpone con el vector.' },
    { k: 'Notas', v: 'no repiten el rótulo: explican para qué sirve cada decisión (relieve, flanco, bronce, rosca, aprobación).' },
    { k: 'Plano 3 × 3', v: 'arriba: corte B-B | — | detalle C. Medio: isométrica | planta | tarjeta. Abajo: notas | A-A | rótulo.' },
    { k: 'Filas', v: 'las piezas de cada fila comparten la línea de arriba y la de abajo.' },
    { k: 'Encabezado', v: 'en la banda superior, desde el campo central hasta el margen derecho.' },
  ],
  machining: [
    { k: 'Bloque', v: 'mismo lugar y tamaño que la planta del plano: el objeto no salta entre etapas.' },
    { k: 'Viruta', v: 'solo mientras corta la fresa.' },
    { k: 'Tiempo', v: 'la tarjeta entra cuando el bloque de bronce terminó de crecer.' },
  ],
  stamp: [
    { k: 'Sello 3D', v: 'cámara calculada para que caiga exacto sobre el bloque 2D.' },
    { k: 'Arrastre', v: 'se habilita cuando el 2D ya se fue; la platina abraza la base del sello y se va al primer arrastre.' },
    { k: 'Sin tarjeta', v: 'el objeto ya se explica solo: en lugar de texto, cuatro contrastes de bronce con lo que tiene el sello.' },
    { k: 'Sellos', v: 'columna izquierda, de la línea de cuelgue a la base: 4 × 2 filas = los 8 módulos del objeto. Entran escalonados con el arrastre.' },
    { k: 'Lado', v: 'izquierda otra vez, como el 03: el bloque y el sello son el mismo objeto, el texto no salta de lado.' },
  ],
  final: [
    { k: 'Tira', v: 'los materiales de borde a borde, en la franja del objeto; el del centro, al 80 % (6,4 módulos de alto) para darle aire al nombre.' },
    { k: 'Cajas', v: 'cada texto ocupa las filas enteras justas que lo contienen y va centrado en ellas.' },
    { k: 'Nombre', v: 'centrado, en las filas que terminan en la línea de cuelgue; queda mat entre el nombre y la foto. Sin flechas: se elige tocando la tira.' },
    { k: 'Nota', v: '2 filas desde la primera línea debajo de la foto, 8 módulos de ancho.' },
    { k: 'Título', v: 'abajo a la izquierda, en las filas que terminan en el marco: cierra la lectura en diagonal y deja aire debajo de la tira.' },
    { k: 'Esquinas', v: 'datos chicos desde la banda superior; abajo a la derecha en las mismas 2 filas que la nota (centros alineados, lejos de WhatsApp).' },
  ],
  strip: [
    { k: 'Tira', v: 'centrada en el eje; 4 cajas de 8 módulos de margen a margen (las de los costados = zonas de texto). Sin líneas adentro: quedan las cruces del borde.' },
  ],
};

const PINK = 'rgba(255,40,110,';
const GOLD = 'rgba(255,196,40,';

export function renderGuides(
  el: HTMLElement,
  width: number,
  height: number,
  step: string,
  golden: boolean,
  /** Entrada: eje izquierdo del título (después del margen rojo de la hoja). */
  introAxis?: number
) {
  const g = stageGrid(width, height);
  const ox = ((g.x0 % g.cell) + g.cell) % g.cell;
  const oy = ((g.cy % g.cell) + g.cell) % g.cell;
  el.style.backgroundImage = `repeating-linear-gradient(90deg, ${PINK}0.32) 0 1px, transparent 1px ${g.cell}px), repeating-linear-gradient(180deg, ${PINK}0.2) 0 1px, transparent 1px ${g.cell}px)`;
  el.style.backgroundPosition = `${ox}px 0, 0 ${oy}px`;

  const tag = (x: number, y: number, s: string, opts: { color?: string; align?: 'left' | 'right'; rotate?: boolean } = {}) =>
    `<span style="position:absolute;left:${x}px;top:${y}px;${opts.align === 'right' ? 'transform:translateX(-100%);' : ''}${
      opts.rotate ? 'writing-mode:vertical-rl;' : ''
    }font:600 9px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:#fff;background:${
      opts.color ?? `${PINK}0.85)`
    };padding:2px 5px;white-space:nowrap">${s}</span>`;
  const hLine = (y: number, label: string, strong = false) =>
    `<div style="position:absolute;left:0;right:0;top:${y}px;height:0;border-top:1px ${strong ? 'solid' : 'dashed'} ${PINK}${strong ? 0.95 : 0.8})"></div>` +
    tag(4, y - 14, label);

  let html = '';
  if (g.desktop) {
    const zones: { x: number; w: number; label: string; fill: number }[] = [
      { x: 0, w: g.col(1), label: 'margen', fill: 0.03 },
      { x: g.left.x, w: g.left.w, label: 'texto · 8', fill: 0.08 },
      { x: g.col(9), w: 2 * g.cell, label: 'medianil · 2', fill: 0.03 },
      { x: g.center.x, w: g.center.w, label: 'objeto · 12', fill: 0.08 },
      { x: g.col(23), w: 2 * g.cell, label: 'medianil · 2', fill: 0.03 },
      { x: g.right.x, w: g.right.w, label: 'derecha · 8', fill: 0.08 },
      { x: g.col(33), w: width - g.col(33), label: 'margen', fill: 0.03 },
    ];
    for (const z of zones) {
      html += `<div style="position:absolute;top:0;bottom:0;left:${z.x}px;width:${z.w}px;background:${PINK}${z.fill});outline:1px solid ${PINK}0.55)"></div>`;
      html += z.w > 2 * g.cell ? tag(z.x + 4, height - 18, z.label) : '';
    }
    const band = g.topLine(12);
    const hang = g.cy - 4 * g.cell;
    const base = g.cy + 4 * g.cell;
    html += hLine(band, 'banda superior · títulos');
    html += hLine(hang, 'cuelgue · centro − 4');
    html += hLine(g.cy, 'eje · centro', true);
    html += hLine(base, 'base · centro + 4');
    html += hLine(base + g.cell, 'franja inferior · base + 1');
    // El objeto: 8 módulos de alto en el campo central.
    html += `<div style="position:absolute;left:${g.center.x}px;width:${g.center.w}px;top:${hang}px;height:${8 * g.cell}px;outline:2px solid ${PINK}0.9)"></div>`;
    html += tag(g.center.x + g.center.w - 4, hang + 4, 'objeto · 8 de alto', { align: 'right' });
    if (step === 'intro') {
      // Última línea (apoyo del título) y la diagonal que une título y texto.
      const bottom = g.cy + Math.floor((height - g.cell - g.cy) / g.cell) * g.cell;
      html += hLine(bottom, 'última línea · apoyo del título (1 módulo al borde)', true);
      const top = g.topLine(g.cell);
      html += hLine(top, 'primera línea · cuelga el texto (1 módulo al borde)', true);
      const ax = introAxis ?? g.left.x;
      html += `<div style="position:absolute;top:0;bottom:0;left:${ax}px;border-left:2px solid ${PINK}0.95)"></div>`;
      html += tag(ax + 4, top + 44, 'eje · col 1 (margen rojo en el medio del margen)');
      html += `<svg style="position:absolute;inset:0;width:100%;height:100%" viewBox="0 0 ${width} ${height}"><path d="M${ax} ${bottom}L${
        g.right.x + g.right.w
      } ${top}" stroke="${PINK}0.9)" stroke-width="1.5" stroke-dasharray="10 6" fill="none"/></svg>`;
      html += tag(g.cx + 8, g.cy - 4 * g.cell - 22, 'diagonal de lectura: título → texto');
    }
  } else {
    html += `<div style="position:absolute;top:0;bottom:0;left:16px;right:16px;outline:1px solid ${PINK}0.7)"></div>`;
    html += tag(20, height - 18, 'celular · márgenes 16 px · objeto arriba, texto abajo');
  }

  if (golden) {
    const phi = 0.381966;
    for (const fx of [phi, 1 - phi])
      html += `<div style="position:absolute;top:0;bottom:0;left:${width * fx}px;border-left:1px dashed ${GOLD}0.95)"></div>`;
    for (const fy of [phi, 1 - phi])
      html += `<div style="position:absolute;left:0;right:0;top:${height * fy}px;border-top:1px dashed ${GOLD}0.95)"></div>`;
    html += `<svg style="position:absolute;inset:0;width:100%;height:100%" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><path d="M0 0L${width} ${height}M${width} 0L0 ${height}" stroke="${GOLD}0.6)" stroke-dasharray="6 6" fill="none"/></svg>`;
    html += tag(width * phi + 4, 6, 'φ 0,382 (comparación)', { color: `${GOLD}0.95)` });
  }

  // Panel con el porqué de cada decisión.
  const notes = BY_STEP[step] ?? [];
  const row = (n: Note) =>
    `<li style="display:grid;grid-template-columns:86px 1fr;gap:8px;padding:5px 0;border-top:1px solid rgba(255,255,255,.12)"><b style="color:#ff7aa8;font-weight:600">${n.k}</b><span>${n.v}</span></li>`;
  html += `<div style="position:absolute;right:12px;bottom:12px;width:min(420px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;background:rgba(10,10,12,.9);border:1px solid ${PINK}0.7);color:rgba(255,255,255,.86);font:400 11px/1.4 ui-sans-serif,system-ui,sans-serif;padding:12px 14px;pointer-events:auto">
    <p style="font:600 10px ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase;color:#ff7aa8;margin:0 0 6px">Retícula · etapa ${step || '—'}</p>
    <ul style="list-style:none;margin:0;padding:0">${notes.map(row).join('')}</ul>
    <p style="font:600 10px ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase;color:#ff7aa8;margin:10px 0 6px">Reglas de toda la historia</p>
    <ul style="list-style:none;margin:0;padding:0">${GENERAL.map(row).join('')}</ul>
    <p style="margin:10px 0 0;color:rgba(255,255,255,.55)">G oculta las guías · H compara con la sección áurea (no se usa para ubicar: manda la retícula modular 2 : 3).</p>
  </div>`;
  el.innerHTML = html;
}
