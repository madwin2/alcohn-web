import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { prepareLogoForStamp } from '@/lib/logoStampPrepare';
import { renderProductMockup } from '@/lib/mockupScenes/productRender';
import { MOCKUP_PRODUCTS } from '@/lib/mockupScenes/products';

export const maxDuration = 60;

/** "40x30mm" → { widthMm: 40, heightMm: 30 }. */
function parseSizeMm(size: string): { widthMm: number; heightMm: number } | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*$/i.exec(size);
  if (!m) return null;
  const widthMm = Number(m[1].replace(',', '.'));
  const heightMm = Number(m[2].replace(',', '.'));
  return widthMm > 0 && heightMm > 0 && widthMm <= 400 && heightMm <= 400 ? { widthMm, heightMm } : null;
}

function logoToBuffer(logo: string): Buffer {
  const trimmed = logo.trim();
  const match = /^data:[^;]+;base64,([\s\S]+)$/.exec(trimmed);
  return Buffer.from((match ? match[1] : trimmed).replace(/\s/g, ''), 'base64');
}

/**
 * Muestra "medida en un objeto": el logo a la medida elegida sobre la foto de un producto.
 * Body: { logo (data URL o base64), objeto (id del producto), y ladoMayorMm, anchoLogoMm o size ("40x20mm") }.
 * Devuelve el producto entero (`imageUrl`) y el detalle de la marca (`zoomUrl`).
 */
export async function POST(request: NextRequest) {
  try {
    const { logo, size, objeto, anchoLogoMm, ladoMayorMm, detalle, tintaFrac } = await request.json();
    // Medida: `ladoMayorMm` (lado más largo del logo) o `anchoLogoMm` (ancho del dibujo); el otro lado
    // sale de la proporción del logo. Si no, `size` = placa del sello ("40x20mm").
    const lado = Number(ladoMayorMm);
    const ancho = Number(anchoLogoMm);
    const okMm = (v: number) => Number.isFinite(v) && v > 0 && v <= 400;
    const sizeMm = okMm(lado)
      ? { longSideMm: lado }
      : okMm(ancho)
        ? { logoWidthMm: ancho }
        : typeof size === 'string'
          ? parseSizeMm(size)
          : null;
    if (typeof logo !== 'string' || !logo || !sizeMm || typeof objeto !== 'string' || !MOCKUP_PRODUCTS[objeto]) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_PARAMETERS', message: 'Faltan parámetros: logo, size, objeto' } },
        { status: 400 },
      );
    }
    const prepared = await prepareLogoForStamp(logoToBuffer(logo));
    const meta = await sharp(prepared).metadata();
    if (!meta.width || !meta.height || meta.width < 2 || meta.height < 2) {
      throw new Error('No se detectó dibujo en el logo.');
    }
    // `tintaFrac`: hasta dónde llega el dibujo (lo mide el navegador), para decidir igual si entra.
    const ink = Number(tintaFrac);
    const res = await renderProductMockup(prepared, objeto, sizeMm, {
      zoom: detalle !== false,
      inkRadiusFrac: Number.isFinite(ink) && ink > 0 && ink <= 1 ? ink : undefined,
    });
    return NextResponse.json({
      success: true,
      imageUrl: `data:image/jpeg;base64,${res.buffer.toString('base64')}`,
      zoomUrl: res.zoomBuffer ? `data:image/jpeg;base64,${res.zoomBuffer.toString('base64')}` : null,
      fits: res.fits,
      spot: res.spot,
      spotLabel: res.spotLabel,
      logoMm: res.logoMm,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al generar la muestra';
    console.error('Error generando muestra en producto:', error);
    return NextResponse.json({ success: false, error: { code: 'PROCESSING_ERROR', message } }, { status: 500 });
  }
}
