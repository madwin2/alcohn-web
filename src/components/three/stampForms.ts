import * as THREE from 'three';
import type { LogoShapes } from './alcohnLogoShape';

/*
 * Formas de la pieza según el uso (unidades de escena: 1 u = 10 mm).
 * - placa: bloque rectangular (cuero, madera…).
 * - contorno: alimentos; el bloque se corta siguiendo el diseño con una fresa recta.
 * - lacre: cabezal redondo de bronce con el diseño en bajorrelieve.
 */
export type StampForm = 'placa' | 'contorno' | 'lacre';

/** Alimentos: distancia del corte al diseño y radio de la fresa recta de 6 mm. */
export const CONTOUR_OFFSET = 0.1;
export const CONTOUR_TOOL_RADIUS = 0.3;

/** Lacre: cabezales estándar (Ø 25 y 35 mm) y borde libre alrededor del diseño. */
const LACRE_HEADS = [2.5, 3.5];
export const LACRE_CHAMFER = 0.04;
const LACRE_MARGIN = 0.1;

/**
 * Cabezal de lacre para un diseño: el más chico donde entra. Si se pasa por poco,
 * se achica el diseño para la vista (`scale` < 1) en vez de saltar al cabezal grande.
 */
export function lacreLayout(logo: LogoShapes) {
  let r = 0;
  for (const s of logo.shapes) for (const p of s.getPoints()) r = Math.max(r, p.length());
  const needed = 2 * (r + LACRE_MARGIN + LACRE_CHAMFER);
  const head = LACRE_HEADS.find((d) => needed <= d * 1.2);
  if (!head) return { diameter: needed, scale: 1 };
  return { diameter: head, scale: Math.min(1, head / needed) };
}

/**
 * Contorno del corte para sellos de alimentos: lo que deja una fresa recta de radio
 * `toolRadius` pasando a `offset` del diseño. Equivale a engordar el diseño
 * `offset + toolRadius` y adelgazarlo `toolRadius`: las esquinas hacia adentro quedan
 * redondeadas y los huecos más angostos que la fresa no se cortan.
 * Se calcula sobre una grilla (campo de distancias) y se traza la isolínea.
 */
export function contourOutline(
  logo: LogoShapes,
  offset = CONTOUR_OFFSET,
  toolRadius = CONTOUR_TOOL_RADIUS
): THREE.Vector2[] | null {
  if (typeof document === 'undefined') return null;
  const reach = offset + toolRadius;
  const pad = reach + 0.1;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const loops = logo.shapes.map((s) => ({ outer: s.getPoints(), holes: s.holes.map((h) => h.getPoints()) }));
  for (const l of loops)
    for (const p of l.outer) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  if (!Number.isFinite(minX)) return null;

  const spanX = maxX - minX + 2 * pad;
  const spanY = maxY - minY + 2 * pad;
  const px = Math.max(0.012, Math.max(spanX, spanY) / 700);
  const W = Math.ceil(spanX / px);
  const H = Math.ceil(spanY / px);
  const ox = minX - pad;
  const oy = minY - pad;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.setTransform(1 / px, 0, 0, 1 / px, -ox / px, -oy / px);
  ctx.fillStyle = '#000';
  const trace = (pts: THREE.Vector2[]) => {
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };
  for (const l of loops) {
    ctx.beginPath();
    trace(l.outer);
    l.holes.forEach(trace);
    ctx.fill('evenodd');
  }
  const alpha = ctx.getImageData(0, 0, W, H).data;
  canvas.width = canvas.height = 0;

  const n = W * H;
  const design = new Uint8Array(n);
  for (let k = 0; k < n; k++) design[k] = alpha[k * 4 + 3] > 127 ? 1 : 0;

  // Engordar: todo lo que está a menos de `reach` del diseño.
  const toDesign = edt(design, W, H);
  const r1 = (reach / px) ** 2;
  const outside = new Uint8Array(n);
  for (let k = 0; k < n; k++) outside[k] = toDesign[k] <= r1 ? 0 : 1;
  // Adelgazar: la isolínea a `toolRadius` de lo que quedó afuera.
  const toOutside = edt(outside, W, H);
  const t = toolRadius / px;
  const field = new Float32Array(n);
  for (let k = 0; k < n; k++) field[k] = outside[k] ? -t : Math.sqrt(toOutside[k]) - t;

  const iso = isoLoops(field, W, H).map((loop) =>
    loop.map(([i, j]) => new THREE.Vector2(ox + (i + 0.5) * px, oy + (j + 0.5) * px))
  );
  if (iso.length === 0) return null;

  iso.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const main = iso[0];
  const mainArea = Math.abs(area(main));
  // Islas sueltas (no son agujeros del contorno principal): la pieza tiene que ser una sola,
  // así que el corte las abraza a todas.
  const islands = iso
    .slice(1)
    .filter((l) => Math.abs(area(l)) > mainArea * 0.01 && !pointInPolygon(l[0], main));
  const outline = islands.length ? convexHull([main, ...islands].flat()) : main;
  return simplify(outline, px * 0.35);
}

/** Lado a lado del contorno (para escalar la pieza). */
export function outlineBounds(pts: THREE.Vector2[]) {
  const box = new THREE.Box2().setFromPoints(pts);
  const size = box.getSize(new THREE.Vector2());
  return { width: size.x, depth: size.y };
}

/** Distancia (al cuadrado) de un punto al borde de un polígono, y si está adentro. */
export function insideWithClearance(pts: THREE.Vector2[], p: THREE.Vector2, clearance: number) {
  if (!pointInPolygon(p, pts)) return false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (distToSegment(p, a, b) < clearance) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */

/** Transformada de distancia euclídea (Felzenszwalb): distancia² en píxeles al pixel fuente más cercano. */
function edt(src: Uint8Array, W: number, H: number) {
  const INF = 1e20;
  const out = new Float64Array(W * H);
  for (let k = 0; k < W * H; k++) out[k] = src[k] ? 0 : INF;
  const m = Math.max(W, H);
  const f = new Float64Array(m);
  const d = new Float64Array(m);
  const v = new Int32Array(m);
  const z = new Float64Array(m + 1);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = out[y * W + x];
    dt1(f, H, d, v, z);
    for (let y = 0; y < H; y++) out[y * W + x] = d[y];
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) f[x] = out[y * W + x];
    dt1(f, W, d, v, z);
    for (let x = 0; x < W; x++) out[y * W + x] = d[x];
  }
  return out;
}

function dt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

/** Isolíneas cerradas del nivel 0 (marching squares), en coordenadas de píxel. */
function isoLoops(f: Float32Array, W: number, H: number): [number, number][][] {
  const pts = new Map<number, [number, number]>();
  const adj = new Map<number, number[]>();
  const hKey = (i: number, j: number) => j * W + i;
  const vKey = (i: number, j: number) => W * H + j * W + i;
  const point = (key: number, i0: number, j0: number, i1: number, j1: number) => {
    if (!pts.has(key)) {
      const a = f[j0 * W + i0];
      const b = f[j1 * W + i1];
      const t = a / (a - b);
      pts.set(key, [i0 + (i1 - i0) * t, j0 + (j1 - j0) * t]);
    }
    return key;
  };
  const link = (a: number, b: number) => {
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  };

  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const a = f[j * W + i] > 0;
      const b = f[j * W + i + 1] > 0;
      const c = f[(j + 1) * W + i + 1] > 0;
      const d = f[(j + 1) * W + i] > 0;
      if (a === b && b === c && c === d) continue;
      const e: (number | null)[] = [
        a !== b ? point(hKey(i, j), i, j, i + 1, j) : null, // arriba
        b !== c ? point(vKey(i + 1, j), i + 1, j, i + 1, j + 1) : null, // derecha
        d !== c ? point(hKey(i, j + 1), i, j + 1, i + 1, j + 1) : null, // abajo
        a !== d ? point(vKey(i, j), i, j, i, j + 1) : null, // izquierda
      ];
      const cut = e.filter((x): x is number => x !== null);
      if (cut.length === 2) link(cut[0], cut[1]);
      else if (cut.length === 4) {
        const center = f[j * W + i] + f[j * W + i + 1] + f[(j + 1) * W + i + 1] + f[(j + 1) * W + i] > 0;
        if (center === a) {
          link(e[0]!, e[1]!);
          link(e[2]!, e[3]!);
        } else {
          link(e[0]!, e[3]!);
          link(e[1]!, e[2]!);
        }
      }
    }
  }

  const seen = new Set<number>();
  const loops: [number, number][][] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: [number, number][] = [];
    let prev = -1;
    let cur = start;
    while (!seen.has(cur)) {
      seen.add(cur);
      loop.push(pts.get(cur)!);
      const nb = adj.get(cur)!;
      const next = nb[0] !== prev ? nb[0] : nb[1];
      prev = cur;
      cur = next;
      if (cur === undefined) break;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

function area(pts: THREE.Vector2[]) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

function pointInPolygon(p: THREE.Vector2, pts: THREE.Vector2[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function distToSegment(p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) {
  const ab = b.clone().sub(a);
  const len2 = ab.lengthSq();
  const t = len2 ? THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / len2, 0, 1) : 0;
  return a.clone().addScaledVector(ab, t).distanceTo(p);
}

function convexHull(points: THREE.Vector2[]) {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: THREE.Vector2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: THREE.Vector2[] = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Douglas–Peucker sobre un contorno cerrado. */
function simplify(pts: THREE.Vector2[], tol: number) {
  if (pts.length < 8) return pts;
  const open = [...pts, pts[0]];
  const keep = new Uint8Array(open.length);
  keep[0] = keep[open.length - 1] = 1;
  const stack: [number, number][] = [[0, open.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let best = -1;
    let dmax = tol;
    for (let i = s + 1; i < e; i++) {
      const d = distToSegment(open[i], open[s], open[e]);
      if (d > dmax) {
        dmax = d;
        best = i;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([s, best], [best, e]);
    }
  }
  const out = open.filter((_, i) => keep[i]);
  out.pop();
  return out;
}
