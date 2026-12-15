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
 *   { tipo: 'oferta', offerId, key, widthMm?, heightMm? }  (un sello recomendado: su logo en otra
 *     medida o uno patrio; la medida puede cambiarse: misma proporción del logo, o una de las
 *     medidas del sello patrio; el precio se recalcula acá)
 * `key`: id al azar del cliente para no duplicar si se manda dos veces.
 *
 * Solo pedidos de Argentina, de venta, que no salieron (`canAddDirect`). Hasta MAX_ADDED
 * ítems sumados desde la web por pedido. El precio lo calcula el servidor.
 *
 * Con la transferencia en revisión el pedido todavía no tiene sellos: la app (Edge Function
 * `confirm-web-order`) los arma desde `ordenes.carrito_json` al validar el pago, y borra y
 * rehace lo que encuentre. Por eso ahí el ítem se agrega al carrito del pedido (no a `sellos`):
 * entra con los demás al validar. La seña de transferencia es fija, no sale del carrito.
 *
 * Envío gratis desde 3 sellos: si con este sello el pedido llega a 3 y se había cobrado envío,
 * el costo del envío se descuenta del precio de este sello (bonificación) y se anota en
 * `notas_web` (`envio_gratis`, `envio_bonificado`). El envío nunca está en el valor de los
 * sellos (con tarjeta se pagó aparte; con transferencia se cobra fuera del saldo), así que
 * descontarlo acá baja el total del pedido exactamente eso.
 *
 * WhatsApp: con el pedido pago, al sumar se le manda al cliente el `pedido_actualizado` de la
 * app (lista todo el pedido, lo nuevo incluido) para que quede confirmado y, si lo sumó sin
 * querer, lo vea. Con la transferencia en revisión no: el `pedido_registrado` que sale al
 * validar el pago ya lista todo el carrito con lo sumado.
 */

import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdminNoStore as getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase/admin';
import { getOrderTracking, isOrderId } from '@/lib/orders/orderTracking';
import { buildSellosInsertsFromCart, resolveItemType } from '@/lib/supabase/sellosFromCart';
import { publishMockupLogoToBaseBucket } from '@/lib/supabase/publishMockupToBase';
import { resolveWizardAddon } from '@/lib/wizardAddons';
import { cotizarRectangularMm, getCotizadorCatalog } from '@/lib/cotizador';
import { isValidStampSizeMm } from '@/lib/cotizador/stampSizeLimits';
import { versionRange } from '@/lib/orders/stampOffers';
import { getStampUseCaseBySlug, wizardStampProcess } from '@/data/stampUseCases';
import type { CartItem } from '@/lib/cart';
import { notifyClientItemAdded } from '@/lib/orders/notifyClientItemAdded';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ADDED = 6;
const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

type Body =
  | { tipo: 'accesorio'; slug?: unknown; key?: unknown }
  | { tipo: 'sello'; solicitudId?: unknown; widthMm?: unknown; heightMm?: unknown; usoSlug?: unknown; key?: unknown }
  | { tipo: 'oferta'; offerId?: unknown; key?: unknown; widthMm?: unknown; heightMm?: unknown };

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
  const { data: orden } = await supabase
    .from('ordenes')
    .select('cliente_id, carrito_json, mockup_solicitud_id, notas_web')
    .eq('id', params.id)
    .maybeSingle();
  const cart: Record<string, unknown>[] = Array.isArray(orden?.carrito_json)
    ? (orden.carrito_json as Record<string, unknown>[])
    : [];

  // Lo ya sumado desde la página: en `sellos` (pedido pago) o en el carrito (transferencia en revisión).
  let addedKeys: string[];
  if (tracking.addsToCart) {
    addedKeys = cart.filter((l) => l.sumadoDesde === 'pagina_pedido').map((l) => String(l.sumadoKey ?? ''));
  } else {
    const { data: existing } = await supabase.from('sellos').select('id, item_config').eq('orden_id', params.id);
    addedKeys = ((existing ?? []) as { item_config: Record<string, unknown> | null }[])
      .filter((s) => s.item_config?.origen === 'pagina_pedido')
      .map((s) => String(s.item_config?.sumado_key ?? ''));
  }
  // Reintento del mismo clic: ya está sumado.
  if (addedKeys.includes(key)) return NextResponse.json({ ok: true, tracking }, { headers: HEADERS });
  if (addedKeys.length >= MAX_ADDED) return fail(429, 'Ya sumaste varios ítems. Para más, escribinos por WhatsApp.');

  let line: CartItem;
  let solicitudId: string | null = null;
  let resumen: string;
  // Versión de un sello del pedido: copia el logo (archivo base) y el tipo de ese sello.
  let versionOf: { id: string; archivo_base: string | null; tipo: string | null } | null = null;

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
  } else if (body.tipo === 'oferta') {
    // El precio y la medida salen de la oferta que calcula el servidor, no del cliente.
    const offer = tracking.stampOffers.find((o) => o.id === body.offerId);
    if (!offer) return fail(400, 'Ese sello ya no está disponible. Escribinos por WhatsApp.');
    let w = offer.widthMm;
    let h = offer.heightMm;
    let offerPrice = offer.priceArs;
    const reqW = typeof body.widthMm === 'number' ? Math.round(body.widthMm) : null;
    const reqH = typeof body.heightMm === 'number' ? Math.round(body.heightMm) : null;
    if (reqW && reqH && (reqW !== w || reqH !== h)) {
      // Otra medida: la del logo con la misma proporción, o una de las del sello patrio.
      const ok =
        offer.kind === 'version'
          ? isValidStampSizeMm(reqW, reqH) &&
            Math.abs(reqW / reqH - offer.widthMm / offer.heightMm) <= 0.08 * (offer.widthMm / offer.heightMm) &&
            Math.max(reqW, reqH) >= versionRange(offer.widthMm, offer.heightMm).minLong &&
            Math.max(reqW, reqH) <= versionRange(offer.widthMm, offer.heightMm).maxLong
          : Boolean(offer.sizes?.some((z) => z.widthMm === reqW && z.heightMm === reqH));
      if (!ok) return fail(400, 'Medida inválida');
      const catalog = await getCotizadorCatalog();
      const quote = catalog ? cotizarRectangularMm(catalog, reqW, reqH) : null;
      if (!quote) return fail(422, 'Esa medida se cotiza aparte. Escribinos por WhatsApp.');
      w = reqW;
      h = reqH;
      offerPrice = quote.precio_transferencia_ars;
    }
    if (offer.kind === 'estandar' && offer.slug) {
      line = {
        id: `${offer.slug}-pedido`,
        title: offer.title,
        collection: offer.collection ?? 'Estándar',
        material: 'Bronce',
        process: 'CNC',
        variantSize: `${w}x${h}mm`,
        price: offerPrice,
        qty: 1,
        image: offer.image ?? '',
        designSlug: offer.slug,
      };
      resumen = `un sello ${offer.title} de ${cmLabel(w)} × ${cmLabel(h)} cm`;
    } else if (offer.kind === 'version' && !offer.sourceId && tracking.addsToCart) {
      // Sin sellos todavía: el logo sale de la línea del carrito con muestra (o de la del pedido).
      const src =
        cart.find((l) => typeof l.mockupSolicitudId === 'string') ??
        cart.find((l) => typeof l.designSlug === 'string' && l.designSlug.startsWith('personalizado-')) ??
        null;
      const sid =
        (typeof src?.mockupSolicitudId === 'string' ? src.mockupSolicitudId : null) ??
        ((orden?.mockup_solicitud_id as string | null) ?? null);
      if (!src && !sid) return fail(400, 'No encontramos tu logo. Escribinos por WhatsApp.');
      const usoSlug = typeof src?.usoSlug === 'string' ? src.usoSlug : tracking.useProfile.usoSlug ?? 'para-cuero';
      const useCase = getStampUseCaseBySlug(usoSlug);
      line = {
        id: `version-${w}x${h}-pedido`,
        title: `Tu logo · otra medida ${cmLabel(w)} × ${cmLabel(h)} cm`,
        collection: 'Personalizado',
        material: 'Bronce',
        process:
          typeof src?.process === 'string' ? src.process : wizardStampProcess(usoSlug, useCase?.buyMaterial ?? 'cuero'),
        variantSize: `${w}x${h}mm`,
        price: offerPrice,
        qty: 1,
        image: '',
        designSlug: `personalizado-version-${w}x${h}`,
        usoSlug,
        logoStatus: 'subido',
        ...(sid ? { mockupSolicitudId: sid } : {}),
      };
      resumen = `su mismo logo en ${cmLabel(w)} × ${cmLabel(h)} cm`;
    } else if (offer.kind === 'version' && offer.sourceId) {
      const { data: src } = await supabase
        .from('sellos')
        .select('id, diseno, tipo, archivo_base, mockup_solicitud_id, item_config')
        .eq('id', offer.sourceId)
        .eq('orden_id', params.id)
        .maybeSingle();
      if (!src) return fail(400, 'No encontramos tu sello. Escribinos por WhatsApp.');
      const srcCfg = (src.item_config ?? {}) as Record<string, unknown>;
      const usoSlug =
        typeof srcCfg.uso_slug === 'string' ? srcCfg.uso_slug : tracking.useProfile.usoSlug ?? 'para-cuero';
      const useCase = getStampUseCaseBySlug(usoSlug);
      const base = (typeof src.diseno === 'string' && src.diseno.trim()) || 'Tu logo';
      line = {
        id: `version-${offer.sourceId.slice(0, 8)}-${w}x${h}-pedido`,
        title: `${base} · otra medida ${cmLabel(w)} × ${cmLabel(h)} cm`,
        collection: 'Personalizado',
        material: 'Bronce',
        process: wizardStampProcess(usoSlug, useCase?.buyMaterial ?? 'cuero'),
        variantSize: `${w}x${h}mm`,
        price: offerPrice,
        qty: 1,
        image: '',
        designSlug: `personalizado-version-${offer.sourceId.slice(0, 8)}`,
        usoSlug,
        logoStatus: 'subido',
        mockupSolicitudId: (src.mockup_solicitud_id as string | null) ?? undefined,
      };
      versionOf = {
        id: src.id as string,
        archivo_base: (src.archivo_base as string | null) ?? null,
        tipo: (src.tipo as string | null) ?? null,
      };
      resumen = `su mismo logo en ${cmLabel(w)} × ${cmLabel(h)} cm`;
    } else {
      return fail(400, 'Ese sello ya no está disponible. Escribinos por WhatsApp.');
    }
  } else {
    return fail(400, 'Tipo inválido');
  }

  // Envío gratis: este sello es el que completa los 3.
  const fs = tracking.freeShipping;
  const envioBonificado =
    body.tipo !== 'accesorio' && fs && !fs.applied && fs.missing === 1 && fs.shippingCost > 0
      ? Math.min(fs.shippingCost, line.price)
      : 0;
  const precioLista = line.price;
  if (envioBonificado > 0) {
    line = { ...line, price: line.price - envioBonificado };
    resumen = `${resumen} (llega a 3 sellos: envío gratis, -$${envioBonificado.toLocaleString('es-AR')})`;
  }
  /** Se anota recién cuando el sello quedó sumado. */
  const markFreeShipping = async () => {
    if (envioBonificado <= 0) return;
    const notas = (orden?.notas_web && typeof orden.notas_web === 'object' ? orden.notas_web : {}) as Record<string, unknown>;
    const { error: fsErr } = await supabase
      .from('ordenes')
      .update({
        notas_web: {
          ...notas,
          envio_gratis: true,
          envio_gratis_motivo: '3 sellos (sumó el 3.º desde la página del pedido)',
          envio_bonificado: envioBonificado,
        },
      } as never)
      .eq('id', params.id);
    if (fsErr) console.error('[pedido/sumar] envío gratis', fsErr.message);
  };

  if (tracking.addsToCart) {
    // Transferencia en revisión: va al carrito del pedido; la app lo crea con los demás al validar.
    const cartLine = {
      ...line,
      item_type: resolveItemType(line),
      precio_transferencia_ars: line.price,
      sumadoDesde: 'pagina_pedido',
      sumadoKey: key,
      sumadoAt: new Date().toISOString(),
      ...(envioBonificado > 0 ? { envioBonificado, precioLista } : {}),
    };
    const { error: cartErr } = await supabase
      .from('ordenes')
      .update({ carrito_json: [...cart, cartLine] } as never)
      .eq('id', params.id)
      .eq('estado_pago_web', 'esperando_comprobante');
    if (cartErr) {
      console.error('[pedido/sumar] carrito', cartErr.message);
      return fail(500, 'No pudimos sumarlo. Probá de nuevo o escribinos por WhatsApp.');
    }
    await markFreeShipping();
    if (solicitudId) {
      await supabase
        .from('mockup_solicitudes')
        .update({ orden_id: params.id, cliente_id: orden?.cliente_id ?? null } as never)
        .eq('id', solicitudId);
    }
    await notifyTeam(
      supabase,
      params.id,
      `Pedido #${tracking.shortId}: el cliente sumó ${resumen} ($${line.price.toLocaleString('es-AR')}) desde la web (transferencia en revisión: entra con el carrito)`,
      { precio: line.price, tipo: body.tipo, carrito: true }
    );
    const updatedCart = await getOrderTracking(params.id);
    return NextResponse.json(
      { ok: true, price: line.price, title: line.title, tracking: updatedCart ?? tracking },
      { headers: HEADERS }
    );
  }

  const [row] = buildSellosInsertsFromCart(params.id, [line]);
  row.senia = 0;
  row.item_config = {
    ...(row.item_config ?? {}),
    origen: 'pagina_pedido',
    sumado_key: key,
    sumado_at: new Date().toISOString(),
    precio_metodo: 'transferencia',
    ...(versionOf ? { version_de: versionOf.id } : {}),
    ...(envioBonificado > 0 ? { envio_bonificado: envioBonificado, precio_lista: precioLista } : {}),
  };
  if (versionOf) {
    // Mismo logo y mismo tipo de sello que el original; la medida es la nueva.
    if (versionOf.archivo_base) (row as unknown as Record<string, unknown>).archivo_base = versionOf.archivo_base;
    if (versionOf.tipo) row.tipo = versionOf.tipo as typeof row.tipo;
  }

  const { data: inserted, error } = await supabase.from('sellos').insert(row as never).select('id').single();
  if (error || !inserted) {
    console.error('[pedido/sumar] insert', error?.message);
    return fail(500, 'No pudimos sumarlo. Probá de nuevo o escribinos por WhatsApp.');
  }
  await markFreeShipping();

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
  // Que le llegue por WhatsApp lo que sumó (si fue sin querer, lo ve y avisa).
  await notifyClientItemAdded(supabase, params.id);

  const updated = await getOrderTracking(params.id);
  return NextResponse.json(
    { ok: true, price: line.price, title: line.title, tracking: updated ?? tracking },
    { headers: HEADERS }
  );
}
