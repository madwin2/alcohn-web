/*
 * Cierre de la historia del proceso: un mat de corte "de diseño" a pantalla completa
 * (grilla con cruces, reglas numeradas, diagonales con sus ángulos y luz de ventana) y,
 * en el centro, la foto del cuero marcado a presión con el logo.
 *
 * Todo en píxeles de pantalla. La grilla es densa (unas 32 columnas, como un mat de verdad
 * visto entero) y tiene una intersección justo en el centro del cuero.
 */

/** Foto del cuero con el logo ya marcado a presión, recortada al cuero (988 × 646 px). */
export const LEATHER_SRC = '/images/proceso/cuero-marcado.webp';
export const LEATHER_ASPECT = 988 / 646;

export type Box = { x: number; y: number; w: number; h: number };

type MatLayout = {
  width: number;
  height: number;
  /** Centro del cuero (y del sello) en pantalla: ahí cae una intersección de la grilla. */
  cx: number;
  cy: number;
  /** Cajas de texto alineadas a la grilla: negro translúcido con la grilla fina por encima. */
  boxes?: Box[];
};

/**
 * Lado de la celda de la grilla del mat. Desktop: 32 módulos entre los márgenes de 20 px de la
 * home, así una línea cae justo en cada margen. Antes de eso, unas 32 columnas.
 */
export const matCell = (width: number) =>
  width >= 1024
    ? (width - 40) / 32
    : width < 768
      ? // Celular: módulos el doble de grandes (unos 7 × 12 en vez de 14 × 24). Menos líneas y
        // cruces: la pantalla se lee mejor y hay menos para pintar.
        Math.max(44, Math.min(56, width / 8))
      : Math.max(24, Math.min(56, width / 32));
/** Margen del marco del mat (arriba y abajo; en desktop el mat va de borde a borde a los lados). */
export const matMargin = (width: number) => (width < 768 ? 16 : Math.round(Math.min(56, matCell(width)) * 0.75));
/** Marco a los lados: en desktop pegado al borde (los textos usan el margen de 20 px de la home). */
export const matSideMargin = (width: number) => (width >= 1024 ? 6 : matMargin(width));

const LINE = 'rgba(232,236,233,';

/** Dibuja el mat. `dpr` para que las líneas queden nítidas. */
export function drawMat(canvas: HTMLCanvasElement, layout: MatLayout, dpr: number) {
  const { width: W, height: H, cx, cy } = layout;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return; // sin memoria para el lienzo: queda el fondo oscuro de la capa
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const cell = matCell(W);
  const margin = matMargin(W);
  const side = matSideMargin(W);
  const x0 = side;
  const y0 = margin;
  const x1 = W - side;
  const y1 = H - margin;

  // Fondo: negro con un poco de verde (la luz de ventana va al final, por encima de todo).
  ctx.fillStyle = '#0d0f0e';
  ctx.fillRect(0, 0, W, H);
  // Grilla anclada al centro del cuero.
  const gx = (v: number) => cx + v * cell;
  const gy = (v: number) => cy + v * cell;
  const iMin = Math.ceil((x0 - cx) / cell);
  const iMax = Math.floor((x1 - cx) / cell);
  const jMin = Math.ceil((y0 - cy) / cell);
  const jMax = Math.floor((y1 - cy) / cell);

  // Zonas de texto: sin caja. El mat se abre: adentro no se dibujan líneas (grilla, diagonales,
  // arcos) ni las cruces interiores; quedan el fondo, la luz y las cruces del borde, enteras.
  const boxes = layout.boxes ?? [];
  const inBox = (x: number, y: number) =>
    boxes.some((b) => x > b.x + 1 && x < b.x + b.w - 1 && y > b.y + 1 && y < b.y + b.h - 1);
  /** Recorta el dibujo a todo el lienzo menos las zonas de texto. */
  const clipOutBoxes = () => {
    if (!boxes.length) return;
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    for (const b of boxes) ctx.rect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
    ctx.clip('evenodd');
  };
  ctx.save();
  clipOutBoxes();

  // Subdivisión de medio cm, muy suave.
  ctx.lineWidth = 1;
  ctx.strokeStyle = `${LINE}0.04)`;
  ctx.beginPath();
  for (let i = iMin - 1; i <= iMax; i += 1) {
    const x = Math.round(gx(i + 0.5)) + 0.5;
    if (x > x0 && x < x1) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
  }
  for (let j = jMin - 1; j <= jMax; j += 1) {
    const y = Math.round(gy(j + 0.5)) + 0.5;
    if (y > y0 && y < y1) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
  }
  ctx.stroke();

  // Líneas de 1 cm, más marcadas cada 5.
  for (const major of [false, true]) {
    ctx.strokeStyle = major ? `${LINE}0.2)` : `${LINE}0.08)`;
    ctx.beginPath();
    for (let i = iMin; i <= iMax; i += 1) {
      if ((Math.abs(i) % 5 === 0) !== major) continue;
      const x = Math.round(gx(i)) + 0.5;
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let j = jMin; j <= jMax; j += 1) {
      if ((Math.abs(j) % 5 === 0) !== major) continue;
      const y = Math.round(gy(j)) + 0.5;
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Cruces en cada intersección.
  const arm = Math.max(4, Math.min(7, cell * 0.12));
  ctx.strokeStyle = `${LINE}0.62)`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = iMin; i <= iMax; i += 1) {
    for (let j = jMin; j <= jMax; j += 1) {
      const x = Math.round(gx(i)) + 0.5;
      const y = Math.round(gy(j)) + 0.5;
      if (inBox(x, y)) continue;
      ctx.moveTo(x - arm, y);
      ctx.lineTo(x + arm, y);
      ctx.moveTo(x, y - arm);
      ctx.lineTo(x, y + arm);
    }
  }
  ctx.stroke();

  // Marco.
  ctx.strokeStyle = `${LINE}0.35)`;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0, y1 - y0);

  // Reglas numeradas (cm) en los cuatro bordes, contando desde abajo a la izquierda.
  ctx.fillStyle = `${LINE}0.42)`;
  ctx.font = `500 ${W < 768 ? 8 : 9}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (let i = iMin; i <= iMax; i += 1) {
    const n = String(i - iMin);
    ctx.fillText(n, gx(i), y0 - margin * 0.45);
    ctx.fillText(n, gx(i), y1 + margin * 0.45);
  }
  // Reglas laterales solo si el marco deja lugar (en desktop el mat llega al borde).
  if (side >= 16)
    for (let j = jMin; j <= jMax; j += 1) {
      const n = String(jMax - j);
      ctx.fillText(n, x0 - side * 0.45, gy(j));
      ctx.fillText(n, x1 + side * 0.45, gy(j));
    }
  // Marcas de regla entre números.
  ctx.strokeStyle = `${LINE}0.3)`;
  ctx.beginPath();
  for (let i = iMin - 1; i <= iMax; i += 1) {
    for (let k = 1; k < 10; k += 1) {
      const x = Math.round(gx(i + k / 10)) + 0.5;
      if (x <= x0 || x >= x1) continue;
      const len = k === 5 ? 6 : 3;
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + len);
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y1 - len);
    }
  }
  ctx.stroke();

  // Diagonales desde la esquina de abajo a la izquierda: 45° llena, el resto punteadas, con su ángulo.
  const ox = gx(iMin);
  const oy = gy(jMax);
  const reach = Math.hypot(W, H) * 1.2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.clip();
  clipOutBoxes();
  ctx.font = `500 ${W < 768 ? 8 : 9}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  for (const deg of [15, 30, 45, 60, 75]) {
    const a = (deg * Math.PI) / 180;
    ctx.strokeStyle = deg === 45 ? `${LINE}0.5)` : `${LINE}0.24)`;
    ctx.lineWidth = deg === 45 ? 1.2 : 1;
    ctx.setLineDash(deg === 45 ? [] : [6, 6]);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(a) * reach, oy - Math.sin(a) * reach);
    ctx.stroke();
    const r = cell * 3.2;
    ctx.fillStyle = `${LINE}0.5)`;
    ctx.fillText(`${deg}°`, ox + Math.cos(a) * r + 10, oy - Math.sin(a) * r - 4);
  }
  // Arcos de transportador.
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = `${LINE}0.22)`;
  for (const r of [cell * 4, cell * 8]) {
    ctx.beginPath();
    ctx.arc(ox, oy, r, -Math.PI / 2, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Luz de ventana: bandas diagonales difusas que pasan también por encima de las cajas.
  // (degradés, sin ctx.filter: Safari no lo soporta)
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.55);
  const span = Math.hypot(W, H);
  const bands = [
    [-0.42, 0.16, 0.06],
    [-0.14, 0.09, 0.04],
    [0.1, 0.2, 0.065],
    [0.38, 0.11, 0.035],
  ];
  for (const [pos, size, alpha] of bands) {
    const top = pos * span;
    const h = size * span;
    const g = ctx.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, 'rgba(255,236,205,0)');
    g.addColorStop(0.5, `rgba(255,236,205,${alpha})`);
    g.addColorStop(1, 'rgba(255,236,205,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-span, top, span * 2, h);
  }
  ctx.restore();
}

/** Dibuja la foto del cuero marcado. Devuelve el tamaño en pantalla. */
/** Marca del logo en la foto del cuero (fracciones de la foto): centro y ancho. */
export const LEATHER_LOGO = { cx: 495 / 988, cy: 302 / 646, w: 390 / 988 };

export function drawLeather(canvas: HTMLCanvasElement, photo: HTMLImageElement, widthPx: number, dpr: number) {
  const W = Math.round(widthPx);
  const H = Math.round(widthPx / LEATHER_ASPECT);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, W, H);
  return { width: W, height: H };
}

/** Ancho del cuero en pantalla: protagonista, pero dejando ver el mat alrededor. */
export const leatherWidthFor = (stageWidth: number, stageHeight: number) =>
  stageWidth < 768 ? stageWidth * 0.78 : Math.min(stageWidth * 0.36, stageHeight * 0.62 * LEATHER_ASPECT, 600);
