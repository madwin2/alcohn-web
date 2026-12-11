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
import { buildStampOffers, type StampOffer } from './stampOffers';
import { FREE_SHIPPING_MIN_STAMPS } from '@/lib/shipping/freeShipping';
import { getCotizadorCatalog } from '@/lib/cotizador/catalogCache';
import { cotizarRectangularMm } from '@/lib/cotizador/quote';

export type { ProductionEta, OrderSuggestion, OrderUseProfile, StampOffer };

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
    /** Etiqueta del correo lista (estado `Etiqueta Lista`): sale en estos días. */
    labelReady: boolean;
    /**
     * Despachado hace más de ARRIVAL_DAYS días (no hay dato de entrega en la base):
     * ya debería haber llegado.
     */
    arrivedLikely: boolean;
  };
  /** Saldo a pagar antes del envío (0 si ya está todo pago). */
  balance: number;
  /**
   * Cómo entra el envío en el saldo: `incluido` (Correo Argentino: ya está sumado) o
   * `aparte` (Andreani, Via Cargo: el saldo es solo de los productos y se muestra "+ envío").
   */
  balanceShipping: 'incluido' | 'aparte' | null;
  /** Todavía no salió: se le puede sumar algo y que viaje en el mismo envío. */
  canAddItems: boolean;
  /**
   * Video 9:16 del sello para que el cliente lo comparta en Instagram ("Nuestro sello de
   * bronce ya está en camino"). Lo graba el generador al vectorizarse (tabla videos_pedido).
   */
  shareVideoUrl?: string | null;
  /**
   * Se suma directo desde la página (con confirmación) en vez de por WhatsApp: pedidos de
   * Argentina de venta que no salieron, pagados o con la transferencia en revisión.
   * El ítem se suma al saldo del pedido.
   */
  canAddDirect: boolean;
  /**
   * Transferencia en revisión: el pedido todavía no tiene sus sellos en la app (los arma al
   * validar el pago, desde el carrito). Lo que se suma va al carrito del pedido.
   */
  addsToCart: boolean;
  /** Cuándo entra a la máquina (programado o estimado por la cola). */
  eta: ProductionEta | null;
  /**
   * Dónde está en la máquina: `programado` (tiene fecha, todavía no arrancó), `mecanizando`
   * (estado Haciendo en la app), `revisando` (Retocar / Verificar: ya salió de la máquina) o null.
   */
  machine: 'programado' | 'mecanizando' | 'revisando' | null;
  /** Lleva algo que se mecaniza (sello o abecedario). Si no, es un pedido de accesorios. */
  hasMakeable: boolean;
  /** Uso, material y medida del sello: para recomendar y para arrancar "otro sello". */
  useProfile: OrderUseProfile;
  /** Accesorios para sumar, lo recomendado primero. */
  suggestions: OrderSuggestion[];
  /** Sellos para sumar con un clic (su logo en otra medida, sellos patrios). Solo Argentina. */
  stampOffers: StampOffer[];
  /**
   * Envío gratis desde FREE_SHIPPING_MIN_STAMPS sellos (Argentina, con envío, sin despachar).
   * `missing`: sellos que le faltan; `shippingCost`: lo que se cobró de envío (se descuenta del
   * saldo al sumar el que falta); `applied`: ya lo tiene. Null si no corresponde.
   */
  freeShipping: { stamps: number; missing: number; shippingCost: number; applied: boolean } | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isOrderId(s: string): boolean {
  return UUID_RE.test(s);
}

export function orderShortId(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

/**
 * Solo se muestran archivos de nuestro propio Supabase (nunca una URL arbitraria) o de la
 * propia web (`/images/…`, para los pedidos de ejemplo).
 */
function ownStorageUrl(url: unknown, bucket: 'vector' | 'foto' | 'videos-pedido'): string | null {
  if (typeof url !== 'string' || !url) return null;
  if (url.startsWith('/images/') && !url.includes('..')) return url;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return url.startsWith(`${base.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/`) ? url : null;
}

const DESIGN_KINDS = new Set(['SELLO']);
const VECTOR_DONE = new Set(['VECTORIZADO', 'DESCARGADO']);
/** Ya arrancó en la máquina (Haciendo) o salió y se está revisando (Retocar / Verificar). */
const MACHINING = new Set(['Haciendo', 'Retocar', 'Verificar']);
const REVIEWING = new Set(['Retocar', 'Verificar']);
/** Días desde el despacho a partir de los que se da por llegado (no hay dato de entrega). */
export const ARRIVAL_DAYS = 10;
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
  /** Precio y seña del ítem (para separar el envío del saldo). */
  valor?: number | string | null;
  senia?: number | string | null;
};

type CartLine = { title?: unknown; variantSize?: unknown; qty?: unknown; item_type?: unknown; designSlug?: unknown };

const ITEM_LABELS: Record<string, string> = {
  SELLO: 'Sello',
  ABECEDARIO: 'Abecedario',
  SOLDADOR: 'Calentador eléctrico',
  MANGO_GOLPE: 'Mango de golpe',
  BASE_REMACHADORA: 'Base remachadora',
};

/**
 * Saldo del pedido. La app suma el envío al saldo (`restante`); con Andreani y Via Cargo
 * se muestra solo lo de los productos (valor − seña de cada ítem) y aparte "+ envío".
 */
function balanceOf(orden: OrdenRow, rows: SelloRow[], shippingApart: boolean): number {
  const restante = Math.max(0, num(orden.restante) ?? 0);
  if (!shippingApart || rows.length === 0 || rows.some((r) => r.valor == null)) return restante;
  const products = rows.reduce((sum, r) => sum + (num(r.valor) ?? 0) - (num(r.senia) ?? 0), 0);
  return Math.min(restante, Math.max(0, products));
}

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
    mockupMaterial:
      s.tipo === 'Alimento' || s.item_config?.uso_slug === 'para-pan'
        ? 'pan'
        : s.tipo === 'Lacre' || s.item_config?.uso_slug === 'para-lacre'
          ? 'lacre'
          : 'cuero',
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

function isMakeable(i: TrackingItem): boolean {
  return i.needsDesign || i.kind === 'ABECEDARIO';
}

function buildStages(o: {
  paid: boolean;
  paymentPending: boolean;
  items: TrackingItem[];
  machining: boolean;
  reviewing: boolean;
  programmed: boolean;
  dispatched: boolean;
  pickup: boolean;
  tracking: string | null;
  labelReady: boolean;
  arrivedLikely: boolean;
}): { stages: TrackingStage[]; current: TrackingStageKey } {
  const design = o.items.filter((i) => i.needsDesign);
  const makeable = o.items.filter(isMakeable);
  const allVectorized = design.length > 0 ? design.every((i) => i.vectorized) : o.paid;
  const someVectorized = design.some((i) => i.vectorized);
  // Un pedido de solo accesorios no pasa por la máquina: con el pago ya está para preparar.
  const allDone = makeable.length > 0 ? makeable.every((i) => i.done) : o.items.length > 0;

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

  const order: TrackingStageKey[] =
    makeable.length > 0 ? ['pago', 'diseno', 'fabricacion', 'terminado', 'envio'] : ['pago', 'terminado', 'envio'];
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
        : 'El próximo paso es vectorizar tu logo; después entra a la máquina para mecanizarse en bronce. Acá vas a ver tu sello en 3D apenas terminemos el vector.',
    fabricacion: reached.fabricacion
      ? o.reviewing && !reached.terminado
        ? 'Ya se mecanizó en bronce: lo estamos terminando y revisando antes de despacharlo.'
        : 'Tu sello está en la fresadora CNC: se mecaniza en bronce siguiendo tu vector.'
      : 'Con el diseño listo, tu sello entra a la máquina.',
    terminado:
      makeable.length === 0
        ? 'Preparamos tu pedido y lo revisamos antes de despacharlo.'
        : reached.terminado
          ? o.labelReady && !o.dispatched
            ? 'Tu sello está terminado y revisado. Ya tenemos la etiqueta del envío: sale en estos días.'
            : 'Salió de la máquina, lo terminamos y lo revisamos antes de despacharlo.'
          : 'Al salir de la máquina lo terminamos a mano y lo controlamos.',
    envio: o.dispatched
      ? o.pickup
        ? 'Tu pedido está listo para retirar.'
        : o.arrivedLikely
          ? 'Lo despachamos hace unos días: ya debería haberte llegado. Si todavía no lo recibiste, escribinos y lo rastreamos.'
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
    terminado: makeable.length > 0 ? 'Terminado' : 'Pedido preparado',
    envio: o.pickup ? 'Listo para retirar' : o.arrivedLikely ? 'Despachado' : 'En camino',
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

/** Columnas de `ordenes` que usa el seguimiento. */
export type OrdenRow = {
  id: string;
  created_at: string | null;
  origen: string | null;
  estado_pago_web: string | null;
  estado_orden: string | null;
  estado_envio: string | null;
  empresa_envio: string | null;
  tipo_envio: string | null;
  seguimiento: string | null;
  seguimiento_enviado_at: string | null;
  restante: number | string | null;
  carrito_json: unknown;
  notas_web: unknown;
  cliente_id?: string | null;
  tipo_pedido: string | null;
  mockup_solicitud_id: string | null;
};

export type { SelloRow };

/** Los mismos datos que se leen en ese orden (los pedidos de ejemplo los arman a mano). */
export function orderFacts(orden: OrdenRow, rows: SelloRow[], now: Date = new Date()) {
  const market = orderMarket(orden.notas_web, orden.carrito_json);
  const isWeb = orden.origen === 'Web';
  const paid = !isWeb || orden.estado_pago_web === 'pagado';
  const paymentPending = isWeb && !paid && orden.estado_pago_web !== 'abandonado';
  const items = rows.length > 0 ? rows.map(itemFromSello) : itemsFromCart(orden.carrito_json);

  // "Retiro" o "Retiro en Persona" (la app usa los dos).
  const pickup = /^retiro/i.test(orden.empresa_envio || '') || orden.tipo_envio === 'Retiro';
  const dispatched = DISPATCHED.has(orden.estado_envio || '') || DISPATCHED.has(orden.estado_orden || '');
  const tracking =
    dispatched && typeof orden.seguimiento === 'string' && orden.seguimiento.trim() ? orden.seguimiento.trim() : null;
  const labelReady = !dispatched && orden.estado_envio === 'Etiqueta Lista';
  const dispatchedAt = orden.seguimiento_enviado_at ? new Date(orden.seguimiento_enviado_at) : null;
  const arrivedLikely =
    dispatched && !pickup && dispatchedAt !== null && now.getTime() - dispatchedAt.getTime() > ARRIVAL_DAYS * 86400000;

  const pendingRows = rows.filter((s) => s.estado_fabricacion !== 'Hecho');
  const machiningRows = pendingRows.filter((s) => MACHINING.has(s.estado_fabricacion || ''));
  const machining = machiningRows.length > 0;
  // Revisando: lo que está en curso ya salió de la máquina (Retocar / Verificar), nada en Haciendo.
  const reviewing = machining && machiningRows.every((s) => REVIEWING.has(s.estado_fabricacion || ''));
  // Programado: tiene programa (o máquina asignada) pero todavía no arrancó.
  const programmed =
    !machining && pendingRows.some((s) => s.estado_fabricacion === 'Programado' || Boolean(s.programa_id) || Boolean(s.estado_aspire));

  return { market, paid, paymentPending, items, pickup, dispatched, tracking, labelReady, arrivedLikely, machining, reviewing, programmed };
}

/**
 * Arma el seguimiento con los datos ya leídos. Sin acceso a la base: la usan la página real
 * y los pedidos de ejemplo (`/pedido/ejemplos`), así los dos muestran exactamente lo mismo.
 */
export function buildOrderTracking(input: {
  orden: OrdenRow;
  rows: SelloRow[];
  clienteNombre: string | null;
  eta: ProductionEta | null;
  useProfile: OrderUseProfile;
  now?: Date;
  /** Precio por transferencia de un sello de esa medida (mm); sin esto no hay `stampOffers`. */
  cotizar?: ((widthMm: number, heightMm: number) => number | null) | null;
}): OrderTracking {
  const { orden, rows, eta, useProfile } = input;
  const f = orderFacts(orden, rows, input.now);
  // Andreani y Via Cargo: el envío no va en el saldo que se muestra ("+ envío").
  const shippingApart = !f.pickup && /andreani|via\s*cargo/i.test(orden.empresa_envio || '');
  const { stages, current } = buildStages({
    paid: f.paid,
    paymentPending: f.paymentPending,
    items: f.items,
    machining: f.machining,
    reviewing: f.reviewing,
    programmed: f.programmed,
    dispatched: f.dispatched,
    pickup: f.pickup,
    tracking: f.tracking,
    labelReady: f.labelReady,
    arrivedLikely: f.arrivedLikely,
  });

  const ownedKinds = f.items.map((i) => i.kind);
  // Ventas y pedidos internos de prueba (para probar el alta real); garantías y regalos no.
  const tipoVenta = ['Venta', 'Prueba'].includes(orden.tipo_pedido ?? 'Venta');

  // El sello del que sale "tu mismo logo en otra medida": el primero con diseño.
  const mainStamp = f.items.find((i) => i.needsDesign) ?? null;
  const stampOffers =
    f.market === 'ar' && !f.dispatched && !f.labelReady
      ? buildStampOffers(
          mainStamp
            ? {
                sourceId: rows.length > 0 ? mainStamp.id : null,
                title: mainStamp.title,
                vectorUrl: mainStamp.vectorUrl,
                stampMm: useProfile.stampMm,
                usoSlug: useProfile.usoSlug,
                hasLogo:
                  Boolean(mainStamp.vectorUrl) ||
                  Boolean(orden.mockup_solicitud_id) ||
                  rows.some((r) => Boolean(r.mockup_solicitud_id)) ||
                  (Array.isArray(orden.carrito_json) &&
                    orden.carrito_json.some(
                      (l) => typeof (l as { mockupSolicitudId?: unknown })?.mockupSolicitudId === 'string'
                    )),
              }
            : null,
          input.cotizar ?? null,
          orden.id
        )
      : [];

  // Transferencia con comprobante, sin validar: los sellos todavía no existen; se suma al carrito.
  const transferPending =
    !f.paid && orden.estado_pago_web === 'esperando_comprobante' && rows.length === 0 && Array.isArray(orden.carrito_json) && orden.carrito_json.length > 0;

  // Envío gratis desde 3 sellos: cuántos tiene y cuánto se cobró de envío.
  const notas = (orden.notas_web && typeof orden.notas_web === 'object' ? orden.notas_web : {}) as Record<string, unknown>;
  const stampUnits = f.items
    .filter((i) => i.kind === 'SELLO' || i.kind === 'ABECEDARIO')
    .reduce((n, i) => n + i.qty, 0);
  const envioCosto = Number(notas.envio_costo);
  const freeShipping =
    f.market === 'ar' && !f.pickup && !f.dispatched && !f.labelReady && stampUnits > 0
      ? {
          stamps: stampUnits,
          missing: Math.max(0, FREE_SHIPPING_MIN_STAMPS - stampUnits),
          shippingCost: Number.isFinite(envioCosto) && envioCosto > 0 ? envioCosto : 0,
          applied: notas.envio_gratis === true || stampUnits >= FREE_SHIPPING_MIN_STAMPS,
        }
      : null;

  const rawName = (input.clienteNombre || '').trim();
  const firstName = rawName ? rawName.split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase()) : null;

  return {
    id: orden.id,
    market: f.market,
    shortId: orderShortId(orden.id),
    createdAt: orden.created_at ?? null,
    firstName,
    paid: f.paid,
    paymentPending: f.paymentPending,
    stages,
    currentStage: current,
    items: f.items,
    shipping: {
      company: f.pickup ? null : orden.empresa_envio ?? (f.market !== 'ar' ? 'DHL Express' : null),
      type: orden.tipo_envio ?? null,
      pickup: f.pickup,
      tracking: f.tracking,
      dispatched: f.dispatched,
      labelReady: f.labelReady,
      arrivedLikely: f.arrivedLikely,
    },
    // El saldo lo lleva la app en pesos: solo tiene sentido en pedidos de Argentina.
    balance: f.paid && f.market === 'ar' ? balanceOf(orden, rows, shippingApart) : 0,
    balanceShipping: f.pickup || f.market !== 'ar' ? null : shippingApart ? 'aparte' : /correo/i.test(orden.empresa_envio || '') ? 'incluido' : null,
    // Con la etiqueta lista ya está embalado: no se ofrece sumar.
    canAddItems: !f.dispatched && !f.labelReady,
    canAddDirect:
      f.market === 'ar' && !f.dispatched && !f.labelReady && tipoVenta && ((f.paid && rows.length > 0) || transferPending),
    addsToCart: transferPending,
    eta,
    machine:
      !f.paid || f.dispatched
        ? null
        : f.machining
          ? f.reviewing
            ? 'revisando'
            : 'mecanizando'
          : f.programmed
            ? 'programado'
            : null,
    hasMakeable: f.items.some(isMakeable),
    useProfile,
    suggestions: buildOrderSuggestions(useProfile, ownedKinds),
    stampOffers,
    freeShipping,
  };
}

export async function getOrderTracking(id: string): Promise<OrderTracking | null> {
  if (!isOrderId(id) || !isSupabaseConfigured()) return null;
  const supabase = getSupabaseAdmin();

  const { data: orden, error } = await supabase
    .from('ordenes')
    .select(
      'id, created_at, origen, estado_pago_web, estado_orden, estado_envio, empresa_envio, tipo_envio, seguimiento, seguimiento_enviado_at, restante, carrito_json, notas_web, cliente_id, tipo_pedido, mockup_solicitud_id'
    )
    .eq('id', id)
    .maybeSingle();
  if (error || !orden) return null;

  const [{ data: sellos }, { data: cliente }] = await Promise.all([
    supabase
      .from('sellos')
      .select(
        'id, diseno, item_type, tipo, ancho_real, largo_real, ancho_fabricacion_mm, largo_fabricacion_mm, estado_vectorizacion, estado_fabricacion, estado_aspire, archivo_vector_preview, foto_sello, created_at, programa_id, es_prioritario, item_config, mockup_solicitud_id, valor, senia'
      )
      .eq('orden_id', id)
      .order('created_at', { ascending: true }),
    supabase.from('clientes').select('nombre').eq('id', orden.cliente_id).maybeSingle(),
  ]);

  const rows = (sellos ?? []) as SelloRow[];
  const o = orden as OrdenRow;
  const isWeb = o.origen === 'Web';
  const paid = !isWeb || o.estado_pago_web === 'pagado';
  const dispatched = DISPATCHED.has(o.estado_envio || '') || DISPATCHED.has(o.estado_orden || '');

  const eta = await estimateProductionEta(supabase, rows, { paid, dispatched }).catch(() => null);
  const useProfile = await orderUseProfile(supabase, rows, o.carrito_json, o.mockup_solicitud_id);
  const catalog = await getCotizadorCatalog().catch(() => null);

  const tracking = buildOrderTracking({
    orden: o,
    rows,
    clienteNombre: typeof cliente?.nombre === 'string' ? cliente.nombre : null,
    eta,
    useProfile,
    cotizar: catalog ? (w, h) => cotizarRectangularMm(catalog, w, h)?.precio_transferencia_ars ?? null : null,
  });
  return { ...tracking, shareVideoUrl: await shareVideoOf(supabase, id) };
}

/** Video para compartir, si ya se grabó. Sin la tabla (todavía no migrada) o con error: null. */
async function shareVideoOf(supabase: ReturnType<typeof getSupabaseAdmin>, ordenId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('videos_pedido')
      .select('url_compartir')
      .eq('orden_id', ordenId)
      .eq('estado', 'listo')
      .maybeSingle();
    if (error || !data) return null;
    return ownStorageUrl((data as { url_compartir?: unknown }).url_compartir, 'videos-pedido');
  } catch {
    return null;
  }
}
