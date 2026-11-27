// Lógica de precios, opciones y muestra de texto para el configurador de Abecedarios.

export type AbecedarioTipo = 'completo' | 'personalizado';

export type AbecedarioFontKey = 'arial' | 'verdana' | 'times' | 'georgia' | 'courier';

export interface AbecedarioFontOption {
  key: AbecedarioFontKey;
  label: string;
  /** font-family lista para usar en CSS/canvas (fuentes web estándar, sin carga de archivos). */
  family: string;
}

export const ABECEDARIO_FONTS: AbecedarioFontOption[] = [
  { key: 'arial', label: 'Arial', family: 'Arial, Helvetica, sans-serif' },
  { key: 'verdana', label: 'Verdana', family: 'Verdana, Geneva, sans-serif' },
  { key: 'times', label: 'Times New Roman', family: '"Times New Roman", Times, serif' },
  { key: 'georgia', label: 'Georgia', family: 'Georgia, "Times New Roman", serif' },
  { key: 'courier', label: 'Courier New', family: '"Courier New", Courier, monospace' },
];

export const ABECEDARIO_TAMANOS_MM = [3, 4, 5, 6, 7, 8, 9, 10] as const;
export type AbecedarioTamanoMm = (typeof ABECEDARIO_TAMANOS_MM)[number];

export interface AbecedarioPrecios {
  mayuscula: number;
  minuscula: number;
  numero: number;
  extra: number;
  soporte: number;
}

/** Relación precio link de pago / transferencia usada en todo el sitio. */
export const ABECEDARIO_LINK_FACTOR = 1.15;

/**
 * Los precios de lista de mayúscula, minúscula y números incluyen un soporte por juego.
 * En personalizado el soporte se elige aparte, así que se descuenta de cada juego.
 */
export const ABECEDARIO_SOPORTE_POR_JUEGO_TRANSFERENCIA = 45000;

function precioLink(transferencia: number): number {
  return Math.round(transferencia * ABECEDARIO_LINK_FACTOR);
}

/**
 * Precios por TRANSFERENCIA para piezas del personalizado (sin soporte incluido).
 * Mayúsculas, minúsculas y letras extra tienen dos escalas: hasta 6mm y de 7 a 10mm.
 */
export function getAbecedarioPreciosTransferencia(tamanoMm: AbecedarioTamanoMm): AbecedarioPrecios {
  const tierGrande = tamanoMm >= 7;
  const sinSoporte = ABECEDARIO_SOPORTE_POR_JUEGO_TRANSFERENCIA;
  return {
    mayuscula: (tierGrande ? 245000 : 237000) - sinSoporte,
    minuscula: (tierGrande ? 245000 : 237000) - sinSoporte,
    numero: 109000 - sinSoporte,
    extra: tierGrande ? 7300 : 6900,
    soporte: 45000,
  };
}

/** Precios de link de pago (tarjeta/cuotas): transferencia + 15%. Son los que van al carrito. */
export function getAbecedarioPrecios(tamanoMm: AbecedarioTamanoMm): AbecedarioPrecios {
  const t = getAbecedarioPreciosTransferencia(tamanoMm);
  return {
    mayuscula: precioLink(t.mayuscula),
    minuscula: precioLink(t.minuscula),
    numero: precioLink(t.numero),
    extra: precioLink(t.extra),
    soporte: precioLink(t.soporte),
  };
}

/** Precios de referencia (escala más baja) para mostrar "desde" antes de elegir tamaño. */
export const ABECEDARIO_PRECIOS_DESDE: AbecedarioPrecios = getAbecedarioPrecios(3);

/** El set Completo también tiene dos escalas (transferencia): $450.000 hasta 6mm, $518.000 de 7 a 10mm. */
export function getAbecedarioCompletoPrecioTransferencia(tamanoMm: AbecedarioTamanoMm): number {
  return tamanoMm >= 7 ? 518000 : 450000;
}

/** Precio de link de pago del set Completo. */
export function getAbecedarioCompletoPrecio(tamanoMm: AbecedarioTamanoMm): number {
  return precioLink(getAbecedarioCompletoPrecioTransferencia(tamanoMm));
}

export const ABECEDARIO_COMPLETO_PRECIO_DESDE = getAbecedarioCompletoPrecio(3);

/** Profundidad de grabado de cada letra (dato de taller). */
export const ABECEDARIO_PROFUNDIDAD_MM = 3;

/** Largo útil del soporte de bronce para alinear letras (dato de taller). */
export const ABECEDARIO_SOPORTE_UTIL_MM = 90;

/**
 * Ancho medio de una mayúscula respecto de su alto, tomado de las métricas de Arial
 * (ancho medio A-Z 0,677 em / alto de mayúscula 0,716 em ≈ 0,95).
 * TODO: validar contra un soporte real; si las piezas de bronce son más anchas que la
 * letra, la cantidad real que entra es menor.
 */
const ANCHO_MEDIO_MAYUSCULA_SOBRE_ALTO = 0.95;

/** Cantidad aproximada de mayúsculas (Arial, sin espacios) que entran en una línea del soporte. */
export function letrasAproxPorSoporte(tamanoMm: AbecedarioTamanoMm): number {
  return Math.floor(ABECEDARIO_SOPORTE_UTIL_MM / (tamanoMm * ANCHO_MEDIO_MAYUSCULA_SOBRE_ALTO));
}

export type AbecedarioJuegoId = 'completo' | 'mayusculas' | 'minusculas' | 'numeros';

export interface AbecedarioJuego {
  id: AbecedarioJuegoId;
  nombre: string;
  detalle: string;
  /** Precio de link de pago (tarjeta / cuotas) de 3 a 6 mm. */
  link: number;
  /** Precio por transferencia de 3 a 6 mm. */
  transferencia: number;
  /** Precio de link de pago de 7 a 10 mm (igual al anterior si no cambia con el tamaño). */
  linkGrande: number;
  transferenciaGrande: number;
}

/**
 * Juegos que se pueden comprar tal cual en el configurador, con su precio real.
 * Mayúsculas, minúsculas y números se cotizan como 1 juego + 1 soporte (modo personalizado).
 * Es la única fuente para la tabla de precios de la página, el JSON-LD y el feed de Merchant.
 */
export function getAbecedarioJuegos(): AbecedarioJuego[] {
  const chico = getAbecedarioPreciosTransferencia(3);
  const grande = getAbecedarioPreciosTransferencia(7);
  const chicoLink = getAbecedarioPrecios(3);
  const grandeLink = getAbecedarioPrecios(7);

  return [
    {
      id: 'completo',
      nombre: 'Abecedario completo',
      detalle: 'Mayúsculas A-Z, minúsculas a-z y números 0-9, con soporte, caja y mango',
      link: getAbecedarioCompletoPrecio(3),
      transferencia: getAbecedarioCompletoPrecioTransferencia(3),
      linkGrande: getAbecedarioCompletoPrecio(7),
      transferenciaGrande: getAbecedarioCompletoPrecioTransferencia(7),
    },
    {
      id: 'mayusculas',
      nombre: 'Mayúsculas A-Z',
      detalle: '27 letras con Ñ, con soporte de bronce',
      link: chicoLink.mayuscula + chicoLink.soporte,
      transferencia: chico.mayuscula + chico.soporte,
      linkGrande: grandeLink.mayuscula + grandeLink.soporte,
      transferenciaGrande: grande.mayuscula + grande.soporte,
    },
    {
      id: 'minusculas',
      nombre: 'Minúsculas a-z',
      detalle: '27 letras con ñ, con soporte de bronce',
      link: chicoLink.minuscula + chicoLink.soporte,
      transferencia: chico.minuscula + chico.soporte,
      linkGrande: grandeLink.minuscula + grandeLink.soporte,
      transferenciaGrande: grande.minuscula + grande.soporte,
    },
    {
      id: 'numeros',
      nombre: 'Números 0-9',
      detalle: 'Para fechas, códigos y series, con soporte de bronce',
      link: chicoLink.numero + chicoLink.soporte,
      transferencia: chico.numero + chico.soporte,
      linkGrande: grandeLink.numero + grandeLink.soporte,
      transferenciaGrande: grande.numero + grande.soporte,
    },
  ];
}

/** Precio "desde" (link) más bajo que se puede comprar: un juego de números sin soporte. */
export function getAbecedarioPrecioDesdeLink(): number {
  return Math.min(ABECEDARIO_COMPLETO_PRECIO_DESDE, ABECEDARIO_PRECIOS_DESDE.numero);
}

/** Precio más alto de un juego (completo de 7 a 10 mm), para el rango del JSON-LD. */
export function getAbecedarioPrecioMaximoLink(): number {
  return Math.max(...getAbecedarioJuegos().map((juego) => juego.linkGrande));
}

export const ABECEDARIO_QTY_LIMITS = {
  mayuscula: { min: 0, max: 5 },
  minuscula: { min: 0, max: 5 },
  numero: { min: 0, max: 5 },
  extra: { min: 0, max: 12 },
  soporte: { min: 0, max: 3 },
} as const;

export interface AbecedarioPersonalizadoState {
  mayusculas: number;
  minusculas: number;
  numeros: number;
  extrasQty: number;
  extrasChars: string;
  soportes: number;
  tamanoMm: AbecedarioTamanoMm;
  fuente: AbecedarioFontKey;
}

export const DEFAULT_PERSONALIZADO_STATE: AbecedarioPersonalizadoState = {
  mayusculas: 1,
  minusculas: 1,
  numeros: 1,
  extrasQty: 0,
  extrasChars: '',
  soportes: 0,
  tamanoMm: 5,
  fuente: 'arial',
};

export interface PresupuestoLinea {
  label: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
}

export interface Presupuesto {
  lineas: PresupuestoLinea[];
  total: number;
}

export function getFontOption(key: AbecedarioFontKey): AbecedarioFontOption {
  return ABECEDARIO_FONTS.find((f) => f.key === key) ?? ABECEDARIO_FONTS[0];
}

/** Etiquetas de cada pieza del personalizado; también se usan para re-cotizar el carrito en el servidor. */
export const ABECEDARIO_PIEZA_LABELS: Record<keyof AbecedarioPrecios, string> = {
  mayuscula: 'Abecedario en Mayúscula',
  minuscula: 'Abecedario en Minúscula',
  numero: 'Números (0 al 9)',
  extra: 'Caracteres extra',
  soporte: 'Soporte de Bronce',
};

export function calcularPresupuestoPersonalizado(state: AbecedarioPersonalizadoState): Presupuesto {
  const precios = getAbecedarioPrecios(state.tamanoMm);
  const lineas: PresupuestoLinea[] = [
    {
      label: ABECEDARIO_PIEZA_LABELS.mayuscula,
      qty: state.mayusculas,
      unitPrice: precios.mayuscula,
      subtotal: state.mayusculas * precios.mayuscula,
    },
    {
      label: ABECEDARIO_PIEZA_LABELS.minuscula,
      qty: state.minusculas,
      unitPrice: precios.minuscula,
      subtotal: state.minusculas * precios.minuscula,
    },
    {
      label: ABECEDARIO_PIEZA_LABELS.numero,
      qty: state.numeros,
      unitPrice: precios.numero,
      subtotal: state.numeros * precios.numero,
    },
    {
      label: ABECEDARIO_PIEZA_LABELS.extra,
      qty: state.extrasQty,
      unitPrice: precios.extra,
      subtotal: state.extrasQty * precios.extra,
    },
    {
      label: ABECEDARIO_PIEZA_LABELS.soporte,
      qty: state.soportes,
      unitPrice: precios.soporte,
      subtotal: state.soportes * precios.soporte,
    },
  ];

  const total = lineas.reduce((acc, l) => acc + l.subtotal, 0);
  return { lineas, total };
}

const QTY_LIMIT_BY_PIEZA: Record<keyof AbecedarioPrecios, keyof typeof ABECEDARIO_QTY_LIMITS> = {
  mayuscula: 'mayuscula',
  minuscula: 'minuscula',
  numero: 'numero',
  extra: 'extra',
  soporte: 'soporte',
};

/**
 * Re-cotiza una línea de abecedario a partir de su `variantSize`, sin confiar en el
 * precio que manda el navegador. Formatos que arma el configurador:
 * - Completo: "Completo (A-Z, a-z, 0-9) · Arial · 5mm"
 * - Personalizado: "1x Abecedario en Mayúscula, 2x Números (0 al 9) · Arial · 5mm"
 * Devuelve null si el texto no se puede interpretar o pide más piezas que el máximo.
 */
export function cotizarAbecedarioDesdeVariante(
  designSlug: string,
  variantSize: string
): { link: number; transfer: number } | null {
  const sizes = [...variantSize.matchAll(/(\d+)\s*mm/gi)];
  const tamano = Number(sizes[sizes.length - 1]?.[1]);
  if (!(ABECEDARIO_TAMANOS_MM as readonly number[]).includes(tamano)) return null;
  const tamanoMm = tamano as AbecedarioTamanoMm;

  const isCompleto =
    designSlug.toLowerCase().includes('completo') || /^\s*completo/i.test(variantSize);
  if (isCompleto) {
    return {
      link: getAbecedarioCompletoPrecio(tamanoMm),
      transfer: getAbecedarioCompletoPrecioTransferencia(tamanoMm),
    };
  }

  const detalle = variantSize.split('·')[0] ?? '';
  const link = getAbecedarioPrecios(tamanoMm);
  const transfer = getAbecedarioPreciosTransferencia(tamanoMm);
  const piezas = Object.keys(ABECEDARIO_PIEZA_LABELS) as Array<keyof AbecedarioPrecios>;
  let totalLink = 0;
  let totalTransfer = 0;

  for (const parte of detalle.split(',')) {
    const match = /^\s*(\d+)\s*x\s+(.+?)\s*$/i.exec(parte);
    if (!match) continue;
    const qty = Number(match[1]);
    const pieza = piezas.find((key) => ABECEDARIO_PIEZA_LABELS[key] === match[2]);
    if (!pieza) return null;
    const { max } = ABECEDARIO_QTY_LIMITS[QTY_LIMIT_BY_PIEZA[pieza]];
    if (!Number.isInteger(qty) || qty < 0 || qty > max) return null;
    totalLink += qty * link[pieza];
    totalTransfer += qty * transfer[pieza];
  }

  if (totalLink <= 0) return null;
  return { link: totalLink, transfer: totalTransfer };
}

/** Convierte un precio de link de pago al precio por transferencia. */
export function precioTransferencia(precio: number): number {
  return Math.round(precio / ABECEDARIO_LINK_FACTOR);
}

export function clampQty(value: number, kind: keyof typeof ABECEDARIO_QTY_LIMITS): number {
  const { min, max } = ABECEDARIO_QTY_LIMITS[kind];
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

const ALPHA = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';

/**
 * Genera la muestra de texto según las cantidades elegidas: por cada letra del abecedario
 * se repite tantas veces como juegos de mayúscula/minúscula se hayan elegido (ej. 2 mayús + 1
 * minús → "AAaBBbCCc..."), y agrega números y caracteres extra al final.
 */
export function buildAbecedarioSampleText(state: AbecedarioPersonalizadoState): string {
  const blocks: string[] = [];

  if (state.mayusculas > 0 || state.minusculas > 0) {
    const letterBlocks: string[] = [];
    for (const ch of ALPHA) {
      if (state.mayusculas > 0) letterBlocks.push(ch.repeat(state.mayusculas));
      if (state.minusculas > 0) letterBlocks.push(ch.toLocaleLowerCase('es-AR').repeat(state.minusculas));
    }
    blocks.push(letterBlocks.join(''));
  }

  if (state.numeros > 0) {
    const digitBlocks = Array.from({ length: 10 }, (_, i) => String(i).repeat(state.numeros));
    blocks.push(digitBlocks.join(''));
  }

  if (state.extrasQty > 0 && state.extrasChars.trim()) {
    const extras = state.extrasChars.trim().replace(/\s+/g, ' ');
    blocks.push(extras);
  }

  const result = blocks.join('   ');
  return result || 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
}

/** Muestra fija del set Completo (1 juego de mayúsculas, minúsculas y números). */
export function buildAbecedarioCompletoSampleText(): string {
  return buildAbecedarioSampleText({
    mayusculas: 1,
    minusculas: 1,
    numeros: 1,
    extrasQty: 0,
    extrasChars: '',
    soportes: 0,
    tamanoMm: 5,
    fuente: 'arial',
  });
}

export function formatArs(value: number): string {
  return `$${Math.round(value).toLocaleString('es-AR')}`;
}
