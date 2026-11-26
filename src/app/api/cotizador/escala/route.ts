/**
 * GET /api/cotizador/escala?aspect=2.1
 *
 * Para la barra de medida de la ficha: todos los tamaños del logo con esa proporción (ancho / alto)
 * y el tamaño de catálogo en el que cotiza cada uno, con el mismo cotizador que el checkout.
 */

import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/admin';
import { cotizarRectangular, getCotizadorCatalog } from '@/lib/cotizador';
import { cotizarGrupo } from '@/lib/cotizador/quote';
import { buildLogoScaleSteps } from '@/lib/cotizador/logoScale';
import { STAMP_SIZE_CATEGORIES } from '@/lib/stampSizeCategories';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const aspect = Number(new URL(request.url).searchParams.get('aspect'));
  if (!Number.isFinite(aspect) || aspect < 0.02 || aspect > 50) {
    return NextResponse.json({ error: 'Proporción inválida.' }, { status: 400 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Cotizador no disponible.' }, { status: 503 });
  }
  const catalog = await getCotizadorCatalog();
  if (!catalog) {
    return NextResponse.json({ error: 'No se pudo cargar el catálogo de precios.' }, { status: 503 });
  }

  // Precio por transferencia de cada tamaño, para reconocer en cuál cae cada cotización.
  const byPrice = new Map<number, (typeof STAMP_SIZE_CATEGORIES)[number]['key']>();
  for (const cat of STAMP_SIZE_CATEGORIES) {
    const p = cotizarGrupo(catalog, cat.grupo)?.transferencia;
    if (p) byPrice.set(p, cat.key);
  }

  const steps = buildLogoScaleSteps(aspect, (ancho, alto) => {
    const q = cotizarRectangular(catalog, ancho, alto);
    return q ? (byPrice.get(q.precio_transferencia_ars) ?? null) : null;
  });

  return NextResponse.json(
    { steps },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
  );
}
