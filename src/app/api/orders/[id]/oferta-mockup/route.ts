/**
 * GET /api/orders/[id]/oferta-mockup?oferta=<offerId>&material=cuero|madera|pan|lacre
 *
 * Muestra de cada sello recomendado en "Sumá algo más" (`stampOffers`), sobre el material
 * en el que el cliente usa su sello, con el mismo generador de mockups de la web:
 *  - `version-…`: su logo (el vector del sello si ya está; si no, el logo preparado de la
 *    muestra que vio al comprar), a la medida nueva.
 *  - `estandar-…`: el diseño del sello patrio (`STANDARD_ART`), a su medida.
 * La oferta tiene que ser de ese pedido (se recalcula acá). Devuelve JPEG.
 */

import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { getSupabaseAdminNoStore as getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase/admin';
import { generateRealisticMockup } from '@/lib/mockupGenerator';
import { getOrderTracking, isOrderId } from '@/lib/orders/orderTracking';
import { STANDARD_ART } from '@/lib/orders/stampOffers';
import { EXAMPLE_VECTOR, buildExampleCases, isExampleOrderId } from '@/lib/orders/orderExamples';
import { getCotizadorCatalog } from '@/lib/cotizador/catalogCache';
import { cotizarRectangularMm } from '@/lib/cotizador/quote';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MATERIALES = new Set(['cuero', 'madera', 'pan', 'lacre']);
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function storageUrl(url: unknown): string | null {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  return typeof url === 'string' && base && url.startsWith(`${base}/storage/v1/object/public/`) ? url : null;
}

/** Logo del cliente para la versión: vector del sello o logo preparado de su muestra. */
async function customerLogoUrl(orderId: string, sourceId: string | null): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data: orden } = await supabase
    .from('ordenes')
    .select('mockup_solicitud_id, carrito_json')
    .eq('id', orderId)
    .maybeSingle();
  const { data: rows } = await supabase
    .from('sellos')
    .select('id, archivo_vector_preview, mockup_solicitud_id')
    .eq('orden_id', orderId);
  const list = (rows ?? []) as { id: string; archivo_vector_preview: string | null; mockup_solicitud_id: string | null }[];
  const src = list.find((r) => r.id === sourceId) ?? null;
  const vector = storageUrl(src?.archivo_vector_preview);
  if (vector && vector.includes('/public/vector/')) return vector;

  const cart = Array.isArray(orden?.carrito_json) ? (orden.carrito_json as { mockupSolicitudId?: unknown }[]) : [];
  const solicitudId =
    src?.mockup_solicitud_id ??
    list.find((r) => r.mockup_solicitud_id)?.mockup_solicitud_id ??
    (cart.find((l) => typeof l.mockupSolicitudId === 'string')?.mockupSolicitudId as string | undefined) ??
    (orden?.mockup_solicitud_id as string | null) ??
    null;
  if (!solicitudId) return null;
  const { data: sol } = await supabase
    .from('mockup_solicitudes')
    .select('imagen_optimizada_url, archivo_base_url')
    .eq('id', solicitudId)
    .maybeSingle();
  return storageUrl(sol?.imagen_optimizada_url) ?? storageUrl(sol?.archivo_base_url);
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const url = new URL(req.url);
  const offerId = url.searchParams.get('oferta') || '';
  const material = url.searchParams.get('material') || 'cuero';
  if (!isOrderId(params.id) || !MATERIALES.has(material) || !/^[a-z0-9×,x.-]{3,80}$/i.test(offerId)) {
    return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400, headers: NO_STORE });
  }
  const example = isExampleOrderId(params.id);
  if (!example && !isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Sin base' }, { status: 503, headers: NO_STORE });
  }

  // La oferta, recalculada para ese pedido (no se le cree al cliente la medida ni el diseño).
  let tracking;
  if (example) {
    const catalog = await getCotizadorCatalog().catch(() => null);
    const cotizar = catalog ? (w: number, h: number) => cotizarRectangularMm(catalog, w, h)?.precio_transferencia_ars ?? null : null;
    tracking = buildExampleCases(cotizar).find((c) => c.tracking.id === params.id)?.tracking ?? null;
  } else {
    tracking = await getOrderTracking(params.id);
  }
  const offer = tracking?.stampOffers.find((o) => o.id === offerId);
  if (!tracking || !offer || !offer.mockup) {
    return NextResponse.json({ error: 'Sin muestra' }, { status: 404, headers: NO_STORE });
  }

  let artUrl: string | null;
  if (offer.kind === 'estandar') {
    const art = offer.slug ? STANDARD_ART[offer.slug] : null;
    artUrl = art ? new URL(art, req.url).toString() : null;
  } else {
    artUrl = example ? new URL(EXAMPLE_VECTOR, req.url).toString() : await customerLogoUrl(params.id, offer.sourceId);
  }
  if (!artUrl) return NextResponse.json({ error: 'Sin dibujo' }, { status: 404, headers: NO_STORE });

  try {
    const res = await fetch(artUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`dibujo ${res.status}`);
    const raw = Buffer.from(await res.arrayBuffer());
    const png = await sharp(raw, { density: 300 })
      .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: false })
      .png()
      .toBuffer();

    // La medida de la oferta, en la orientación del dibujo (lado largo con lado largo).
    const meta = await sharp(png).metadata();
    const portrait = (meta.height ?? 0) > (meta.width ?? 0);
    // Es una miniatura cuadrada: si el sello es muy largo, se achica para que entre entero
    // (más de ~45 mm se corta al recortar la escena al cuadrado).
    const k = Math.min(1, 45 / Math.max(offer.widthMm, offer.heightMm));
    const long = Math.max(offer.widthMm, offer.heightMm) * k;
    const short = Math.min(offer.widthMm, offer.heightMm) * k;
    const sizeMm = portrait ? { widthMm: short, heightMm: long } : { widthMm: long, heightMm: short };

    const { buffer } = await generateRealisticMockup(`data:image/png;base64,${png.toString('base64')}`, material, {
      sizeMm,
      // Escenas que no usan la medida real (cuero): tamaño de presentación que entra en el cuadrado.
      // Los de una línea (muy finos) aprovechan más el ancho para que se lea el texto.
      displayLongMm: Math.min(long, long / short >= 6 ? 56 : 40),
      uso: tracking.useProfile.usoSlug,
    });
    // Miniatura cuadrada (la tarjeta es cuadrada): recorte centrado, más liviana.
    const square = await sharp(buffer).resize(720, 720, { fit: 'cover', position: 'centre' }).jpeg({ quality: 84 }).toBuffer();

    return new NextResponse(new Uint8Array(square), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch (err) {
    console.error('[pedido/oferta-mockup]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'No se pudo generar' }, { status: 500, headers: NO_STORE });
  }
}
