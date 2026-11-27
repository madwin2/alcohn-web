/**
 * Muestra "medida en un objeto": el logo a la medida elegida sobre la foto de un producto.
 * Devuelve dos imágenes: el producto entero (para ver el tamaño) y el detalle de la marca
 * (para ver cómo queda el grabado de cerca).
 */
import path from 'path';
import sharp from 'sharp';
import { renderScene, type Photo } from './render';
import {
  logoMmFromLongSide,
  MOCKUP_PRODUCTS,
  PRODUCT_PHOTO,
  resolveProductPlacement,
  SPOT_LABEL,
  zoomCrop,
  type MockupProduct,
  type ProductPlacement,
  type ProductSpot,
} from './products';
import type { MockupScene } from './scenes';

/** Resolución a la que se hace el marcado del detalle (px por mm): la de las muestras de cuero y madera. */
const DETAIL_PPM = 17;
const MAIN_OUT_W = 1400;
const MAIN_RENDER_W = 2000;
const ZOOM_OUT_W = 1000;
const ZOOM_RENDER_MAX_W = 2600;

export type ProductMockupResult = {
  /** Producto entero con la marca. */
  buffer: Buffer;
  /** Detalle de la marca (null si no entra o no se pidió). */
  zoomBuffer: Buffer | null;
  productId: string;
  fits: boolean;
  spot: ProductSpot;
  spotLabel: string;
  logoMm: { width: number; height: number };
};

export type ProductSizeInput =
  /** Medida de la placa del sello: el logo entra adentro manteniendo su proporción. */
  | { widthMm: number; heightMm: number }
  /** Ancho real del dibujo del logo; el alto sale de su proporción. */
  | { logoWidthMm: number }
  /** Lado más largo del logo; el otro sale de su proporción. */
  | { longSideMm: number };

/** Recorte de la foto del producto, ampliado al ancho pedido. */
async function loadCrop(
  file: string,
  crop: { x: number; y: number; w: number; h: number },
  width: number,
): Promise<{ photo: Photo; left: number; top: number; cw: number }> {
  const left = Math.max(0, Math.round(crop.x));
  const top = Math.max(0, Math.round(crop.y));
  const cw = Math.min(Math.round(crop.w), PRODUCT_PHOTO.w - left);
  const ch = Math.min(Math.round(crop.h), PRODUCT_PHOTO.h - top);
  const { data, info } = await sharp(path.join(process.cwd(), 'public', 'mockup-scenes', file))
    .removeAlpha()
    .extract({ left, top, width: cw, height: ch })
    .resize({ width: Math.round(width), kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgb = new Float32Array(info.width * info.height * 3);
  for (let i = 0; i < rgb.length; i++) rgb[i] = data[i];
  return { photo: { rgb, w: info.width, h: info.height }, left, top, cw };
}

/** Marca el logo sobre un recorte de la foto, a la resolución pedida. */
async function renderCrop(
  preparedLogo: Buffer,
  product: MockupProduct,
  place: ProductPlacement,
  crop: { x: number; y: number; w: number; h: number },
  renderW: number,
  outW: number,
): Promise<Buffer> {
  const { photo, left, top, cw } = await loadCrop(product.file, crop, renderW);
  const k = photo.w / cw;
  const scene: MockupScene = {
    id: product.id,
    material: product.effect,
    file: product.file,
    cx: (place.cx - left) * k,
    cy: (place.cy - top) * k,
    pxPerMm: product.pxPerMm * k,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: photo.w * 2, hh: photo.h * 2 },
    light: product.light,
    defaultLongMm: place.wMm,
    complianceMm: 100,
    photoBlurPx: 0.45,
    photoNoise: 2,
    // Las texturas de material marcado están a 17 px por mm.
    burnTexture: { file: product.burnTexture, texPxPerMm: 17 },
  };
  const res = await renderScene(preparedLogo, scene, {
    exactLogoMm: { wMm: place.wMm, hMm: place.hMm },
    skipLogo: !place.fits,
    quality: 86,
    maxWidth: outW,
    photo,
  });
  return res.buffer;
}

/**
 * Hasta dónde llega el dibujo desde el centro de su recuadro, como fracción de la media diagonal
 * (mismo criterio que `trimLogoImageForPreview` en el navegador). El logo preparado es negro sobre
 * transparente: es dibujo todo lo que tiene alpha.
 */
export async function measureInkRadiusFrac(preparedLogo: Buffer): Promise<number> {
  const { data, info } = await sharp(preparedLogo)
    .ensureAlpha()
    .resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * channels + 3] > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return 1;
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  let maxD2 = 0;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (data[(y * w + x) * channels + 3] <= 32) continue;
      const dx = Math.abs(x - midX) + 0.5;
      const dy = Math.abs(y - midY) + 0.5;
      maxD2 = Math.max(maxD2, dx * dx + dy * dy);
    }
  }
  const halfDiag = Math.hypot((maxX - minX + 1) / 2, (maxY - minY + 1) / 2);
  return Math.min(1, Math.max(0.3, Math.sqrt(maxD2) / Math.max(1, halfDiag)));
}

export async function renderProductMockup(
  preparedLogo: Buffer,
  productId: string,
  size: ProductSizeInput,
  opts?: { zoom?: boolean; inkRadiusFrac?: number },
): Promise<ProductMockupResult> {
  const product = MOCKUP_PRODUCTS[productId];
  if (!product) throw new Error(`Producto desconocido: ${productId}`);
  const meta = await sharp(preparedLogo).metadata();
  const aspect = (meta.width ?? 1) / Math.max(1, meta.height ?? 1);
  let sizeMm: { widthMm: number; heightMm: number };
  if ('longSideMm' in size) {
    const { wMm, hMm } = logoMmFromLongSide(aspect, size.longSideMm);
    sizeMm = { widthMm: wMm, heightMm: hMm };
  } else if ('logoWidthMm' in size) {
    sizeMm = { widthMm: size.logoWidthMm, heightMm: size.logoWidthMm / aspect };
  } else {
    sizeMm = size;
  }
  // El navegador manda su medición (así los dos deciden igual si entra); si no, se mide acá.
  const ink =
    typeof opts?.inkRadiusFrac === 'number' && Number.isFinite(opts.inkRadiusFrac)
      ? opts.inkRadiusFrac
      : product.area.kind === 'circle'
        ? await measureInkRadiusFrac(preparedLogo)
        : 1;
  const place = resolveProductPlacement(product, aspect, sizeMm, ink);

  // Producto entero: el marcado a una resolución intermedia (la marca se ve más chica).
  const full = { x: 0, y: 0, w: PRODUCT_PHOTO.w, h: PRODUCT_PHOTO.h };
  const buffer = await renderCrop(preparedLogo, product, place, full, MAIN_RENDER_W, MAIN_OUT_W);

  // Detalle: el recorte alrededor de la marca, a la resolución de las muestras planas.
  let zoomBuffer: Buffer | null = null;
  if (place.fits && opts?.zoom !== false) {
    const crop = zoomCrop(product, place);
    const renderW = Math.max(ZOOM_OUT_W, Math.min(ZOOM_RENDER_MAX_W, (crop.w * DETAIL_PPM) / product.pxPerMm));
    zoomBuffer = await renderCrop(preparedLogo, product, place, crop, renderW, ZOOM_OUT_W);
  }

  return {
    buffer,
    zoomBuffer,
    productId,
    fits: place.fits,
    spot: place.spot,
    spotLabel: SPOT_LABEL[place.spot],
    logoMm: { width: place.wMm, height: place.hMm },
  };
}
