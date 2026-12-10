/**
 * GET /api/orders/[id]/mockup?sello=<selloId>&material=cuero|madera|pan|lacre
 *
 * "Cómo marca" en la página del pedido: el vector del sello (el mismo que sigue la fresa)
 * pasado por el generador de mockups de la web, sobre el material elegido.
 * Devuelve la imagen JPEG. El sello tiene que ser de ese pedido.
 */

import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { getSupabaseAdminNoStore as getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase/admin';
import { generateRealisticMockup } from '@/lib/mockupGenerator';
import { isOrderId } from '@/lib/orders/orderTracking';
import { EXAMPLE_VECTOR, isExampleOrderId } from '@/lib/orders/orderExamples';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MATERIALES = new Set(['cuero', 'madera', 'pan', 'lacre']);
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const url = new URL(req.url);
  const selloId = url.searchParams.get('sello') || '';
  const material = url.searchParams.get('material') || 'cuero';
  if (!isOrderId(params.id) || !isOrderId(selloId) || !MATERIALES.has(material)) {
    return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400, headers: NO_STORE });
  }
  // Pedidos de ejemplo (`/pedido/ejemplos`): el vector de ejemplo de la web.
  const example = isExampleOrderId(params.id);
  if (!example && !isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Sin base' }, { status: 503, headers: NO_STORE });
  }

  const sello = example
    ? { archivo_vector_preview: new URL(EXAMPLE_VECTOR, req.url).toString(), ancho_fabricacion_mm: 40, largo_fabricacion_mm: 9.8 }
    : (
        await getSupabaseAdmin()
          .from('sellos')
          .select('id, orden_id, archivo_vector_preview, ancho_fabricacion_mm, largo_fabricacion_mm')
          .eq('id', selloId)
          .eq('orden_id', params.id)
          .maybeSingle()
      ).data;

  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const vectorUrl = typeof sello?.archivo_vector_preview === 'string' ? sello.archivo_vector_preview : '';
  if (!sello || (!example && (!base || !vectorUrl.startsWith(`${base}/storage/v1/object/public/vector/`)))) {
    return NextResponse.json({ error: 'Sin vector' }, { status: 404, headers: NO_STORE });
  }

  try {
    const svgRes = await fetch(vectorUrl, { cache: 'no-store' });
    if (!svgRes.ok) throw new Error(`vector ${svgRes.status}`);
    const svg = Buffer.from(await svgRes.arrayBuffer());

    // El vector va al derecho: así queda la marca. Negro sobre transparente, como un logo subido.
    const png = await sharp(svg, { density: 300 })
      .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: false })
      .png()
      .toBuffer();

    const w = num(sello.ancho_fabricacion_mm);
    const h = num(sello.largo_fabricacion_mm);
    const { buffer } = await generateRealisticMockup(`data:image/png;base64,${png.toString('base64')}`, material, {
      sizeMm: w && h ? { widthMm: w, heightMm: h } : null,
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'image/jpeg',
        // La URL cambia si cambia el vector (el front manda `v`): se puede guardar.
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, immutable',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch (err) {
    console.error('[pedido/mockup]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'No se pudo generar' }, { status: 500, headers: NO_STORE });
  }
}
