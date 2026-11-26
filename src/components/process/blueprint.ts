import { ALCOHN_LOGO_PATH } from '@/lib/brand/alcohnLogoPath';
import { FLANK, LOGO_BOX, LOGO_TO_ART, MM_PER_ART, pathNodes, type Camera } from './processGeometry';

/*
 * Plano del sello (estilo blueprint) que aparece después de vectorizar. El logo queda fijo en el
 * centro (como en todo el recorrido). En este paso la caja de texto va a la derecha (`rail`); la
 * zona izquierda (`text`, donde va el texto en los otros pasos) queda para más vistas:
 * - Planta: el logo, el bloque, ejes, cotas y las marcas de los cortes A-A y B-B.
 * - Corte A-A (abajo) y corte B-B (izquierda): el perfil real del sello cortado por el centro
 *   del logo, calculado del vector: bloque de 6 mm, relieve de 3 mm con flancos a 15° y el
 *   agujero roscado M6 del mango.
 * - Detalle C (arriba a la derecha): el flanco ampliado, con su ángulo y su altura.
 * - Vista isométrica y notas (izquierda), encabezado y rótulo (abajo a la derecha).
 * Medidas tomadas del modelo 3D (BronzeStamp3D). Todo en píxeles de pantalla.
 *
 * Cada pieza lleva `data-bp` con su orden de aparición: las líneas se dibujan (pathLength = 1)
 * y los textos, rellenos y punteadas aparecen con un fundido.
 */

const MM = {
  block: 40,
  blockH: 6,
  relief: 3,
  margin: 1,
  holeMinor: 4.9,
  holeMajor: 6,
  holeDepth: 3.6,
};
const DEPTH_MM = LOGO_BOX.h * MM_PER_ART + MM.margin * 2; // 30,5
const TOTAL_H = MM.blockH + MM.relief; // 8,8
const FLANK_MM = FLANK * MM_PER_ART;
/** Vector de marca → mm (el logo mide 38 mm de ancho). */
const VEC_TO_MM = LOGO_TO_ART.scale * MM_PER_ART;
const LOGO_VB = { x: 92.51, y: 58.7, w: 70.01, h: 52.7 };
const BP_BG = '#0f3f86';

const INK = 'rgba(236,242,255,0.92)';
const SOFT = 'rgba(236,242,255,0.55)';
const FAINT = 'rgba(236,242,255,0.3)';

type Rect = { x: number; y: number; w: number; h: number };
type Layout = {
  width: number;
  height: number;
  cam: Camera;
  text?: Rect;
  rail?: Rect;
  band?: number;
  /** Celular: hasta dónde hay lugar debajo de la planta (arriba de la tarjeta). */
  free?: { bottom: number };
};

/**
 * Tramos donde una línea corta el relieve, en mm desde el borde del logo.
 * `axis` = 'x': línea horizontal en y = `at`; 'y': línea vertical en x = `at` (vector de marca).
 */
function cutIntervals(axis: 'x' | 'y', at: number) {
  const ctx = document.createElement('canvas').getContext('2d')!;
  const path = new Path2D(ALCOHN_LOGO_PATH);
  const K = 20;
  ctx.setTransform(K, 0, 0, K, 0, 0);
  const out: [number, number][] = [];
  let start: number | null = null;
  const from = axis === 'x' ? LOGO_VB.x : LOGO_VB.y;
  const size = axis === 'x' ? LOGO_VB.w : LOGO_VB.h;
  for (let t = from - 0.5; t <= from + size + 0.5; t += 0.02) {
    const inside = axis === 'x' ? ctx.isPointInPath(path, t * K, at * K, 'evenodd') : ctx.isPointInPath(path, at * K, t * K, 'evenodd');
    if (inside && start === null) start = t;
    if (!inside && start !== null) {
      out.push([(start - from) * VEC_TO_MM, (t - from) * VEC_TO_MM]);
      start = null;
    }
  }
  return out;
}

const cache: { a?: [number, number][]; b?: [number, number][] } = {};

const f = (n: number) => n.toFixed(1);

/** Arma el SVG del plano dentro de `group`. Devuelve cuántas piezas tiene (para animar). */
export function buildBlueprint(group: SVGGElement, { width: W, height: H, cam, text: textRect, rail, band, free }: Layout) {
  const desktop = W >= 1024;
  const ppm = cam.a / MM_PER_ART; // px por mm
  const sy = (vy: number) => cam.a * (vy * LOGO_TO_ART.scale + LOGO_TO_ART.ty) + cam.f;

  // Logo y bloque en planta.
  const L = cam.a * LOGO_BOX.x + cam.e;
  const T = cam.a * LOGO_BOX.y + cam.f;
  const R = L + cam.a * LOGO_BOX.w;
  const B = T + cam.a * LOGO_BOX.h;
  const m = MM.margin * ppm;
  const bL = L - m;
  const bR = R + m;
  const bT = T - m;
  const bB = B + m;
  const cx = (L + R) / 2;
  const cxVec = LOGO_VB.x + LOGO_VB.w / 2;
  const cyVec = LOGO_VB.y + LOGO_VB.h / 2;
  const yA = sy(cyVec);
  const pad = desktop ? 34 : 16;
  // Banda superior: comparte la línea del título de etapa (retícula del escenario, ver stageGrid).
  const bandTop = band ?? 12;
  const headerBaseline = bandTop + 12;
  const headerBottom = bandTop + 26;

  let order = 0;
  let clipId = 0;
  const parts: string[] = [];
  const line = (d: string, opts: { color?: string; w?: number; dash?: string } = {}) => {
    // Las punteadas no se "dibujan" (el patrón se rompería): aparecen con un fundido.
    const stroke = opts.dash ? `stroke-dasharray="${opts.dash}" data-fade="1"` : 'pathLength="1"';
    parts.push(
      `<path data-bp="${order++}" ${stroke} d="${d}" fill="none" stroke="${opts.color ?? INK}" stroke-width="${opts.w ?? 1.2}" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  };
  const fill = (d: string, paint: string, clip?: string) => {
    parts.push(`<path data-bp="${order++}" d="${d}" fill="${paint}" stroke="none" data-fill="1"${clip ? ` clip-path="url(#${clip})"` : ''}/>`);
  };
  const text = (
    x: number,
    y: number,
    s: string,
    opts: { anchor?: string; size?: number; color?: string; rotate?: number; weight?: number } = {}
  ) => {
    const rot = opts.rotate ? ` transform="rotate(${opts.rotate} ${f(x)} ${f(y)})"` : '';
    parts.push(
      `<text data-bp="${order++}" x="${f(x)}" y="${f(y)}" fill="${opts.color ?? INK}" font-size="${opts.size ?? 11}" font-weight="${opts.weight ?? 500}" text-anchor="${opts.anchor ?? 'middle'}" letter-spacing="0.12em"${rot}>${s}</text>`
    );
  };
  /** Cota con flechas, entre (x1,y1) y (x2,y2), con el texto en el medio. */
  const dim = (x1: number, y1: number, x2: number, y2: number, label: string, side: 1 | -1 = -1, size = 11) => {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const a = 6;
    const head = (x: number, y: number, dir: number) => {
      const t1 = ang + dir * Math.PI + 0.35;
      const t2 = ang + dir * Math.PI - 0.35;
      return `M${f(x + Math.cos(t1) * a)} ${f(y + Math.sin(t1) * a)}L${f(x)} ${f(y)}L${f(x + Math.cos(t2) * a)} ${f(y + Math.sin(t2) * a)}`;
    };
    line(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}${head(x1, y1, 0)}${head(x2, y2, 1)}`, { w: 1 });
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    if (Math.abs(x2 - x1) < 1) text(mx + side * -12, my, label, { rotate: -90, size });
    else text(mx, my + side * 7, label, { size });
  };
  /** Marca de corte: flecha y letra. */
  const cutMark = (x: number, y: number, dir: 'down' | 'left', letter: string) => {
    if (dir === 'down') line(`M${f(x)} ${f(y)}v14m-5 -6l5 6l5 -6`, { w: 1.6 });
    else line(`M${f(x)} ${f(y)}h-14m6 -5l-6 5l6 5`, { w: 1.6 });
    text(dir === 'down' ? x : x - 22, dir === 'down' ? y - 8 : y + 4, letter, { size: 13, weight: 600 });
  };

  /* --- Planta --- */
  line(`M${f(bL)} ${f(bT)}H${f(bR)}V${f(bB)}H${f(bL)}Z`, { w: 1.4 });
  const k = cam.a * LOGO_TO_ART.scale;
  parts.push(
    `<path data-bp="${order++}" pathLength="1" d="${ALCOHN_LOGO_PATH}" transform="matrix(${k} 0 0 ${k} ${f(cam.a * LOGO_TO_ART.tx + cam.e)} ${f(cam.a * LOGO_TO_ART.ty + cam.f)})" fill="rgba(236,242,255,0.06)" fill-rule="evenodd" stroke="${INK}" stroke-width="${(1.6 / k).toFixed(4)}" stroke-linejoin="round" data-logo="1"/>`
  );
  // Ejes por el centro del logo: también son los cortes A-A (horizontal) y B-B (vertical).
  line(`M${f(cx)} ${f(bT - 50)}V${f(bB + 50)}`, { color: SOFT, w: 1, dash: '18 5 3 5' });
  line(`M${f(bL - 54)} ${f(yA)}H${f(bR + 54)}`, { color: SOFT, w: 1, dash: '18 5 3 5' });
  if (desktop) {
    cutMark(bL - 54, yA, 'down', 'A');
    cutMark(bR + 54, yA, 'down', 'A');
    cutMark(cx + 28, bT - 50, 'left', 'B');
    cutMark(cx + 28, bB + 50, 'left', 'B');
  }
  // Cotas del bloque.
  line(`M${f(bL)} ${f(bT - 6)}V${f(bT - 30)}M${f(bR)} ${f(bT - 6)}V${f(bT - 30)}`, { color: SOFT, w: 1 });
  dim(bL, bT - 22, bR, bT - 22, `${MM.block}`, -1);
  const depthLabel = DEPTH_MM.toFixed(1).replace('.', ',');
  if (desktop) {
    line(`M${f(bR + 6)} ${f(bT)}H${f(bR + 30)}M${f(bR + 6)} ${f(bB)}H${f(bR + 30)}`, { color: SOFT, w: 1 });
    dim(bR + 22, bT, bR + 22, bB, depthLabel, -1);
  }
  text(bL, bB + 22, 'PLANTA · ESC 2:1', { anchor: 'start', size: 10, color: SOFT });

  /** Perfil de corte (bloque + relieve con flancos), a lo largo de `len` mm. */
  const profile = (intervals: [number, number][], len: number, P: (along: number, up: number) => [number, number]) => {
    const pt = (a: number, u: number) => {
      const [x, y] = P(a, u);
      return `${f(x)} ${f(y)}`;
    };
    let d = `M${pt(0, 0)}L${pt(0, MM.blockH)}`;
    for (const [a0, b0] of intervals) {
      const a = a0 + MM.margin;
      const b = b0 + MM.margin;
      d += `L${pt(Math.max(0, a - FLANK_MM), MM.blockH)}L${pt(a, TOTAL_H)}L${pt(b, TOTAL_H)}L${pt(Math.min(len, b + FLANK_MM), MM.blockH)}`;
    }
    d += `L${pt(len, MM.blockH)}L${pt(len, 0)}Z`;
    return d;
  };
  /** Agujero roscado M6 desde la cara trasera (en el medio del largo). */
  const hole = (len: number, P: (along: number, up: number) => [number, number]) => {
    const c = len / 2;
    const r1 = MM.holeMinor / 2;
    const tip = r1 / Math.tan((59 * Math.PI) / 180);
    const q = (a: number, u: number) => {
      const [x, y] = P(a, u);
      return `${f(x)} ${f(y)}`;
    };
    const d = `M${q(c - r1, 0)}L${q(c - r1, MM.holeDepth)}L${q(c, MM.holeDepth + tip)}L${q(c + r1, MM.holeDepth)}L${q(c + r1, 0)}`;
    fill(`${d}Z`, BP_BG);
    line(d, { w: 1.2 });
    const r2 = MM.holeMajor / 2;
    line(`M${q(c - r2, 0)}L${q(c - r2, MM.holeDepth - 0.2)}M${q(c + r2, 0)}L${q(c + r2, MM.holeDepth - 0.2)}`, { color: SOFT, w: 0.9 });
    return P(c + r2, MM.holeDepth * 0.6);
  };

  /*
   * Retícula del plano (3 × 3, sobre la del escenario):
   * - columnas: zona izquierda (8 módulos) · campo central · zona derecha (8 módulos);
   * - filas: banda superior (encabezado → línea de cuelgue) · franja del objeto (cuelgue → base,
   *   8 módulos) · franja inferior (base + 1 módulo, alto común).
   * Arriba: corte B-B | — | detalle C. Medio: isométrica | planta | tarjeta. Abajo: notas | corte A-A |
   * rótulo. Las tres piezas de abajo comparten la línea de arriba y la de abajo.
   */
  const unit = textRect ? textRect.w / 8 : rail ? rail.w / 8 : 40;
  // La franja del objeto es la de la planta (8 módulos): si una tarjeta queda más alta, no corre la retícula.
  const hang = bT;
  const base = bB;
  const lowerTop = base + unit;
  const lowerH = Math.max(84, Math.min(120, H - 44 - lowerTop));
  const lowerBottom = lowerTop + lowerH;
  const rowH = lowerH / 6;
  const bandRegion = { top: headerBottom + 18, bottom: hang - 34 };

  /* --- Corte A-A: franja inferior, centrado en la planta --- */
  let detailMark: [number, number] | null = null;
  // Celular: el corte va en el espacio libre entre la planta y la tarjeta (`free`).
  const freeTop = bB + 40;
  const freeH = !desktop && free ? free.bottom - freeTop : 0;
  if (desktop || freeH >= 48) {
    const leftLimit = textRect ? textRect.x + textRect.w + 24 : pad;
    const rightLimit = rail ? rail.x - 24 : W - pad;
    const room = desktop ? lowerH - 4 : freeH - 30;
    const s = Math.min(ppm, room / TOTAL_H, (Math.min(cx - leftLimit, rightLimit - cx) * 2 - 70) / MM.block);
    if (s >= ppm * 0.3) {
      const yb = desktop ? lowerBottom : freeTop + 6 + TOTAL_H * s;
      const xL = cx - (MM.block / 2) * s;
      const xR = cx + (MM.block / 2) * s;
      const P = (along: number, up: number): [number, number] => [xL + along * s, yb - up * s];
      cache.a ??= cutIntervals('x', cyVec);
      const d = profile(cache.a, MM.block, P);
      fill(d, 'url(#bp-hatch)');
      line(d, { w: 1.4 });
      const [lx, ly] = hole(MM.block, P);
      if (desktop) {
        line(`M${f(lx + 2)} ${f(ly)}L${f(lx + 30)} ${f(ly - 16)}H${f(lx + 60)}`, { color: SOFT, w: 1 });
        text(lx + 64, ly - 12, 'ROSCA M6 · MANGO', { anchor: 'start', size: 10 });
      } else {
        line(`M${f(lx + 2)} ${f(ly)}L${f(lx + 18)} ${f(ly - 12)}H${f(lx + 30)}`, { color: SOFT, w: 1 });
        text(lx + 33, ly - 8, 'M6', { anchor: 'start', size: 10 });
      }
      // Cotas.
      line(`M${f(xR + 6)} ${f(yb)}H${f(xR + 30)}M${f(xR + 6)} ${f(yb - MM.blockH * s)}H${f(xR + 30)}M${f(xR + 6)} ${f(yb - TOTAL_H * s)}H${f(xR + 30)}`, {
        color: SOFT,
        w: 1,
      });
      dim(xR + 22, yb, xR + 22, yb - MM.blockH * s, `${MM.blockH}`, -1, 10);
      dim(xR + 22, yb - MM.blockH * s, xR + 22, yb - TOTAL_H * s, '3', -1, 10);
      const scaleLabel = s >= ppm * 0.95 ? '2:1' : s >= ppm * 0.45 ? '1:1' : '1:2';
      text(xL, yb + 20, `CORTE A-A · ESC ${scaleLabel}`, { anchor: 'start', size: 10, color: SOFT });
      // Dónde se toma el detalle C: el primer flanco.
      const first = cache.a[0];
      if (first) detailMark = P(first[0] + MM.margin - FLANK_MM / 2, MM.blockH + MM.relief / 2);
    }
  }

  /* --- Detalle C: el flanco ampliado (arriba a la derecha, sobre el riel) --- */
  if (desktop && rail) {
    const regionTop = bandRegion.top;
    const regionBottom = bandRegion.bottom;
    const r = Math.min(rail.w / 2 - 10, (regionBottom - regionTop) / 2, 110);
    if (r >= 46) {
      const dcx = rail.x + rail.w / 2;
      const dcy = regionTop + r;
      const id = `bp-detail-${clipId++}`;
      parts.push(`<defs><clipPath id="${id}"><circle cx="${f(dcx)}" cy="${f(dcy)}" r="${f(r)}"/></clipPath></defs>`);
      const z = (r * 2) / 7; // ~7 mm de ancho dentro del círculo
      const fx = dcx - 0.9 * z;
      const fy = dcy + 1.4 * z;
      const tx = fx + FLANK_MM * z;
      const ty = fy - MM.relief * z;
      const d = `M${f(dcx - r)} ${f(fy)}L${f(fx)} ${f(fy)}L${f(tx)} ${f(ty)}L${f(dcx + r)} ${f(ty)}L${f(dcx + r)} ${f(dcy + r)}L${f(dcx - r)} ${f(dcy + r)}Z`;
      fill(d, 'url(#bp-hatch)', id);
      parts.push(
        `<path data-bp="${order++}" pathLength="1" d="M${f(dcx - r)} ${f(fy)}L${f(fx)} ${f(fy)}L${f(tx)} ${f(ty)}L${f(dcx + r)} ${f(ty)}" fill="none" stroke="${INK}" stroke-width="1.4" clip-path="url(#${id})"/>`
      );
      line(`M${f(dcx + r)} ${f(dcy)}A${f(r)} ${f(r)} 0 1 1 ${f(dcx + r - 0.01)} ${f(dcy - 0.5)}`, { w: 1.2 });
      // Ángulo del flanco respecto de la vertical.
      line(`M${f(fx)} ${f(fy)}V${f(ty - 14)}`, { color: SOFT, w: 0.9, dash: '4 3' });
      const ar = MM.relief * z * 0.62;
      const ang = (15 * Math.PI) / 180;
      line(`M${f(fx)} ${f(fy - ar)}A${f(ar)} ${f(ar)} 0 0 1 ${f(fx + Math.sin(ang) * ar)} ${f(fy - Math.cos(ang) * ar)}`, { color: SOFT, w: 1 });
      text(fx - 16, fy - ar - 2, '15°', { size: 11, weight: 600 });
      // Altura del relieve.
      dim(dcx + r * 0.55, fy, dcx + r * 0.55, ty, '3', 1, 10);
      text(dcx, dcy + r + 18, 'DETALLE C · ESC 10:1', { size: 10, color: SOFT });
      // En el corte A-A: el círculo que marca de dónde sale el detalle.
      if (detailMark) {
        const [mx, my] = detailMark;
        line(`M${f(mx + 11)} ${f(my)}A11 11 0 1 1 ${f(mx + 11)} ${f(my - 0.1)}`, { w: 1 });
        text(mx - 16, my - 12, 'C', { size: 12, weight: 600 });
      }
    }
  }

  /* --- Zona izquierda (en este paso el texto va a la derecha): corte B-B, isométrica y notas --- */
  if (desktop && textRect) {
    const rx = textRect.x;
    const rw = textRect.w;
    // Notas: franja inferior, misma altura que el rótulo de la derecha (cabecera + 5 renglones).
    const notes = [
      // No repiten el rótulo: dicen para qué sirve cada decisión del plano.
      '1. RELIEVE 3 MM: MARCA PROFUNDA Y PAREJA.',
      '2. FLANCO 15°: SALE LIMPIO DEL MATERIAL.',
      '3. BRONCE MACIZO: SIRVE A FUEGO Y EN FRÍO.',
      '4. ROSCA M6 ESTÁNDAR: MANGO O PRENSA.',
      '5. EL PLANO SE APRUEBA ANTES DE FABRICAR.',
    ];
    const ny = lowerTop;
    line(`M${f(rx)} ${f(ny)}h${f(rw)}v${f(lowerH)}h${f(-rw)}Z M${f(rx)} ${f(ny + rowH)}h${f(rw)}`, { w: 1 });
    text(rx + 10, ny + rowH * 0.7, 'POR QUÉ ASÍ', { anchor: 'start', size: 10, weight: 600 });
    notes.forEach((l, i) => text(rx + 10, ny + rowH * (i + 1.7), l, { anchor: 'start', size: 10, color: SOFT }));

    // Corte B-B (por el eje vertical del logo): banda superior, frente al detalle C.
    const bandH = bandRegion.bottom - bandRegion.top;
    const sB = Math.min(ppm, (rw - 70) / DEPTH_MM, (bandH - 46) / TOTAL_H);

    if (sB >= ppm * 0.25) {
      const yb = bandRegion.bottom - 30;
      const xL = rx;
      const xR = rx + DEPTH_MM * sB;
      const P = (along: number, up: number): [number, number] => [xL + along * sB, yb - up * sB];
      cache.b ??= cutIntervals('y', cxVec);
      const d = profile(cache.b, DEPTH_MM, P);
      fill(d, 'url(#bp-hatch)');
      line(d, { w: 1.4 });
      hole(DEPTH_MM, P);
      line(`M${f(xL)} ${f(yb + 6)}V${f(yb + 30)}M${f(xR)} ${f(yb + 6)}V${f(yb + 30)}`, { color: SOFT, w: 1 });
      dim(xL, yb + 24, xR, yb + 24, depthLabel, 1, 10);
      line(`M${f(xR + 6)} ${f(yb)}H${f(xR + 30)}M${f(xR + 6)} ${f(yb - MM.blockH * sB)}H${f(xR + 30)}M${f(xR + 6)} ${f(yb - TOTAL_H * sB)}H${f(xR + 30)}`, {
        color: SOFT,
        w: 1,
      });
      dim(xR + 22, yb, xR + 22, yb - MM.blockH * sB, `${MM.blockH}`, -1, 10);
      dim(xR + 22, yb - MM.blockH * sB, xR + 22, yb - TOTAL_H * sB, '3', -1, 10);
      text(xL, yb - TOTAL_H * sB - 14, 'CORTE B-B', { anchor: 'start', size: 10, color: SOFT });
    }

    // Isométrica: franja del objeto (de la línea de cuelgue a la base), al lado de la planta.
    const isoH = base - hang;
    if (isoH >= 90) {
      const ry = hang;
      const rh = isoH;
      const c30 = Math.cos(Math.PI / 6);
      const spanX = (MM.block + DEPTH_MM) * c30;
      const spanY = (MM.block + DEPTH_MM) * 0.5 + TOTAL_H;
      const s = Math.min((rw - 20) / spanX, (rh - 22) / spanY);
      const X0 = rx + (rw - spanX * s) / 2 + DEPTH_MM * c30 * s;
      const Y0 = ry + (rh - 22 - spanY * s) / 2 + TOTAL_H * s;
      const iso = (u: number, v: number, zz: number) => `${f(X0 + (u - v) * c30 * s)} ${f(Y0 + (u + v) * 0.5 * s - zz * s)}`;
      const blockTop = MM.blockH;
      line(
        `M${iso(0, 0, blockTop)}L${iso(MM.block, 0, blockTop)}L${iso(MM.block, DEPTH_MM, blockTop)}L${iso(0, DEPTH_MM, blockTop)}Z` +
          `M${iso(MM.block, 0, blockTop)}L${iso(MM.block, 0, 0)}L${iso(MM.block, DEPTH_MM, 0)}L${iso(0, DEPTH_MM, 0)}L${iso(0, DEPTH_MM, blockTop)}` +
          `M${iso(MM.block, DEPTH_MM, blockTop)}L${iso(MM.block, DEPTH_MM, 0)}`,
        { w: 1.2 }
      );
      // El logo en relieve: su pie (sobre el fondo) y su cara (arriba).
      const kk = VEC_TO_MM * s;
      const isoMatrix = (zz: number) => {
        const a = c30 * kk;
        const b = 0.5 * kk;
        const e = X0 + c30 * s * ((MM.margin - LOGO_VB.x * VEC_TO_MM) - (MM.margin - LOGO_VB.y * VEC_TO_MM));
        const ff = Y0 + 0.5 * s * ((MM.margin - LOGO_VB.x * VEC_TO_MM) + (MM.margin - LOGO_VB.y * VEC_TO_MM)) - zz * s;
        return `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${(-a).toFixed(4)} ${b.toFixed(4)} ${f(e)} ${f(ff)})`;
      };
      parts.push(
        `<path data-bp="${order++}" data-fade="1" d="${ALCOHN_LOGO_PATH}" transform="${isoMatrix(blockTop)}" fill="none" stroke="${SOFT}" stroke-width="0.8" vector-effect="non-scaling-stroke"/>`
      );
      // Aristas de la extrusión: una vertical en cada vértice del logo, del pie a la cara.
      const edges = pathNodes(ALCOHN_LOGO_PATH)
        .map((n) => {
          const u = MM.margin + (n.x - LOGO_VB.x) * VEC_TO_MM;
          const v = MM.margin + (n.y - LOGO_VB.y) * VEC_TO_MM;
          return `M${iso(u, v, blockTop)}L${iso(u, v, TOTAL_H)}`;
        })
        .join('');
      parts.push(
        `<path data-bp="${order++}" data-fade="1" d="${edges}" fill="none" stroke="${INK}" stroke-width="0.9" vector-effect="non-scaling-stroke"/>`
      );
      parts.push(
        `<path data-bp="${order++}" data-fade="1" d="${ALCOHN_LOGO_PATH}" transform="${isoMatrix(TOTAL_H)}" fill="rgba(236,242,255,0.08)" fill-rule="evenodd" stroke="${INK}" stroke-width="1.1" vector-effect="non-scaling-stroke"/>`
      );
      text(rx, ry + rh - 4, 'VISTA ISOMÉTRICA', { anchor: 'start', size: 10, color: SOFT });
    }
  }

  /* --- Encabezado --- */
  const head = desktop
    ? ['ALCOHN · TALLER CNC', 'SELLO DE BRONCE', 'PLANO 0001', 'ESCALA 2:1', 'HOJA 1 DE 1']
    : []; // en celular el título de la etapa ocupa ese lugar
  line(`M${f(textRect ? textRect.x : pad)} ${headerBottom}H${f(rail ? rail.x + rail.w : W - pad)}`, { color: SOFT, w: 1 });
  // Arriba a la izquierda va el título de la etapa (en ProcessStory): el encabezado ocupa el campo
  // central y la columna derecha (desde la col 11 hasta el borde de la col 31).
  // La tarjeta mide 8 módulos: el campo central arranca un módulo después de ella.
  const hStart = textRect ? textRect.x + (textRect.w * 9) / 8 : pad;
  const hEnd = rail ? rail.x + rail.w : W - pad;
  head.forEach((h, i) => {
    const x = hStart + ((hEnd - hStart) * (i + 0.5)) / head.length;
    text(x, headerBaseline, h, { size: desktop ? 12 : 10, weight: 500 });
  });

  /* --- Rótulo (abajo a la derecha, debajo del riel) --- */
  if (desktop && rail) {
    const rows = [
      ['PIEZA', 'SELLO DE BRONCE'],
      ['MEDIDA', `40 × ${depthLabel} MM`],
      ['RELIEVE', '3 MM · FLANCO 15°'],
      ['MANGO', 'ROSCA M6'],
      ['MATERIAL', 'BRONCE MACIZO'],
    ];
    const tw = rail.w;
    // Franja inferior: misma línea de arriba y de abajo que las notas y el corte A-A.
    const rh = rowH;
    const ty = Math.max(lowerTop, rail.y + rail.h + 12);
    const fit = rows.length;
    {
      const th = rh * (fit + 1);
      const tx = rail.x;
      const kw = Math.min(84, tw * 0.34);
      let rd = `M${f(tx)} ${f(ty)}h${f(tw)}v${f(th)}h${f(-tw)}Z`;
      for (let i = 1; i <= fit; i += 1) rd += `M${f(tx)} ${f(ty + rh * i)}h${f(tw)}`;
      rd += `M${f(tx + kw)} ${f(ty + rh)}v${f(th - rh)}`;
      line(rd, { w: 1 });
      text(tx + 10, ty + rh * 0.7, 'ALCOHN — DISEÑO', { anchor: 'start', size: 10, weight: 600 });
      rows.slice(0, fit).forEach(([key, v], i) => {
        const y = ty + rh * (i + 1.7);
        text(tx + 10, y, key, { anchor: 'start', size: 9, color: SOFT });
        text(tx + kw + 10, y, v, { anchor: 'start', size: 10 });
      });
    }
  }

  group.innerHTML = parts.join('');
  return order;
}
