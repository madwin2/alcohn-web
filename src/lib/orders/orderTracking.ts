/**
 * Seguimiento de un pedido para el cliente (`/pedido/[id]` y la confirmación de compra).
 *
 * El link usa el id de la orden (UUID v4 al azar: no se puede adivinar ni recorrer).
 * Igual se devuelve solo lo que el cliente necesita ver: nada de dirección, teléfono,
 * DNI, costos ni notas internas. El nombre va solo el primero, para el saludo.
 *
 * Los estados salen de la app interna (Alcohn AI), que es la que mueve el pedido:
 *  - `sellos.estado_vectorizacion` → el diseño quedó listo para mecanizar (y hay SVG en `vector`).
 *  - `sellos.estado_fabricacion` / `estado_aspire` → programado o en la máquina / terminado.
 *  - `sellos.foto_sello` → foto real del sello terminado (bucket `foto`).
 *  - `ordenes.estado_envio` / `seguimiento` → despachado y número de seguimiento.
 */

import 'server-only';
import { getSupabaseAdminNoStore as getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase/admin';
import { isInternationalMarket } from '@/lib/markets/config';
import type { MarketCode } from '@/lib/markets/types';
import { estimateProductionEta, type ProductionEta } from './productionEta';
import { buildOrderSuggestions, type OrderSuggestion, type OrderUseProfile } from './orderSuggestions';

export type { ProductionEta, OrderSuggestion, OrderUseProfile };

export type TrackingStageKey = 'pago' | 'diseno' | 'fabricacion' | 'terminado' | 'envio';

export type TrackingStage = {
  key: TrackingStageKey;
  label: string;
  detail: string;
  /** `actual`: lo que está pasando ahora (la última etapa alcanzada). */
  status: 'hecho' | 'actual' | 'pendiente';
};

export type TrackingItem = {
  id: string;
  title: string;
  /** SELLO, ABECEDARIO, SOLDADOR, MANGO_GOLPE, BASE_REMACHADORA (o la línea del carrito si no se pagó). */
  kind: string;
  qty: number;
  /** "4 × 3,7 cm" o la medida elegida en la web. */
  sizeLabel: string | null;
  /** Solo para sellos con diseño: el vector listo para mecanizar. */
  vectorUrl: string | null;
  /** Lado más largo del diseño, en mm (para dibujar el 3D a escala). */
  designLongSideMm: number | null;
  /** Foto real del sello terminado. */
  photoUrl: string | null;
  /** Material para el mockup de "cómo marca" (el generador de la web): según el tipo de sello. */
  mockupMaterial: 'cuero' | 'madera' | 'pan' | 'lacre';
  needsDesign: boolean;
  vectorized: boolean;
  done: boolean;
};

export type OrderTracking = {
  id: string;
  /** País del pedido: los internacionales se ven en /{market}/pedido/{id}, en tuteo y con su moneda. */
  market: MarketCode;
  /** Número corto para mostrar y para nombrar el pedido por WhatsApp. */
  shortId: string;
  createdAt: string | null;
  firstName: string | null;
  paid: boolean;
  /** Pedido web todavía sin pago confirmado (transferencia en revisión, Openpay pendiente…). */
  paymentPending: boolean;
  stages: TrackingStage[];
  currentStage: TrackingStageKey;
  items: TrackingItem[];
  shipping: {
    company: string | null;
    type: string | null;
    pickup: boolean;
    tracking: string | null;
    dispatched: boolean;
  };
  /** Saldo a pagar antes del envío (0 si ya está todo pago). */
  balance: number;
  /** Todavía no salió: se le puede sumar algo y que viaje en el mismo envío. */
  canAddItems: boolean;
  /**
   * Se suma directo desde la página (con confirmación) en vez de por WhatsApp: pedidos de
   * Argentina pagados, de venta, que no salieron. El ítem se suma al saldo del pedido.
   */
  canAddDirect: boolean;
  /** Cuándo entra a la máquina (programado o estimado por la cola). */
  eta: ProductionEta | null;
  /**
   * Dónde está en la máquina: `programado` (tiene fecha, todavía no arrancó), `mecanizando`
   * (estado Haciendo en la app) o null.
   */
  machine: 'programado' | 'mecanizando' | null;
  /** Uso, material y medida del sello: para recomendar y para arrancar "otro sello". */
  useProfile: OrderUseProfile;
  /** Accesorios para sumar, lo recomendado primero. */
  suggestions: OrderSuggestion[];
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isOrderId(s: string): boolean {
  return UUID_RE.test(s);
}

export function orderShortId(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

/** Solo se muestran archivos de nuestro propio Supabase (nunca una URL arbitraria). */
function ownStorageUrl(url: unknown, bucket: 'vector' | 'foto'): string | null {
  if (typeof url !== 'string' || !url) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return url.startsWith(`${base.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/`) ? url : null;
}

const DESIGN_KINDS = new Set(['SELLO']);
const VECTOR_DONE = new Set(['VECTORIZADO', 'DESCARGADO']);
/** Ya arrancó en la máquina (Haciendo) o salió y se está revisando (Retocar / Verificar). */
const MACHINING = new Set(['Haciendo', 'Retocar', 'Verificar']);
const DISPATCHED = new Set(['Despachado', 'Seguimiento Enviado']);

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function cmLabel(a: number | null, b: number | null): string | null {
  const f = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });
  if (a && b) return `${f(a)} × ${f(b)} cm`;
  if (a || b) return `${f((a || b) as number)} cm`;
  return null;
}

type SelloRow = {
  id: string;
  diseno: string | null;
  item_type: string | null;
  tipo: string | null;
  ancho_real: number | string | null;
  largo_real: number | string | null;
  ancho_fabricacion_mm: number | string | null;
  largo_fabricacion_mm: number | string | null;
  estado_vectorizacion: string | null;
  estado_fabricacion: string | null;
  estado_aspire: string | null;
  archivo_vector_preview: string | null;
  foto_sello: string | null;
  created_at: string | null;
  programa_id: string | null;
  es_prioritario: boolean | null;
  item_config: Record<string, unknown> | null;
  mockup_solicitud_id: string | null;
};

type CartLine = { title?: unknown; variantSize?: unknown; qty?: unknown; item_type?: unknown; designSlug?: unknown };

const ITEM_LABELS: Record<string, string> = {
  SELLO: 'Sello',
  ABECEDARIO: 'Abecedario',
  SOLDADOR: 'Calentador eléctrico',
  MANGO_GOLPE: 'Mango de golpe',
  BASE_REMACHADORA: 'Base remachadora',
};

function itemFromSello(s: SelloRow): TrackingItem {
  const kind = (s.item_type || 'SELLO').toUpperCase();
  const needsDesign = DESIGN_KINDS.has(kind);
  const vectorUrl = needsDesign ? ownStorageUrl(s.archivo_vector_preview, 'vector') : null;
  const vectorized = needsDesign && (VECTOR_DONE.has(s.estado_vectorizacion || '') || Boolean(vectorUrl));
  const fabA = num(s.ancho_fabricacion_mm);
  const fabL = num(s.largo_fabricacion_mm);
  const realA = num(s.ancho_real);
  const realL = num(s.largo_real);
  const longSide = fabA || fabL ? Math.max(fabA ?? 0, fabL ?? 0) : realA || realL ? Math.max(realA ?? 0, realL ?? 0) * 10 - 3.5 : null;
  const title = (s.diseno || '').trim() || ITEM_LABELS[kind] || 'Producto';
  return {
    id: s.id,
    title,
    kind,
    qty: 1,
    sizeLabel: needsDesign ? cmLabel(realA, realL) : null,
    vectorUrl,
    designLongSideMm: longSide && longSide > 3 ? longSide : null,
    photoUrl: ownStorageUrl(s.foto_sello, 'foto'),
    mockupMaterial: s.tipo === 'Alimento' ? 'pan' : s.tipo === 'Lacre' ? 'lacre' : 'cuero',
    needsDesign,
    vectorized,
    done: s.estado_fabricacion === 'Hecho',
  };
}

function itemsFromCart(cart: unknown): TrackingItem[] {
  if (!Array.isArray(cart)) return [];
  return cart.flatMap((raw, i) => {
    const line = (raw && typeof raw === 'object' ? raw : {}) as CartLine;
    const title = typeof line.title === 'string' ? line.title : null;
    if (!title) return [];
    const kind = typeof line.item_type === 'string' ? line.item_type.toUpperCase() : 'SELLO';
    const qty = typeof line.qty === 'number' && line.qty > 0 ? Math.floor(line.qty) : 1;
    return [
      {
        id: `carrito-${i}`,
        title,
        kind,
        qty,
        sizeLabel: typeof line.variantSize === 'string' ? line.variantSize : null,
        vectorUrl: null,
        designLongSideMm: null,
        photoUrl: null,
        mockupMaterial: 'cuero' as const,
        needsDesign: DESIGN_KINDS.has(kind),
        vectorized: false,
        done: false,
      },
    ];
  });
}

function buildStages(o: {
  paid: boolean;
  paymentPending: boolean;
  items: TrackingItem[];
  machining: boolean;
  programmed: boolean;
  dispatched: boolean;
  pickup: boolean;
  tracking: string | null;
}): { stages: TrackingStage[]; current: TrackingStageKey } {
  const design = o.items.filter((i) => i.needsDesign);
  const allVectorized = design.length > 0 ? design.every((i) => i.vectorized) : o.paid;
  const someVectorized = design.some((i) => i.vectorized);
  const allDone = o.items.length > 0 && o.items.filter((i) => i.needsDesign || i.kind === 'ABECEDARIO').every((i) => i.done);

  // Cada hito se da por cumplido si se cumplió uno posterior (la app no siempre marca todo).
  const reached = {
    envio: o.dispatched,
    terminado: o.dispatched || (o.paid && allDone),
    fabricacion: false,
    diseno: false,
    pago: o.paid,
  };
  reached.fabricacion = reached.terminado || (o.paid && o.machining);
  reached.diseno = reached.fabricacion || (o.paid && allVectorized);
  reached.pago = reached.pago || reached.diseno;

  const order: TrackingStageKey[] = ['pago', 'diseno', 'fabricacion', 'terminado', 'envio'];
  const firstPending = order.find((k) => !reached[k]);
  const current: TrackingStageKey = firstPending ?? 'envio';

  const detail: Record<TrackingStageKey, string> = {
    pago: o.paid
      ? 'Recibimos tu pago y tu pedido entró a producción.'
      : o.paymentPending
        ? 'Estamos verificando tu pago. Apenas se acredite, tu pedido entra a producción.'
        : 'Falta confirmar el pago.',
    diseno: reached.diseno
      ? o.programmed
        ? 'Tu diseño está vectorizado y ya tiene día en la máquina.'
        : 'Tu diseño está vectorizado: es el archivo exacto que va a seguir la fresa.'
      : someVectorized
        ? 'Ya vectorizamos parte de tu pedido; el resto está en preparación.'
        : 'Pasamos tu logo a vector, el archivo que sigue la máquina. Acá vas a ver tu sello en 3D apenas esté listo.',
    fabricacion: reached.fabricacion
      ? 'Tu sello está en la fresadora CNC: se mecaniza en bronce siguiendo tu vector.'
      : 'Con el diseño listo, tu sello entra a la máquina.',
    terminado: reached.terminado
      ? 'Salió de la máquina, lo terminamos y lo revisamos antes de despacharlo.'
      : 'Al salir de la máquina lo terminamos a mano y lo controlamos.',
    envio: o.dispatched
      ? o.pickup
        ? 'Tu pedido está listo para retirar.'
        : o.tracking
          ? `Tu pedido está en camino. Número de seguimiento: ${o.tracking}.`
          : 'Tu pedido está en camino.'
      : o.pickup
        ? 'Te avisamos por WhatsApp cuando esté listo para retirar.'
        : 'Te mandamos el número de seguimiento por WhatsApp cuando lo despachemos.',
  };

  const labels: Record<TrackingStageKey, string> = {
    pago: o.paid ? 'Pago confirmado' : 'Pago',
    diseno: 'Diseño listo para mecanizar',
    fabricacion: 'En la máquina',
    terminado: 'Terminado',
    envio: o.pickup ? 'Listo para retirar' : 'En camino',
  };

  // "En curso" es la última etapa alcanzada (lo que está pasando ahora); si no se alcanzó
  // ninguna (pago sin confirmar), la primera. Con todo alcanzado, todas quedan hechas.
  const lastReached = order.reduce((acc, k, i) => (reached[k] ? i : acc), -1);
  const allReached = lastReached === order.length - 1;
  const activeIdx = allReached ? -1 : Math.max(lastReached, 0);
  const stages = order.map((key, i) => ({
    key,
    label: labels[key],
    detail: detail[key],
    status: i === activeIdx ? 'actual' : reached[key] ? 'hecho' : 'pendiente',
  })) as TrackingStage[];

  return { stages, current };
}

/** País del pedido: `notas_web.international.market` (checkout internacional) o el de las líneas del carrito. */
function orderMarket(notasWeb: unknown, cart: unknown): MarketCode {
  const intl = (notasWeb as { international?: { market?: unknown } } | null)?.international?.market;
  if (typeof intl === 'string' && isInternationalMarket(intl)) return intl;
  if (Array.isArray(cart)) {
    const m = (cart[0] as { market?: unknown } | undefined)?.market;
    if (typeof m === 'string' && isInternationalMarket(m)) return m;
  }
  return 'ar';
}

const TIPO_TO_USO: Record<string, string> = { Alimento: 'para-pan', Lacre: 'para-lacre' };

function parseMm(variantSize: unknown): { width: number; height: number } | null {
  if (typeof variantSize !== 'string') return null;
  const m = /(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*mm/i.exec(variantSize);
  if (!m) return null;
  const w = Number(m[1].replace(',', '.'));
  const h = Number(m[2].replace(',', '.'));
  return w > 0 && h > 0 ? { width: w, height: h } : null;
}

/**
 * Uso, material y medida del sello principal: del carrito web (`usoSlug`, medida), de los
 * sellos (`item_config.uso_slug`, tipo, medida real) o de la muestra que pidió (`mockup_solicitudes`).
 */
async function orderUseProfile(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  rows: SelloRow[],
  cart: unknown,
  ordenMockupId: string | null
): Promise<OrderUseProfile> {
  const stamps = rows.filter((r) => (r.item_type || 'SELLO').toUpperCase() === 'SELLO');
  const cartLines = (Array.isArray(cart) ? cart : []) as Record<string, unknown>[];
  const cartStamp = cartLines.find((l) => typeof l.usoSlug === 'string') ?? null;

  let usoSlug: string | null =
    (typeof cartStamp?.usoSlug === 'string' ? cartStamp.usoSlug : null) ??
    (stamps.map((r) => r.item_config?.uso_slug).find((u): u is string => typeof u === 'string') ?? null) ??
    (stamps.map((r) => TIPO_TO_USO[r.tipo ?? '']).find(Boolean) ?? null);

  let material: string | null = null;
  const mockupIds = Array.from(
    new Set([ordenMockupId, ...stamps.map((r) => r.mockup_solicitud_id)].filter((x): x is string => Boolean(x)))
  );
  if (mockupIds.length > 0 && (!usoSlug || !material)) {
    const { data } = await supabase.from('mockup_solicitudes').select('material, metadata_web').in('id', mockupIds);
    for (const m of (data ?? []) as { material: string | null; metadata_web: Record<string, unknown> | null }[]) {
      material = material ?? m.material ?? null;
      const u = m.metadata_web?.uso_slug;
      if (!usoSlug && typeof u === 'string') usoSlug = u;
    }
  }
  if (!material && usoSlug === 'para-cuero') material = 'cuero';
  if (!material && usoSlug === 'para-madera') material = 'madera';

  // Medida: el sello más grande del pedido.
  let stampMm: { width: number; height: number } | null = null;
  for (const r of stamps) {
    const a = num(r.ancho_real);
    const b = num(r.largo_real);
    if (a && b && (!stampMm || a * b * 100 > stampMm.width * stampMm.height)) stampMm = { width: a * 10, height: b * 10 };
  }
  if (!stampMm) stampMm = parseMm(cartStamp?.variantSize);

  return { usoSlug, material, stampMm };
}

export async function getOrderTracking(id: string): Promise<OrderTracking | null> {
  if (!isOrderId(id) || !isSupabaseConfigured()) return null;
  const supabase = getSupabaseAdmin();

  const { data: orden, error } = await supabase
    .from('ordenes')
    .select(
      'id, created_at, origen, estado_pago_web, estado_orden, estado_envio, empresa_envio, tipo_envio, seguimiento, restante, carrito_json, notas_web, cliente_id, tipo_pedido, mockup_solicitud_id'
    )
    .eq('id', id)
    .maybeSingle();
  if (error || !orden) return null;

  const [{ data: sellos }, { data: cliente }] = await Promise.all([
    supabase
      .from('sellos')
      .select(
        'id, diseno, item_type, tipo, ancho_real, largo_real, ancho_fabricacion_mm, largo_fabricacion_mm, estado_vectorizacion, estado_fabricacion, estado_aspire, archivo_vector_preview, foto_sello, created_at, programa_id, es_prioritario, item_config, mockup_solicitud_id'
      )
      .eq('orden_id', id)
      .order('created_at', { ascending: true }),
    supabase.from('clientes').select('nombre').eq('id', orden.cliente_id).maybeSingle(),
  ]);

  const market = orderMarket(orden.notas_web, orden.carrito_json);
  const isWeb = orden.origen === 'Web';
  const paid = !isWeb || orden.estado_pago_web === 'pagado';
  const paymentPending = isWeb && !paid && orden.estado_pago_web !== 'abandonado';

  const rows = (sellos ?? []) as SelloRow[];
  const items = rows.length > 0 ? rows.map(itemFromSello) : itemsFromCart(orden.carrito_json);

  const pickup = orden.empresa_envio === 'Retiro' || orden.tipo_envio === 'Retiro';
  const dispatched =
    DISPATCHED.has(orden.estado_envio || '') || DISPATCHED.has(orden.estado_orden || '');
  const tracking = dispatched && typeof orden.seguimiento === 'string' && orden.seguimiento.trim() ? orden.seguimiento.trim() : null;
  const pendingRows = rows.filter((s) => s.estado_fabricacion !== 'Hecho');
  const machining = pendingRows.some((s) => MACHINING.has(s.estado_fabricacion || ''));
  // Programado: tiene programa (o máquina asignada) pero todavía no arrancó.
  const programmed =
    !machining && pendingRows.some((s) => s.estado_fabricacion === 'Programado' || Boolean(s.programa_id) || Boolean(s.estado_aspire));

  const { stages, current } = buildStages({ paid, paymentPending, items, machining, programmed, dispatched, pickup, tracking });

  const eta = await estimateProductionEta(supabase, rows, { paid, dispatched }).catch(() => null);
  const useProfile = await orderUseProfile(supabase, rows, orden.carrito_json, orden.mockup_solicitud_id);
  const ownedKinds = items.map((i) => i.kind);
  // Ventas y pedidos internos de prueba (para probar el alta real); garantías y regalos no.
  const tipoVenta = ['Venta', 'Prueba'].includes(orden.tipo_pedido ?? 'Venta');

  const rawName = typeof cliente?.nombre === 'string' ? cliente.nombre.trim() : '';
  const firstName = rawName ? rawName.split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase()) : null;

  return {
    id: orden.id,
    market,
    shortId: orderShortId(orden.id),
    createdAt: orden.created_at ?? null,
    firstName,
    paid,
    paymentPending,
    stages,
    currentStage: current,
    items,
    shipping: {
      company: pickup ? null : orden.empresa_envio ?? (market !== 'ar' ? 'DHL Express' : null),
      type: orden.tipo_envio ?? null,
      pickup,
      tracking,
      dispatched,
    },
    // El saldo lo lleva la app en pesos: solo tiene sentido en pedidos de Argentina.
    balance: paid && market === 'ar' ? Math.max(0, num(orden.restante) ?? 0) : 0,
    canAddItems: !dispatched,
    canAddDirect: market === 'ar' && paid && !dispatched && tipoVenta && rows.length > 0,
    eta,
    machine: !paid || dispatched ? null : machining ? 'mecanizando' : programmed ? 'programado' : null,
    useProfile,
    suggestions: buildOrderSuggestions(useProfile, ownedKinds),
  };
}
