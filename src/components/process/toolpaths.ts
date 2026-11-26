import { BLOCK, FLANK, LOGO_TO_ART, MM_PER_ART } from './processGeometry';

/**
 * Recorridos de fresa para dejar el logo en relieve sobre el bloque.
 *
 * Se arma un mapa de distancias al logo sobre una grilla que cubre el bloque y cada pasada
 * es una curva de nivel de ese mapa: un contorno paralelo al logo. La fresa (circular)
 * recorre esa curva con su centro, así que limpia todo lo que queda a ±radio de ella.
 *
 * Desbaste con fresa recta de 6 mm de afuera hacia adentro, y una terminación con una fresa
 * chica que entra en los huecos y esquinas donde la de 6 mm no llega. Ninguna pasa del pie
 * del flanco (FLANK por fuera del contorno): ahí queda el relieve cónico, igual que en el 3D.
 */

export type Pass = {
  /** Radio de la fresa, en unidades del tablero. */
  radius: number;
  /** Distancia del centro de la fresa al contorno del logo. */
  level: number;
  /** Tramos continuos (coordenadas locales del bloque). */
  lines: [number, number][][];
  tool: 'roughing' | 'finishing';
};

export type Toolpath = {
  passes: Pass[];
  /** Tramos en orden, con su largo acumulado, para cortar por avance. */
  segments: { pass: number; pts: [number, number][]; start: number; length: number }[];
  total: number;
};

export const ROUGH_RADIUS = 3 / MM_PER_ART; // fresa de 6 mm
const ROUGH_STEP = ROUGH_RADIUS * 1.05; // ~50 % de paso lateral
export const FINISH_RADIUS = 0.3 / MM_PER_ART; // fresa fina de 0,6 mm
const FINISH_STEP = FINISH_RADIUS * 1.6;
const CELL = 1.5; // tamaño de celda de la grilla (unidades del tablero)
/** La grilla se extiende fuera del bloque: con 1 mm de margen, la fresa corta el borde con el centro afuera. */
const PAD = 60;

/* ------------------------------------------------------------------ */
/* Mapa de distancias                                                  */
/* ------------------------------------------------------------------ */

function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q += 1) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k -= 1;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) k += 1;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Distancia euclídea (en celdas) de cada celda al logo. */
function distanceField(inside: Uint8Array, w: number, h: number) {
  const INF = 1e20;
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i += 1) grid[i] = inside[i] ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x += 1) {
    for (let y = 0; y < h; y += 1) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y += 1) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) f[x] = grid[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x += 1) grid[y * w + x] = Math.sqrt(d[x]);
  }
  return grid;
}

/* ------------------------------------------------------------------ */
/* Curvas de nivel (marching squares)                                  */
/* ------------------------------------------------------------------ */

function contour(field: Float64Array, w: number, h: number, level: number): [number, number][][] {
  // Cada cruce se identifica por la arista de la grilla donde cae.
  const point = new Map<number, [number, number]>();
  const links = new Map<number, number[]>();
  const hKey = (x: number, y: number) => (y * w + x) * 2;
  const vKey = (x: number, y: number) => (y * w + x) * 2 + 1;
  const val = (x: number, y: number) => field[y * w + x];

  const cross = (key: number, x0: number, y0: number, x1: number, y1: number) => {
    if (!point.has(key)) {
      const a = val(x0, y0);
      const b = val(x1, y1);
      const t = (level - a) / (b - a);
      point.set(key, [(x0 + (x1 - x0) * t) * CELL - PAD, (y0 + (y1 - y0) * t) * CELL - PAD]);
    }
    return key;
  };
  const link = (a: number, b: number) => {
    if (!links.has(a)) links.set(a, []);
    if (!links.has(b)) links.set(b, []);
    links.get(a)!.push(b);
    links.get(b)!.push(a);
  };

  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const tl = val(x, y) > level ? 1 : 0;
      const tr = val(x + 1, y) > level ? 1 : 0;
      const br = val(x + 1, y + 1) > level ? 1 : 0;
      const bl = val(x, y + 1) > level ? 1 : 0;
      const code = tl * 8 + tr * 4 + br * 2 + bl;
      if (code === 0 || code === 15) continue;
      const top = () => cross(hKey(x, y), x, y, x + 1, y);
      const right = () => cross(vKey(x + 1, y), x + 1, y, x + 1, y + 1);
      const bottom = () => cross(hKey(x, y + 1), x, y + 1, x + 1, y + 1);
      const left = () => cross(vKey(x, y), x, y, x, y + 1);
      switch (code) {
        case 1: case 14: link(left(), bottom()); break;
        case 2: case 13: link(bottom(), right()); break;
        case 3: case 12: link(left(), right()); break;
        case 4: case 11: link(top(), right()); break;
        case 6: case 9: link(top(), bottom()); break;
        case 7: case 8: link(left(), top()); break;
        case 5: link(left(), top()); link(bottom(), right()); break;
        case 10: link(top(), right()); link(left(), bottom()); break;
      }
    }
  }

  // Une los segmentos en tramos: primero los abiertos (cortados por el borde del bloque).
  const used = new Set<number>();
  const lines: [number, number][][] = [];
  const walk = (startKey: number) => {
    const pts: [number, number][] = [];
    let prev = -1;
    let cur = startKey;
    while (cur !== -1 && !used.has(cur)) {
      used.add(cur);
      pts.push(point.get(cur)!);
      const next = (links.get(cur) ?? []).find((k) => k !== prev && !used.has(k));
      prev = cur;
      cur = next ?? -1;
    }
    // Cierra los lazos.
    const ends = links.get(startKey) ?? [];
    if (pts.length > 2 && ends.includes(prev) && ends.length === 2) pts.push(pts[0]);
    if (pts.length > 1) lines.push(pts);
  };
  links.forEach((l, key) => {
    if (l.length === 1 && !used.has(key)) walk(key);
  });
  links.forEach((_, key) => {
    if (!used.has(key)) walk(key);
  });
  return lines.map(simplify);
}

/** Deja un punto cada ~2,5 unidades: suficiente para el trazo y mucho más liviano. */
function simplify(pts: [number, number][]): [number, number][] {
  if (pts.length < 3) return pts;
  const out: [number, number][] = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc >= 2.5) {
      out.push(pts[i]);
      acc = 0;
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Se queda con los tramos donde la fresa toca el bloque (el resto sería cortar aire). */
function insideBlock(lines: [number, number][][], radius: number) {
  const r = radius * 0.9;
  const inside = ([x, y]: [number, number]) => x > -r && x < BLOCK.w + r && y > -r && y < BLOCK.h + r;
  const out: [number, number][][] = [];
  for (const line of lines) {
    let run: [number, number][] = [];
    for (const pt of line) {
      if (inside(pt)) run.push(pt);
      else if (run.length) {
        if (run.length > 1) out.push(run);
        run = [];
      }
    }
    if (run.length > 1) out.push(run);
  }
  return out;
}

const lengthOf = (pts: [number, number][]) => {
  let l = 0;
  for (let i = 1; i < pts.length; i += 1) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return l;
};

/** Ordena los tramos de una pasada para que la fresa salte lo menos posible. */
function order(lines: [number, number][][], from: [number, number]) {
  const rest = lines.slice();
  const out: [number, number][][] = [];
  let at = from;
  while (rest.length) {
    let best = 0;
    let bestD = Infinity;
    let flip = false;
    rest.forEach((l, i) => {
      const d0 = Math.hypot(l[0][0] - at[0], l[0][1] - at[1]);
      const d1 = Math.hypot(l[l.length - 1][0] - at[0], l[l.length - 1][1] - at[1]);
      if (d0 < bestD) [best, bestD, flip] = [i, d0, false];
      if (d1 < bestD) [best, bestD, flip] = [i, d1, true];
    });
    const [line] = rest.splice(best, 1);
    const pts = flip ? line.slice().reverse() : line;
    out.push(pts);
    at = pts[pts.length - 1];
  }
  return out;
}

/* ------------------------------------------------------------------ */

export function buildToolpath(logo: Path2D): Toolpath {
  const w = Math.ceil((BLOCK.w + PAD * 2) / CELL) + 1;
  const h = Math.ceil((BLOCK.h + PAD * 2) / CELL) + 1;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(1 / CELL, 1 / CELL);
  ctx.translate(PAD + LOGO_TO_ART.tx - BLOCK.x, PAD + LOGO_TO_ART.ty - BLOCK.y);
  ctx.scale(LOGO_TO_ART.scale, LOGO_TO_ART.scale);
  ctx.fill(logo, 'evenodd');
  const data = ctx.getImageData(0, 0, w, h).data;
  const inside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) inside[i] = data[i * 4 + 3] > 127 ? 1 : 0;

  const field = distanceField(inside, w, h);
  for (let i = 0; i < field.length; i += 1) field[i] *= CELL;
  let maxDist = 0;
  for (let i = 0; i < field.length; i += 1) if (field[i] > maxDist) maxDist = field[i];

  const passes: Pass[] = [];
  // Desbaste: de afuera hacia adentro hasta que el filo toca el logo.
  const roughLevels: number[] = [];
  for (let d = FLANK + ROUGH_RADIUS; d - ROUGH_RADIUS < maxDist; d += ROUGH_STEP) roughLevels.push(d);
  roughLevels.reverse();
  // Terminación: bordes, esquinas y huecos chicos.
  // Cubre la franja que la fresa de 6 mm deja contra el logo (esquinas y huecos chicos).
  const finishLevels: number[] = [];
  for (let d = FLANK + FINISH_RADIUS; d - FINISH_RADIUS < FLANK + ROUGH_RADIUS; d += FINISH_STEP) finishLevels.push(d);
  finishLevels.reverse();

  let at: [number, number] = [0, 0];
  for (const d of roughLevels) {
    const lines = order(insideBlock(contour(field, w, h, d), ROUGH_RADIUS), at);
    if (!lines.length) continue;
    passes.push({ radius: ROUGH_RADIUS, level: d, lines, tool: 'roughing' });
    const last = lines[lines.length - 1];
    at = last[last.length - 1];
  }
  for (const d of finishLevels) {
    const lines = order(insideBlock(contour(field, w, h, d), FINISH_RADIUS), at);
    if (!lines.length) continue;
    passes.push({ radius: FINISH_RADIUS, level: d, lines, tool: 'finishing' });
    const last = lines[lines.length - 1];
    at = last[last.length - 1];
  }

  const segments: Toolpath['segments'] = [];
  let total = 0;
  passes.forEach((pass, i) => {
    for (const pts of pass.lines) {
      const length = lengthOf(pts);
      segments.push({ pass: i, pts, start: total, length });
      total += length;
    }
  });
  return { passes, segments, total };
}
