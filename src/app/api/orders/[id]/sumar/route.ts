/**
 * POST /api/orders/[id]/sumar
 *
 * "Sumá algo más" desde la página del pedido: agrega un accesorio u otro sello al pedido
 * que ya existe, sin pasar por el checkout. El ítem entra a `sellos` como cualquier otro
 * (los triggers de la app recalculan totales y saldo) y se suma al saldo del pedido, que el
 * cliente abona por transferencia junto con el resto antes del envío.
 *
 * Body:
 *   { tipo: 'accesorio', slug, key }
 *   { tipo: 'sello', solicitudId, widthMm, heightMm, usoSlug, key }
 * `key`: id al azar del cliente para no duplicar si se manda dos veces.
 *
 * Solo pedidos de Argentina, de venta, pagados y que no salieron (`canAddDirect`). Hasta
 * MAX_ADDED ítems sumados desde la web por pedido. El precio lo calcula el servidor.
 */

import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdminNoStore as getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase/admin';
import { getOrderTracking, isOrderId } from '@/lib/orders/orderTracking';
import { buildSellosInsertsFromCart } from '@/lib/supabase/sellosFromCart';
import { publishMockupLogoToBaseBucket } from '@/lib/supabase/publishMockupToBase';
import { resolveWizardAddon } from '@/lib/wizardAddons';
import { cotizarRectangularMm, getCotizadorCatalog } from '@/lib/cotizador';
import { isValidStampSizeMm } from '@/lib/cotizador/stampSizeLimits';
import { getStampUseCaseBySlug, wizardStampProcess } from '@/data/stampUseCases';
import type { CartItem } from '@/lib/cart';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ADDED = 6;
const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

type Body =
  | { tipo: 'accesorio'; slug?: unknown; key?: unknown }
  | { tipo: 'sello'; solicitudId?: unknown; widthMm?: unknown; heightMm?: unknown; usoSlug?: unknown; key?: unknown };

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: HEADERS });
}

function cmLabel(mm: number): string {
  return (mm / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 });
}

async function notifyTeam(supabase: SupabaseClient, ordenId: string, titulo: string, metadata: Record<string, unknown>) {
  try {
    await supabase.from('notificaciones').insert({
      tipo: 'web_item_sumado',
      area: 'ventas',
      titulo,
      cuerpo: 'Lo sumó el cliente desde la página de su pedido. Se agregó al saldo.',
      entidad_tipo: 'orden',
      entidad_id: ordenId,
      link_path: '/pedidos',
      severidad: 'warning',
      metadata,
    } as never);
  } catch (err) {
    console.error('[pedido/sumar] notificación', err);
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!isOrderId(params.id)) return fail(400, 'Pedido inválido');
  if (!isSupabaseConfigured()) return fail(503, 'Servicio no disponible');

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return fail(400, 'Datos inválidos');
  }
  const key = typeof body.key === 'string' && /^[a-z0-9-]{8,64}$/i.test(body.key) ? body.key : null;
  if (!key) return fail(400, 'Falta la clave del pedido');

  const tracking = await getOrderTracking(params.id);
  if (!tracking) return fail(404, 'Pedido no encontrado');
  if (!tracking.canAddDirect) return fail(409, 'Este pedido ya no admite sumar ítems desde la web. Escribinos por WhatsApp.');

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from('sellos')
    .select('id, item_config')
    .eq('orden_id', params.id);
  const added = ((existing ?? []) as { id: string; item_config: Record<string, unknown> | null }[]).filter(
    (s) => s.item_config?.origen === 'pagina_pedido'
  );
  // Reintento del mismo clic: ya está sumado.
  if (added.some((s) => s.item_config?.sumado_key === key)) {
    return NextResponse.json({ ok: true, tracking }, { headers: HEADERS });
  }
  if (added.length >= MAX_ADDED) return fail(429, 'Ya sumaste varios ítems. Para más, escribinos por WhatsApp.');

  const { data: orden } = await supabase.from('ordenes').select('cliente_id').eq('id', params.id).maybeSingle();

  let line: CartItem;
  let solicitudId: string | null = null;
  let resumen: string;

  if (body.tipo === 'accesorio') {
    const slug = typeof body.slug === 'string' ? body.slug : '';
    const addon = resolveWizardAddon(slug, tracking.useProfile.usoSlug);
    if (!addon || !tracking.suggestions.some((s) => s.slug === slug)) return fail(400, 'Accesorio no disponible');
    line = {
      id: `${addon.accessory.slug}-pedido`,
      title: addon.accessory.title,
      collection: 'Accesorios',
      material: 'Accesorio',
      process: '—',
      variantSize: addon.variantLabel,
      // El saldo se paga por transferencia: precio de transferencia.
      price: addon.transferPrice,
      qty: 1,
      image: addon.accessory.image,
      designSlug: addon.accessory.slug,
    };
    resumen = addon.accessory.title;
  } else if (body.tipo === 'sello') {
    const sid = typeof body.solicitudId === 'string' && isOrderId(body.solicitudId) ? body.solicitudId : null;
    const w = typeof body.widthMm === 'number' ? Math.round(body.widthMm) : NaN;
    const h = typeof body.heightMm === 'number' ? Math.round(body.heightMm) : NaN;
    const usoSlug = typeof body.usoSlug === 'string' && getStampUseCaseBySlug(body.usoSlug) ? body.usoSlug : 'para-cuero';
    if (!sid) return fail(400, 'Falta el logo');
    if (!Number.isFinite(w) || !Number.isFinite(h) || !isValidStampSizeMm(w, h)) return fail(400, 'Medida inválida');

    // El logo tiene que ser una solicitud web reciente y libre (o ya de este pedido).
    const { data: sol } = await supabase
      .from('mockup_solicitudes')
      .select('id, origen, orden_id, created_at')
      .eq('id', sid)
      .maybeSingle();
    const fresh = sol?.created_at && Date.now() - Date.parse(sol.created_at) < 48 * 3600 * 1000;
    if (!sol || sol.origen !== 'web' || !fresh || (sol.orden_id && sol.orden_id !== params.id)) {
      return fail(400, 'No encontramos el logo. Subilo de nuevo.');
    }

    const catalog = await getCotizadorCatalog();
    const quote = catalog ? cotizarRectangularMm(catalog, w, h) : null;
    if (!quote) return fail(422, 'Esa medida se cotiza aparte. Escribinos por WhatsApp.');

    const useCase = getStampUseCaseBySlug(usoSlug);
    const materialLabel = useCase?.material ?? 'cuero';
    line = {
      id: `personalizado-${usoSlug}-${w}x${h}-pedido`,
      title: `Sello para ${materialLabel} · ${cmLabel(w)} × ${cmLabel(h)} cm`,
      collection: 'Personalizado',
      material: 'Bronce',
      process: wizardStampProcess(usoSlug, useCase?.buyMaterial ?? 'cuero'),
      variantSize: `${w}x${h}mm`,
      price: quote.precio_transferencia_ars,
      qty: 1,
      image: '',
      designSlug: `personalizado-${usoSlug}-${sid.slice(0, 8)}`,
      usoSlug,
      logoStatus: 'subido',
      mockupSolicitudId: sid,
    };
    solicitudId = sid;
    resumen = `otro sello de ${cmLabel(w)} × ${cmLabel(h)} cm`;
  } else {
    return fail(400, 'Tipo inválido');
  }

  const [row] = buildSellosInsertsFromCart(params.id, [line]);
  row.senia = 0;
  row.item_config = {
    ...(row.item_config ?? {}),
    origen: 'pagina_pedido',
    sumado_key: key,
    sumado_at: new Date().toISOString(),
    precio_metodo: 'transferencia',
  };

  const { data: inserted, error } = await supabase.from('sellos').insert(row as never).select('id').single();
  if (error || !inserted) {
    console.error('[pedido/sumar] insert', error?.message);
    return fail(500, 'No pudimos sumarlo. Probá de nuevo o escribinos por WhatsApp.');
  }

  if (solicitudId) {
    await supabase
      .from('mockup_solicitudes')
      .update({ orden_id: params.id, cliente_id: orden?.cliente_id ?? null } as never)
      .eq('id', solicitudId);
    const published = await publishMockupLogoToBaseBucket(supabase, solicitudId, params.id);
    if (published) {
      await supabase
        .from('sellos')
        .update({ archivo_base: published.path } as never)
        .eq('id', (inserted as { id: string }).id);
    }
  }

  await notifyTeam(
    supabase,
    params.id,
    `Pedido #${tracking.shortId}: el cliente sumó ${resumen} ($${line.price.toLocaleString('es-AR')}) desde la web`,
    { sello_id: (inserted as { id: string }).id, precio: line.price, tipo: body.tipo }
  );

  const updated = await getOrderTracking(params.id);
  return NextResponse.json(
    { ok: true, price: line.price, title: line.title, tracking: updated ?? tracking },
    { headers: HEADERS }
  );
}
