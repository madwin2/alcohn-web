/**
 * Pedidos de ejemplo para `/pedido/ejemplos`: un pedido inventado en cada estado posible,
 * desde la confirmación de compra hasta que ya debería haber llegado.
 *
 * Se arman con filas con la misma forma que las de la base y pasan por `buildOrderTracking`,
 * la misma función que usa la página real: lo que se ve acá es exactamente lo que vería un
 * cliente con su pedido en ese estado. Solo la fecha de máquina se arma a mano (la real sale
 * de la cola de la máquina).
 *
 * Los ids son UUID que nunca existen en la base (`0000a0NN-0000-4000-8000-000000000000`):
 * el "Cómo marca" de estos pedidos usa el vector de ejemplo de la web.
 */

import 'server-only';
import { addBusinessDays, type ProductionEta } from './productionEta';
import { buildOrderTracking, type OrdenRow, type OrderTracking, type SelloRow } from './orderTracking';

export const EXAMPLE_VECTOR = '/images/pedido-ejemplo/sello-ejemplo.svg';
/** Video para compartir del pedido de ejemplo (lo grabó video-render con el vector de ejemplo). */
const EXAMPLE_SHARE_VIDEO = '/images/pedido-ejemplo/video-compartir.mp4';
const LACRE_VECTOR = '/images/pedido-recomendados/sol-de-mayo.svg';
const EXAMPLE_PHOTO = '/images/sello/sello-personalizado-logo.webp';

const EXAMPLE_ID_RE = /^0000a0\d{2}-0000-4000-8000-000000000000$/;

export function isExampleOrderId(id: string): boolean {
  return EXAMPLE_ID_RE.test(id);
}

function exampleId(n: number): string {
  return `0000a0${String(n).padStart(2, '0')}-0000-4000-8000-000000000000`;
}

function selloId(n: number, i: number): string {
  return `0000a0${String(n).padStart(2, '0')}-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
}

export type ExampleCase = {
  slug: string;
  /** Nombre corto del estado. */
  name: string;
  /** Qué tiene que pasar en la app para que el cliente vea esto. */
  when: string;
  variant: 'pagina' | 'confirmacion';
  /** Aviso extra de la confirmación de compra (el que agrega cada página de pago). */
  heroExtra?: string;
  tracking: OrderTracking;
};

type Etapa = 'estimado' | 'programado' | 'en_maquina' | null;

function hoyAr(): Date {
  const s = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${s}T00:00:00Z`);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

function eta(kind: Etapa): ProductionEta | null {
  if (!kind) return null;
  const today = hoyAr();
  const next = addBusinessDays(today, 1);
  if (kind === 'en_maquina') {
    const w = today.getUTCDay();
    const day = w === 0 || w === 6 ? next : today;
    return { kind, machiningFrom: iso(day), machiningTo: iso(day), readyBy: iso(addBusinessDays(day, 1)), ahead: 0 };
  }
  if (kind === 'programado') {
    return { kind, machiningFrom: iso(next), machiningTo: iso(next), readyBy: iso(addBusinessDays(next, 1)), ahead: 0 };
  }
  const from = addBusinessDays(next, 1);
  const to = addBusinessDays(from, 1);
  return { kind, machiningFrom: iso(from), machiningTo: iso(to), readyBy: iso(addBusinessDays(to, 1)), ahead: 6 };
}

function orden(n: number, patch: Partial<OrdenRow> = {}): OrdenRow {
  return {
    id: exampleId(n),
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    origen: 'Web',
    estado_pago_web: 'pagado',
    estado_orden: 'Señado',
    estado_envio: 'Sin envio',
    empresa_envio: 'Andreani',
    tipo_envio: 'Domicilio',
    seguimiento: null,
    seguimiento_enviado_at: null,
    restante: 0,
    carrito_json: null,
    notas_web: null,
    tipo_pedido: 'Venta',
    // Hay muestra de la compra (en los ejemplos, la muestra usa el vector de ejemplo).
    mockup_solicitud_id: '00000000-0000-4000-8000-0000000000ee',
    ...patch,
  };
}

function sello(n: number, i: number, patch: Partial<SelloRow> = {}): SelloRow {
  return {
    id: selloId(n, i),
    diseno: 'Ossira',
    item_type: 'SELLO',
    tipo: 'Clasico',
    ancho_real: 4,
    largo_real: 1,
    ancho_fabricacion_mm: 40,
    largo_fabricacion_mm: 9.8,
    estado_vectorizacion: 'BASE',
    estado_fabricacion: 'Sin Hacer',
    estado_aspire: null,
    archivo_vector_preview: null,
    foto_sello: null,
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    programa_id: null,
    es_prioritario: false,
    item_config: { uso_slug: 'para-cuero' },
    mockup_solicitud_id: null,
    ...patch,
  };
}

const VECTORIZADO: Partial<SelloRow> = { estado_vectorizacion: 'VECTORIZADO', archivo_vector_preview: EXAMPLE_VECTOR };
const PROFILE = { usoSlug: 'para-cuero', material: 'cuero', stampMm: { width: 40, height: 10 } };
const CARRITO = [{ title: 'Sello personalizado', variantSize: '40 x 10 mm', qty: 1, item_type: 'SELLO', usoSlug: 'para-cuero' }];

type Cotizar = ((widthMm: number, heightMm: number) => number | null) | null;
let cotizarActual: Cotizar = null;

function make(
  n: number,
  o: Partial<OrdenRow>,
  rows: Partial<SelloRow>[],
  etapa: Etapa,
  nombre = 'Martina'
): OrderTracking {
  return buildOrderTracking({
    orden: orden(n, o),
    rows: rows.map((r, i) => sello(n, i, r)),
    clienteNombre: nombre,
    eta: etapa ? eta(etapa) : null,
    useProfile: PROFILE,
    cotizar: cotizarActual,
  });
}

/** `cotizar`: precio por transferencia de una medida (el mismo cotizador de los pedidos reales). */
/** Sellos que esperan el diseño mientras los otros ya tienen fecha (como lo calcula la cola). */
function esperando(t: OrderTracking, ids: string[]): OrderTracking {
  return t.eta ? { ...t, eta: { ...t.eta, waiting: ids } } : t;
}

export function buildExampleCases(cotizar: Cotizar = null): ExampleCase[] {
  cotizarActual = cotizar;
  const dias = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
  return [
    {
      slug: 'confirmacion-transferencia',
      name: 'Confirmación: transferencia en revisión',
      when: 'Pagó por transferencia y subió el comprobante; todavía no lo validamos (estado_pago_web = esperando_comprobante).',
      variant: 'confirmacion',
      heroExtra: 'Registramos tu comprobante de transferencia. Lo revisamos y te confirmamos el pago por WhatsApp.',
      tracking: make(1, { estado_pago_web: 'esperando_comprobante', carrito_json: CARRITO, restante: null }, [], null),
    },
    {
      slug: 'confirmacion-pagado',
      name: 'Confirmación: pago aprobado',
      when: 'Pagó con tarjeta (Openpay) y el pago se aprobó al momento. Es lo que ve al volver del pago.',
      variant: 'confirmacion',
      tracking: make(2, {}, [{}], 'estimado'),
    },
    {
      slug: 'preparando-diseno',
      name: 'Pagado, diseño en preparación',
      when: 'Pedido pago; el sello todavía no está vectorizado. Es lo que ve si entra al link del pedido.',
      variant: 'pagina',
      tracking: make(3, {}, [{}], 'estimado'),
    },
    {
      slug: 'diseno-parcial',
      name: 'Dos sellos, uno vectorizado',
      when: 'Pedido con dos sellos: uno ya vectorizado y el otro todavía no. La fecha es la del vectorizado; el otro espera el diseño. Pagó $9.000 de envío: le falta 1 sello para el envío gratis.',
      variant: 'pagina',
      tracking: esperando(
        make(4, { notas_web: { envio_costo: 9000 } }, [VECTORIZADO, { diseno: 'Firma Martina', ancho_real: 2.5, largo_real: 2.5 }], 'estimado'),
        [selloId(4, 1)]
      ),
    },
    {
      slug: 'diseno-listo',
      name: 'Diseño vectorizado (fecha estimada)',
      when: 'Todos los sellos vectorizados, sin programa todavía. Acá sale el WhatsApp con el video y el link al 3D.',
      variant: 'pagina',
      tracking: { ...make(5, {}, [VECTORIZADO], 'estimado'), shareVideoUrl: EXAMPLE_SHARE_VIDEO },
    },
    {
      slug: 'con-accesorios',
      name: 'Diseño vectorizado, con accesorios',
      when: 'Sello vectorizado más calentador, mango de golpe y base para remachadora. En "Qué incluye" se ve todo en 3D.',
      variant: 'pagina',
      tracking: make(
        18,
        {},
        [
          VECTORIZADO,
          ...(['SOLDADOR', 'MANGO_GOLPE', 'BASE_REMACHADORA'] as const).map((item_type) => ({
            diseno: null,
            item_type,
            tipo: null,
            ancho_real: null,
            largo_real: null,
            ancho_fabricacion_mm: null,
            largo_fabricacion_mm: null,
            item_config: null,
          })),
        ],
        'estimado'
      ),
    },
    {
      slug: 'programado',
      name: 'Programado en la máquina',
      when: 'El sello está en un programa con fecha (estado Programado / Aspire asignado).',
      variant: 'pagina',
      tracking: make(6, {}, [{ ...VECTORIZADO, estado_fabricacion: 'Programado', estado_aspire: 'Aspire C', programa_id: 'ejemplo' }], 'programado'),
    },
    {
      slug: 'mecanizando',
      name: 'Mecanizándose (con saldo pendiente)',
      when: 'Estado Haciendo en la app. Este ejemplo tiene saldo a pagar antes del envío.',
      variant: 'pagina',
      tracking: make(7, { restante: 45000 }, [{ ...VECTORIZADO, estado_fabricacion: 'Haciendo', estado_aspire: 'Aspire C' }], 'en_maquina'),
    },
    {
      slug: 'revisando',
      name: 'Salió de la máquina, en revisión',
      when: 'Estado Verificar o Retocar en la app.',
      variant: 'pagina',
      tracking: make(8, {}, [{ ...VECTORIZADO, estado_fabricacion: 'Verificar', estado_aspire: 'Aspire C' }], 'en_maquina'),
    },
    {
      slug: 'terminado',
      name: 'Terminado (con foto real)',
      when: 'Todos los sellos en Hecho y todavía no se despachó. Si cargaron la foto del sello, se ve primero.',
      variant: 'pagina',
      tracking: make(9, {}, [{ ...VECTORIZADO, estado_fabricacion: 'Hecho', foto_sello: EXAMPLE_PHOTO }], null),
    },
    {
      slug: 'etiqueta-lista',
      name: 'Etiqueta del envío lista',
      when: 'Sellos en Hecho y estado de envío Etiqueta Lista. Ya no se ofrece sumar.',
      variant: 'pagina',
      tracking: make(10, { estado_envio: 'Etiqueta Lista' }, [{ ...VECTORIZADO, estado_fabricacion: 'Hecho', foto_sello: EXAMPLE_PHOTO }], null),
    },
    {
      slug: 'en-camino',
      name: 'Despachado, en camino',
      when: 'Estado de envío Seguimiento Enviado (o Despachado), hace menos de 10 días.',
      variant: 'pagina',
      tracking: make(
        11,
        { estado_envio: 'Seguimiento Enviado', estado_orden: 'Transferido', seguimiento: '360000412345678', seguimiento_enviado_at: dias(2) },
        [{ ...VECTORIZADO, estado_fabricacion: 'Hecho', foto_sello: EXAMPLE_PHOTO }],
        null
      ),
    },
    {
      slug: 'entregado',
      name: 'Ya debería haber llegado',
      when: 'Despachado hace más de 10 días. No hay dato de entrega en la base: se da por llegado y se invita a escribir si no.',
      variant: 'pagina',
      tracking: make(
        12,
        { estado_envio: 'Seguimiento Enviado', estado_orden: 'Transferido', seguimiento: '360000412345678', seguimiento_enviado_at: dias(12) },
        [{ ...VECTORIZADO, estado_fabricacion: 'Hecho', foto_sello: EXAMPLE_PHOTO }],
        null
      ),
    },
    {
      slug: 'retiro',
      name: 'Retiro en persona, listo',
      when: 'Envío "Retiro en Persona" y estado Seguimiento Enviado (se le avisó que puede pasar a buscarlo).',
      variant: 'pagina',
      tracking: make(
        13,
        { empresa_envio: 'Retiro en Persona', tipo_envio: null, estado_envio: 'Seguimiento Enviado', seguimiento_enviado_at: dias(1) },
        [{ ...VECTORIZADO, estado_fabricacion: 'Hecho', foto_sello: EXAMPLE_PHOTO }],
        null
      ),
    },
    {
      slug: 'solo-accesorios',
      name: 'Pedido de solo accesorios',
      when: 'Pedido sin sello (por ejemplo, solo un calentador). No pasa por diseño ni máquina.',
      variant: 'pagina',
      tracking: make(14, {}, [{ diseno: null, item_type: 'SOLDADOR', tipo: null, ancho_real: null, largo_real: null, ancho_fabricacion_mm: null, largo_fabricacion_mm: null, item_config: null }], null),
    },
    {
      slug: 'alimentos',
      name: 'Sello para alimentos (vectorizado)',
      when: 'Sello tipo Alimento: en el 3D el bloque va cortado con la forma del diseño (fresa recta de 6 mm, a 1 mm del diseño).',
      variant: 'pagina',
      tracking: make(16, {}, [{ ...VECTORIZADO, tipo: 'Alimento', diseno: 'Panadería Ossira', item_config: { uso_slug: 'para-pan' } }], 'estimado'),
    },
    {
      slug: 'lacre',
      name: 'Sello para lacre (vectorizado)',
      when: 'Sello tipo Lacre: en el 3D es un cabezal redondo de bronce (Ø 25 o 35 mm) con el diseño en bajorrelieve de 0,6 mm.',
      variant: 'pagina',
      tracking: make(
        17,
        {},
        [
          {
            ...VECTORIZADO,
            archivo_vector_preview: LACRE_VECTOR,
            tipo: 'Lacre',
            diseno: 'Sol de Mayo',
            ancho_real: 2,
            largo_real: 2,
            ancho_fabricacion_mm: 20,
            largo_fabricacion_mm: 20,
            item_config: { uso_slug: 'para-lacre' },
          },
        ],
        'estimado'
      ),
    },
    {
      slug: 'internacional',
      name: 'Pedido internacional (México), mecanizándose',
      when: 'Pedido de afuera: tuteo, sin saldo en pesos y "sumar" por WhatsApp.',
      variant: 'pagina',
      tracking: make(
        15,
        { notas_web: { international: { market: 'mx' } }, empresa_envio: null },
        [{ ...VECTORIZADO, estado_fabricacion: 'Haciendo', estado_aspire: 'Aspire C' }],
        'en_maquina',
        'Sofía'
      ),
    },
  ];
}
