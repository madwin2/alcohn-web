/**
 * POST /api/checkout/intent
 *
 * Crea cliente (upsert) + orden web SIN sellos (Opción A).
 * Enlaza mockup_solicitud si corresponde.
 *
 * Body:
 *   {
 *     metodo_pago: 'Openpay' | 'Transferencia',
 *     cliente: { nombre, apellido?, telefono, email? },
 *     cliente_id?: string,              // si ya se upserteó antes
 *     items: CartItem[],
 *     mockup_solicitud_id?: string,
 *     provincia?: string,
 *     ciudad?: string,
 *     notas?: string
 *   }
 *
 * Respuesta:
 *   { orden_id, cliente_id, web_checkout_ref, estado_pago_web }
 */

import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { isSupabaseConfigured, getSupabaseAdmin } from '@/lib/supabase/admin';
import { upsertClienteServer } from '@/lib/supabase/upsertClienteServer';
import {
  parseCartItemsFromBody,
} from '@/lib/supabase/cartItems';
import { computeCheckoutPricing } from '@/lib/checkout/pricing';
import { getCotizadorCatalog } from '@/lib/cotizador';
import type { EstadoPagoWeb, MetodoPago } from '@/lib/supabase/types';
import { resolveShippingCostServer, saveShippingForOrder } from '@/lib/shipping/saveShippingServer';
import { qualifiesForFreeShipping } from '@/lib/shipping/freeShipping';
import { readGaIdsFromRequest } from '@/lib/analytics/gaCookies';
import { readMetaIdsFromRequest } from '@/lib/analytics/metaRequestIds';
import type { ShippingFormData, ShippingMetodoUi } from '@/lib/shipping/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_METODOS: ReadonlyArray<MetodoPago> = ['Openpay', 'Transferencia'];

function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

function estadoPagoForMetodo(metodo: MetodoPago): EstadoPagoWeb {
  return metodo === 'Transferencia' ? 'esperando_comprobante' : 'pendiente';
}

interface IntentBody {
  metodo_pago?: unknown;
  cliente?: {
    nombre?: unknown;
    apellido?: unknown;
    telefono?: unknown;
    email?: unknown;
    mail?: unknown;
  };
  cliente_id?: unknown;
  items?: unknown;
  mockup_solicitud_id?: unknown;
  provincia?: unknown;
  ciudad?: unknown;
  notas?: unknown;
  envio?: {
    metodo?: unknown;
    form?: unknown;
  };
  envio_costo?: unknown;
  envio_metodo?: unknown;
}

function parseEnvioMetodo(v: unknown): ShippingMetodoUi | null {
  if (v === 'domicilio' || v === 'sucursal' || v === 'retiro') return v;
  return null;
}

function parseShippingForm(raw: unknown): ShippingFormData | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  return {
    nombreCompleto: typeof o.nombreCompleto === 'string' ? o.nombreCompleto : '',
    email: typeof o.email === 'string' ? o.email : '',
    telefono: typeof o.telefono === 'string' ? o.telefono : '',
    provincia: typeof o.provincia === 'string' ? o.provincia : '',
    localidad: typeof o.localidad === 'string' ? o.localidad : '',
    domicilio: typeof o.domicilio === 'string' ? o.domicilio : '',
    piso: typeof o.piso === 'string' ? o.piso : '',
    depto: typeof o.depto === 'string' ? o.depto : '',
    codigoPostal: typeof o.codigoPostal === 'string' ? o.codigoPostal : '',
    codigoSucursal: typeof o.codigoSucursal === 'string' ? o.codigoSucursal : '',
  };
}

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase no configurado en el servidor' },
      { status: 500 }
    );
  }

  let body: IntentBody;
  try {
    body = (await req.json()) as IntentBody;
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const metodoRaw = body.metodo_pago;
  if (
    typeof metodoRaw !== 'string' ||
    !(VALID_METODOS as ReadonlyArray<string>).includes(metodoRaw)
  ) {
    return NextResponse.json(
      { error: 'metodo_pago inválido', permitidos: VALID_METODOS },
      { status: 400 }
    );
  }
  const metodoPago = metodoRaw as MetodoPago;

  let items = parseCartItemsFromBody(body.items);
  if (!items) {
    return NextResponse.json(
      { error: 'El carrito está vacío o tiene ítems con formato inválido' },
      { status: 400 }
    );
  }

  // Los precios del carrito vienen del navegador y se pueden editar: se re-cotiza todo acá.
  const catalog = await getCotizadorCatalog();
  const pricing = computeCheckoutPricing(items, catalog);
  if (pricing.unpricedItems.length > 0) {
    console.error(
      '[checkout/intent] líneas sin cotizar',
      pricing.unpricedItems.map((i) => `${i.designSlug} · ${i.variantSize}`)
    );
    return NextResponse.json(
      {
        error:
          'No pudimos confirmar el precio de uno de los productos. Volvé a armar el carrito o escribinos por WhatsApp.',
        items_sin_precio: pricing.unpricedItems.map((i) => i.id),
      },
      { status: 409 }
    );
  }
  items = metodoPago === 'Transferencia' ? pricing.transferItems : pricing.linkItems;
  if (items.length === 0) {
    return NextResponse.json({ error: 'El carrito está vacío' }, { status: 400 });
  }

  const c = body.cliente;
  const hasClienteForm =
    c && typeof c.nombre === 'string' && typeof c.telefono === 'string';

  let clienteId =
    typeof body.cliente_id === 'string' && isUuid(body.cliente_id)
      ? body.cliente_id
      : null;

  const supabase = getSupabaseAdmin();

  if (clienteId) {
    const { data: cli, error: cliErr } = await supabase
      .from('clientes')
      .select('id')
      .eq('id', clienteId)
      .maybeSingle();
    if (cliErr) {
      console.error('[checkout/intent] verificar cliente_id', cliErr.message);
      return NextResponse.json(
        { error: 'Error verificando cliente', detail: cliErr.message },
        { status: 500 }
      );
    }
    if (!cli) {
      clienteId = null;
    }
  }

  if (!clienteId) {
    if (!hasClienteForm) {
      return NextResponse.json(
        { error: 'cliente (nombre, telefono) o cliente_id válido requerido' },
        { status: 400 }
      );
    }
    const upsert = await upsertClienteServer({
      nombre: c!.nombre as string,
      apellido: typeof c!.apellido === 'string' ? c!.apellido : undefined,
      telefono: c!.telefono as string,
      mail: typeof c!.mail === 'string' ? c!.mail : undefined,
      email: typeof c!.email === 'string' ? c!.email : undefined,
    });
    if (!upsert.ok) {
      console.error('[checkout/intent] upsert cliente', upsert.error);
      return NextResponse.json(
        { error: upsert.error, detail: upsert.error },
        { status: upsert.status }
      );
    }
    clienteId = upsert.id;
  } else if (hasClienteForm) {
    const upsert = await upsertClienteServer({
      nombre: c!.nombre as string,
      apellido: typeof c!.apellido === 'string' ? c!.apellido : undefined,
      telefono: c!.telefono as string,
      mail: typeof c!.mail === 'string' ? c!.mail : undefined,
      email: typeof c!.email === 'string' ? c!.email : undefined,
    });
    if (upsert.ok) {
      clienteId = upsert.id;
    }
  }

  // Muestra del pedido. Manda la que trae la línea del carrito: es la del logo
  // que el cliente está comprando. La de la sesión del generador (sessionStorage)
  // se pierde si compra en otra pestaña o vuelve otro día, y puede ser de otra
  // muestra vieja. Sin esto la orden quedaba sin muestra y el sello sin logo en
  // la app (07/12/2026, Walter +54 2267 63-3379). Con varias muestras distintas
  // en el carrito, cada sello usa la suya y acá queda la de la sesión.
  const lineMockupIds = Array.from(
    new Set(
      items
        .map((i) => i.mockupSolicitudId ?? null)
        .filter((id): id is string => typeof id === 'string' && isUuid(id))
    )
  );
  const sessionMockupId =
    typeof body.mockup_solicitud_id === 'string' && isUuid(body.mockup_solicitud_id)
      ? body.mockup_solicitud_id
      : null;
  let mockupId =
    lineMockupIds.length === 1
      ? lineMockupIds[0]
      : lineMockupIds.length > 1 && sessionMockupId && !lineMockupIds.includes(sessionMockupId)
        ? lineMockupIds[0]
        : sessionMockupId;

  if (mockupId) {
    const { data: mockup, error: mockErr } = await supabase
      .from('mockup_solicitudes')
      .select('id')
      .eq('id', mockupId)
      .maybeSingle();
    if (mockErr) {
      console.error('[checkout/intent] verificar mockup', mockErr.message);
      return NextResponse.json(
        { error: 'Error verificando mockup', detail: mockErr.message },
        { status: 500 }
      );
    }
    if (!mockup) {
      console.warn('[checkout/intent] mockup_solicitud_id inexistente, se omite enlace', mockupId);
      mockupId = null;
    }
  }

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const webCheckoutRef = randomUUID().replace(/-/g, '').slice(0, 32);

  // El costo de envío también se calcula acá; `body.envio_costo` se ignora.
  const envioMetodoRaw =
    typeof body.envio_metodo === 'string' ? body.envio_metodo.trim() : '';
  const envioMetodoCobro =
    parseEnvioMetodo(envioMetodoRaw) ?? parseEnvioMetodo(body.envio?.metodo);
  // Envío gratis desde 3 sellos en el mismo pedido (se cuenta con el carrito ya re-cotizado).
  const envioGratis = qualifiesForFreeShipping(items, 'ar');
  const envioCosto =
    envioMetodoCobro && !envioGratis
      ? await resolveShippingCostServer(supabase, envioMetodoCobro)
      : 0;

  const notasWeb: Record<string, unknown> = {
    provincia: typeof body.provincia === 'string' ? body.provincia.trim() : '',
    ciudad: typeof body.ciudad === 'string' ? body.ciudad.trim() : '',
    notas: typeof body.notas === 'string' ? body.notas.trim() : '',
    subtotal_carrito: subtotal,
    items_count: items.reduce((n, i) => n + i.qty, 0),
    envio_costo: envioCosto,
    envio_metodo: envioMetodoRaw || undefined,
    ...(envioGratis ? { envio_gratis: true, envio_gratis_motivo: '3+ sellos' } : {}),
    ...(items.some((i) => i.logoStatus === 'pendiente') ? { logo_pendiente: true } : {}),
    // Para que Alcohn AI mande el purchase a GA4 con el visitante y la sesión reales.
    ...readGaIdsFromRequest(req),
    // Para que Alcohn AI mande el Purchase a Meta con el clic del anuncio, el navegador, IP y UA.
    ...readMetaIdsFromRequest(req),
  };

  const estadoPagoWeb = estadoPagoForMetodo(metodoPago);

  const { data: orden, error: ordErr } = await supabase
    .from('ordenes')
    // Tipado Supabase del proyecto resuelve Insert como never en esta tabla
    .insert({
      cliente_id: clienteId,
      origen: 'Web',
      metodo_pago: metodoPago,
      estado_pago_web: estadoPagoWeb,
      estado_orden: null,
      mockup_solicitud_id: mockupId,
      web_checkout_ref: webCheckoutRef,
      carrito_json: items,
      notas_web: notasWeb,
    } as never)
    .select('id')
    .single();

  if (ordErr || !orden) {
    console.error('[checkout/intent] insert orden', ordErr?.message, ordErr?.code, ordErr?.details);
    return NextResponse.json(
      {
        error: 'No se pudo crear la orden',
        detail: ordErr?.message ?? 'Error desconocido',
        code: ordErr?.code,
      },
      { status: 500 }
    );
  }

  const ordenId = (orden as { id: string }).id;

  // Cada sello puede traer su propia muestra/logo (varios sellos en un pedido).
  const mockupIds = Array.from(
    new Set(
      [mockupId, ...items.map((i) => i.mockupSolicitudId ?? null)].filter(
        (id): id is string => typeof id === 'string' && isUuid(id)
      )
    )
  );
  if (mockupIds.length > 0) {
    const now = new Date().toISOString();
    await supabase
      .from('mockup_solicitudes')
      .update({
        orden_id: ordenId,
        cliente_id: clienteId,
        checkout_completado_at: now,
        checkout_iniciado_at: now,
        carrito_json: items,
      } as never)
      .in('id', mockupIds);
  }

  const envioBlock = body.envio;
  const envioMetodo = parseEnvioMetodo(envioBlock?.metodo);
  const envioForm = parseShippingForm(envioBlock?.form);
  if (envioMetodo && envioForm) {
    try {
      const nombreFallback =
        hasClienteForm && typeof c!.nombre === 'string' ? (c!.nombre as string) : undefined;
      await saveShippingForOrder(supabase, {
        ordenId,
        clienteId: clienteId!,
        metodo: envioMetodo,
        form: envioForm,
        nombreCompletoFallback: nombreFallback,
      });
      const envioNotas = {
        ...notasWeb,
        envio_metodo: envioMetodo,
      };
      await supabase
        .from('ordenes')
        .update({ notas_web: envioNotas } as never)
        .eq('id', ordenId);
    } catch (shipErr) {
      console.error('[checkout/intent] envio', shipErr);
      await supabase.from('ordenes').delete().eq('id', ordenId);
      return NextResponse.json(
        {
          error:
            shipErr instanceof Error
              ? shipErr.message
              : 'No se pudieron validar los datos de envío',
        },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({
    orden_id: ordenId,
    cliente_id: clienteId,
    web_checkout_ref: webCheckoutRef,
    estado_pago_web: estadoPagoWeb,
    metodo_pago: metodoPago,
  });
}
