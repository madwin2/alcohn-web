/**
 * Geometría compartida de la historia del proceso (dibujo → vector → mecanizado).
 *
 * Todo se ubica en coordenadas del "tablero": la foto del dibujo a lápiz (1536 × 1024).
 * El vector de marca se lleva al tablero con LOGO_TO_ART, medido para que calce
 * sobre el dibujo. La cámara lleva el tablero a píxeles de pantalla.
 */

export const SKETCH = {
  src: '/images/proceso/logo-dibujo-lapiz.webp',
  width: 1536,
  height: 1024,
};
/** Línea roja de margen de la hoja rayada, en píxeles de la imagen del boceto. */
export const SKETCH_MARGIN_X = 116;

/** Vector de marca (viewBox del SVG original) → tablero. */
export const LOGO_TO_ART = { scale: 6.1991, tx: -26.48, ty: -16.89 };

/** Caja del logo dibujado en el tablero. */
export const LOGO_BOX = { x: 547, y: 347, w: 434, h: 326 };
export const LOGO_CENTER = { x: LOGO_BOX.x + LOGO_BOX.w / 2, y: LOGO_BOX.y + LOGO_BOX.h / 2 };

/**
 * Igual que el sello 3D (BronzeStamp3D): bloque de 40 mm de ancho con el logo a 1 mm del borde,
 * o sea logo de 38 mm. Relieve de 3 mm con flanco a 15°: visto desde arriba, el pie del flanco
 * queda 0,8 mm por fuera del contorno.
 */
export const STAMP_WIDTH_MM = 40;
const MARGIN_MM = 1;
export const MM_PER_ART = (STAMP_WIDTH_MM - 2 * MARGIN_MM) / LOGO_BOX.w;
const MARGIN = MARGIN_MM / MM_PER_ART;
export const BLOCK = {
  x: LOGO_BOX.x - MARGIN,
  y: LOGO_BOX.y - MARGIN,
  w: LOGO_BOX.w + 2 * MARGIN,
  h: LOGO_BOX.h + 2 * MARGIN,
};
export const FLANK = (3 * Math.tan((15 * Math.PI) / 180)) / MM_PER_ART;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ------------------------------------------------------------------ */
/* Nodos del vector                                                    */
/* ------------------------------------------------------------------ */

export type VectorNode = { x: number; y: number; frac: number };

const PARAMS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, z: 0 };

/**
 * Extremos de cada segmento del path (sin curvas de control), agrupados en "nodos":
 * las esquinas redondeadas del vector son muchas curvas chiquitas y se ven como un solo vértice.
 * `frac` es la posición aproximada del nodo a lo largo del trazado (0–1).
 */
export function pathNodes(d: string, mergeDist = 1.4): VectorNode[] {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const raw: { x: number; y: number; len: number }[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let len = 0;
  let cmd = '';
  let i = 0;

  const push = (x: number, y: number, draw: boolean) => {
    if (draw) len += Math.hypot(x - cx, y - cy);
    cx = x;
    cy = y;
    raw.push({ x, y, len });
  };

  while (i < tokens.length) {
    const tok = tokens[i];
    if (/[A-Za-z]/.test(tok)) {
      cmd = tok;
      i += 1;
      if (cmd === 'Z' || cmd === 'z') {
        push(sx, sy, true);
        continue;
      }
    }
    const lower = cmd.toLowerCase();
    const n = PARAMS[lower];
    if (!n) {
      i += 1;
      continue;
    }
    const p = tokens.slice(i, i + n).map(Number);
    i += n;
    const rel = cmd === lower;
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    switch (lower) {
      case 'm':
        cx = p[0] + ox;
        cy = p[1] + oy;
        sx = cx;
        sy = cy;
        raw.push({ x: cx, y: cy, len });
        cmd = rel ? 'l' : 'L';
        break;
      case 'h':
        push(p[0] + ox, cy, true);
        break;
      case 'v':
        push(cx, p[0] + oy, true);
        break;
      default:
        push(p[n - 2] + ox, p[n - 1] + oy, true);
    }
  }

  const total = len || 1;
  const nodes: VectorNode[] = [];
  let group: typeof raw = [];
  const flush = () => {
    if (!group.length) return;
    const x = group.reduce((s, q) => s + q.x, 0) / group.length;
    const y = group.reduce((s, q) => s + q.y, 0) / group.length;
    nodes.push({ x, y, frac: group[0].len / total });
    group = [];
  };
  for (const pt of raw) {
    const last = group[group.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) > mergeDist) flush();
    group.push(pt);
  }
  flush();

  // Quita duplicados (el cierre de cada subtrazado vuelve al primer nodo).
  return nodes.filter(
    (node, idx) => !nodes.slice(0, idx).some((o) => Math.hypot(o.x - node.x, o.y - node.y) < mergeDist)
  );
}

/* ------------------------------------------------------------------ */
/* Cámara                                                              */
/* ------------------------------------------------------------------ */

/** pantalla = a · tablero + (e, f) */
export type Camera = { a: number; e: number; f: number };

export function coverScale(width: number, height: number) {
  return Math.max(width / SKETCH.width, height / SKETCH.height);
}

/**
 * Cámara que lleva `focus` (punto del tablero) a (fx·W, fy·H) con `zoom` relativo
 * a la escala que cubre la pantalla. Con `paperClamp` = 1 no deja ver bordes del papel.
 */
export function computeCamera(
  width: number,
  height: number,
  zoom: number,
  fx: number,
  fy: number,
  paperClamp: number
): Camera {
  const a = coverScale(width, height) * zoom;
  let e = fx * width - a * LOGO_CENTER.x;
  let f = fy * height - a * LOGO_CENTER.y;
  if (paperClamp > 0 && a * SKETCH.width >= width && a * SKETCH.height >= height) {
    const ce = Math.min(0, Math.max(width - a * SKETCH.width, e));
    const cf = Math.min(0, Math.max(height - a * SKETCH.height, f));
    e = lerp(e, ce, paperClamp);
    f = lerp(f, cf, paperClamp);
  }
  return { a, e, f };
}
